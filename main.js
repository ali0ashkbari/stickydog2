const { app, BrowserWindow, ipcMain, Menu, Tray, globalShortcut, nativeImage, screen, Notification } = require('electron');
const fs = require('fs'), path = require('path');
if (!app.requestSingleInstanceLock()) app.quit();

const BLOCK = { w: 220, h: 200 }, EXP = { w: 340, h: 620 };   // house block / house + note (CSS px at 100%)
let win, tray, settings, A, fx = false, fy = false, expanded = false, dragStart, ignoreMove = false, st;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const F = n => path.join(app.getPath('userData'), n);
function rd(n, d) { try { return JSON.parse(fs.readFileSync(F(n), 'utf8')); } catch { try { fs.copyFileSync(F(n), F(n) + '.bak'); } catch {} return d; } }
function wr(n, o) { try { const t = F(n) + '.tmp'; fs.writeFileSync(t, JSON.stringify(o)); fs.renameSync(t, F(n)); } catch (e) { console.error(e); } }
const persist = () => { clearTimeout(st); st = setTimeout(() => wr('settings.json', { scale: settings.scale, onTop: settings.onTop, x: A.x, y: A.y }), 400); };
const area = (x, y, w, h) => screen.getDisplayMatching({ x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h) }).workArea;

// effective scale: never bigger than what fits on this screen
function eff() { const wa = area(A.x, A.y, BLOCK.w, BLOCK.h); return Math.min(settings.scale, wa.height * .96 / EXP.h, wa.width * .96 / EXP.w); }
function fit() { const s = eff(), wa = area(A.x, A.y, BLOCK.w * s, BLOCK.h * s); A.x = clamp(A.x, wa.x, wa.x + wa.width - BLOCK.w * s); A.y = clamp(A.y, wa.y, wa.y + wa.height - BLOCK.h * s); }

// where should the note open so that it stays on screen? (down if near the top, leftwards if near the right edge)
function plan() {
  const s = eff(), bw = BLOCK.w * s, bh = BLOCK.h * s, ew = EXP.w * s, eh = EXP.h * s, wa = area(A.x, A.y, bw, bh);
  const up = A.y + bh - wa.y, down = wa.y + wa.height - A.y, right = wa.x + wa.width - A.x, left = A.x + bw - wa.x;
  fy = up < eh && down > up; fx = right < ew && left > right;
  return { fx, fy };
}
function apply(big) {
  const s = eff(), bw = BLOCK.w * s, bh = BLOCK.h * s, ew = EXP.w * s, eh = EXP.h * s;
  win.webContents.setZoomFactor(s);
  const b = big ? { x: fx ? A.x + bw - ew : A.x, y: fy ? A.y : A.y + bh - eh, width: ew, height: eh } : { x: A.x, y: A.y, width: bw, height: bh };
  ignoreMove = true;
  win.setBounds({ x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) });
  setTimeout(() => { ignoreMove = false; }, 150);
}
function relayout() { if (expanded) win.webContents.send('flips', plan()); apply(expanded); }
function syncAnchor() {
  const b = win.getBounds(), s = eff(), bw = BLOCK.w * s, bh = BLOCK.h * s;
  A = { x: expanded && fx ? b.x + b.width - bw : b.x, y: expanded && !fy ? b.y + b.height - bh : b.y };
  persist();
}
function front() { win.show(); win.setAlwaysOnTop(true); win.setAlwaysOnTop(settings.onTop); win.moveTop(); }
function buildMenu() {
  const sizes = [['کوچک', .75], ['معمولی', 1], ['بزرگ', 1.25], ['بزرگ‌تر', 1.5], ['خیلی بزرگ', 2]];
  return Menu.buildFromTemplate([
    { label: 'آوردن به جلو (Ctrl+Alt+D)', click: front },
    { label: 'اندازه (یا Ctrl + چرخ موس)', submenu: sizes.map(([label, v]) => ({ label, type: 'radio', checked: Math.abs(settings.scale - v) < .01, click: () => { settings.scale = v; fit(); relayout(); persist(); } })) },
    { label: 'روی بقیه‌ی برنامه‌ها بماند', type: 'checkbox', checked: settings.onTop, click: m => { settings.onTop = m.checked; win.setAlwaysOnTop(m.checked); persist(); } },
    { type: 'separator' },
    { label: 'خروج', click: () => app.quit() }
  ]);
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null); app.setAppUserModelId('local.dogsticky');
  const S = rd('settings.json', {}), wa = screen.getPrimaryDisplay().workArea;
  settings = { scale: clamp(+S.scale || 1, .6, 2), onTop: !!S.onTop };           // default: NOT always on top
  A = Number.isFinite(S.x) && Number.isFinite(S.y) ? { x: S.x, y: S.y } : { x: wa.x + 60, y: wa.y + wa.height - BLOCK.h - 40 };
  fit();
  win = new BrowserWindow({
    width: BLOCK.w, height: BLOCK.h, frame: false, transparent: true, resizable: false, hasShadow: false,
    alwaysOnTop: settings.onTop, show: false, title: 'DogSticky', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' }
  });
  win.webContents.setVisualZoomLevelLimits(1, 1);
  apply(false);
  win.loadFile(path.join('app', 'index.html'));
  win.webContents.on('did-finish-load', () => apply(expanded));
  win.once('ready-to-show', () => win.show());
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.on('move', () => { if (!ignoreMove) syncAnchor(); });
  try {
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 16, height: 16 }));
    tray.setToolTip('DogSticky'); tray.on('click', front); tray.on('right-click', () => tray.popUpContextMenu(buildMenu()));
  } catch (e) { console.error(e); }
  globalShortcut.register('Control+Alt+D', front);
});

ipcMain.handle('load', () => {
  const t = rd('tasks.json', []);
  return Array.isArray(t) ? t.filter(x => x && typeof x.text === 'string').map(x => ({ id: x.id, text: x.text, done: !!x.done })) : [];
});
ipcMain.on('save', (e, t) => { if (Array.isArray(t)) wr('tasks.json', t); });
ipcMain.handle('plan', () => plan());
ipcMain.handle('expand', (e, big) => { expanded = !!big; apply(expanded); });
ipcMain.on('zoom', (e, d) => { settings.scale = clamp(Math.round((settings.scale + d * .1) * 10) / 10, .6, 2); fit(); relayout(); persist(); });
ipcMain.on('drag-start', () => { dragStart = win.getPosition(); });
ipcMain.on('drag-move', (e, dx, dy) => { if (dragStart) win.setPosition(Math.round(dragStart[0] + dx), Math.round(dragStart[1] + dy)); });
ipcMain.on('drag-end', () => { if (expanded) { const o = [fx, fy].join(); const p = plan(); if ([fx, fy].join() !== o) { win.webContents.send('flips', p); setTimeout(() => apply(true), 60); } } });
ipcMain.on('menu', () => buildMenu().popup({ window: win }));
app.on('second-instance', () => { if (win) front(); });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());

ipcMain.on('alarm', (e, t) => {
  try { const n = new Notification({ title: '⏰ یادآوری', body: String(t).slice(0, 200) }); n.on('click', front); n.show(); } catch {}
  front(); win.flashFrame(true); win.once('focus', () => win.flashFrame(false));
});
