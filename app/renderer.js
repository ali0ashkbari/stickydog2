'use strict';
const $ = s => document.querySelector(s), wait = ms => new Promise(r => setTimeout(r, ms));
const PHONE = !window.api, KEY = 'dogsticky.v3', FKEY = 'dogsticky.fired', now = () => Date.now(), fa = n => n.toLocaleString('fa-IR');
const nid = () => Math.random().toString(36).slice(2, 9) + now().toString(36);
const el = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; };
const app = $('#app'), block = $('#block'), dogW = $('#dog'), dogS = $('#dogSvg'), note = $('#note'),
  list = $('#list'), inp = $('#inp'), gsel = $('#gsel'), say = $('#say'), de = document.documentElement;
let S = { groups: [], tasks: [] }, mode = 'in', busy = false, hovering = false, nBite = 0, nWrite = 0, nDlg = 0, typing = false,
  party = false, ringing = 0, deferred = false, lastG = 'inbox', queue = Promise.resolve(), lt, tt, pt;
const live = a => a.filter(x => !x.del), byC = (a, b) => a.c - b.c;
const fmt = ms => new Date(ms).toLocaleString('fa-IR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const DAYS = [[6, 'ش'], [0, 'ی'], [1, 'د'], [2, 'س'], [3, 'چ'], [4, 'پ'], [5, 'ج']];   // Saturday first
const dkey = ms => { const d = new Date(ms); return d.getFullYear() * 1e4 + (d.getMonth() + 1) * 100 + d.getDate(); };
const nextOcc = (t, after) => {                // next time (> after) matching the task's weekdays and time of day
  const ds = new Set([...t.rep].map(Number)), d = new Date(after); d.setHours(0, 0, 0, 0);
  for (let i = 0; i < 9; i++) { const c = new Date(d); c.setDate(d.getDate() + i); c.setHours(0, t.tod, 0, 0); if (c.getTime() > after && ds.has(c.getDay())) return c.getTime(); }
  return null;
};
const repLabel = r => r.length === 7 ? 'هر روز' : DAYS.filter(([d]) => r.includes(d)).map(x => x[1]).join('،');
const loc = ms => new Date(ms - new Date(ms).getTimezoneOffset() * 6e4).toISOString().slice(0, 16);

// ---------- state ----------
function ensure() {
  if (!S || !Array.isArray(S.tasks) || !Array.isArray(S.groups)) S = { groups: [], tasks: [] };
  if (!S.groups.some(g => g.id === 'inbox')) S.groups.push({ id: 'inbox', name: 'عمومی', open: true, c: 0, u: 1 });
}
function stats() {
  const ts = live(S.tasks), left = ts.filter(t => !t.done).length;
  $('#cnt').textContent = ts.length ? `${fa(left)} از ${fa(ts.length)}` : '';
  $('#num').textContent = left ? fa(left) : (ts.length ? '✓' : '');
}
function save() {
  const old = now() - 2592e6;
  S.tasks = S.tasks.filter(t => !t.del || t.u > old); S.groups = S.groups.filter(g => !g.del || g.u > old);
  localStorage.setItem(KEY, JSON.stringify(S)); stats(); Sync.dirty(); phoneAlarms();
}

// ---------- dog ----------
const setFlips = p => { app.classList.toggle('fx', !!p.fx); app.classList.toggle('fy', !!p.fy); };
if (!PHONE) api.onFlips(setFlips);
const setDog = s => dogS.setAttribute('class', 's-' + s);
const speak = t => { say.textContent = t; say.style.display = t ? 'block' : 'none'; };
function refresh() {
  if (mode !== 'out' || busy) return;
  if (ringing) { setDog('happy'); speak('⏰ وقتشه!'); }
  else if (nBite) { setDog('bite'); speak('نوم نوم!'); }
  else if (nWrite || typing) { setDog('write'); speak('✎ …'); }
  else if (party) { setDog('happy'); speak('همه‌ی کارها تموم شد! 🎉'); }
  else { setDog('sit'); speak(''); }
}
async function open() {
  busy = true; setFlips(await api.plan()); await api.expand(true); await wait(80);
  setDog('sit'); block.classList.remove('inside'); dogW.classList.remove('in'); dogW.classList.add('moving');
  await wait(1000); dogW.classList.remove('moving'); note.classList.add('open'); await wait(350);
  mode = 'out'; busy = false; refresh(); reconcile();
}
async function close() {
  busy = true; speak(''); note.classList.remove('open'); await wait(300);
  setDog('sit'); dogW.classList.add('moving', 'in'); await wait(1000); dogW.classList.remove('moving');
  setDog('sleep'); block.classList.add('inside'); await api.expand(false); mode = 'in'; busy = false; reconcile();
}
function reconcile() {
  if (busy || PHONE) return;
  const want = hovering || document.activeElement === inp || nBite + nWrite + nDlg + ringing > 0 || typing;
  if (want && mode === 'in') open(); else if (!want && mode === 'out') close();
}
if (!PHONE) {
  de.addEventListener('mouseenter', () => { clearTimeout(lt); hovering = true; reconcile(); });
  de.addEventListener('mouseleave', () => { clearTimeout(lt); lt = setTimeout(() => { hovering = false; reconcile(); }, 600); });
}
inp.addEventListener('blur', () => setTimeout(reconcile, 300));
inp.addEventListener('input', () => { typing = true; clearTimeout(tt); refresh(); tt = setTimeout(() => { typing = false; refresh(); reconcile(); }, 1500); });

// ---------- generic dialog ----------
function ask(title, fields, btns, body) {
  return new Promise(res => {
    nDlg++; reconcile();
    const d = el('dialog'), f = el('form'), inputs = {}; d.dir = 'rtl'; f.method = 'dialog';
    const h = el('h3'); h.textContent = title; f.append(h);
    if (body) { const p = el('p'); p.textContent = body; p.dir = 'auto'; f.append(p); }
    for (const x of fields) {
      const l = el(x.type === 'days' ? 'div' : 'label', x.type === 'days' ? 'lab' : ''); l.textContent = x.label; let i;
      if (x.type === 'days') {
        const sel = new Set([...(x.value || '')].map(Number)), box = el('div', 'days');
        for (const [d, lb] of DAYS) { const b = el('button', sel.has(d) ? 'on' : ''); b.type = 'button'; b.textContent = lb; b.onclick = () => { sel.has(d) ? sel.delete(d) : sel.add(d); b.classList.toggle('on'); }; box.append(b); }
        inputs[x.k] = { get value() { return [...sel].sort().join(''); } }; l.append(box); f.append(l); continue;
      }
      if (x.type === 'select') { i = el('select'); for (const [v, t] of x.options) { const o = el('option'); o.value = v; o.textContent = t; i.append(o); } }
      else { i = el('input'); i.type = x.type || 'text'; i.dir = 'auto'; }
      i.value = x.value ?? ''; inputs[x.k] = i; l.append(i); f.append(l);
    }
    const row = el('div', 'btns');
    for (const b of btns) {
      const e = el('button', b.cls); e.type = 'button'; e.textContent = b.label;
      e.onclick = () => { res({ act: b.val, v: Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value])) }); d.close(); };
      row.append(e);
    }
    f.append(row); d.append(f); document.body.append(d);
    d.addEventListener('close', () => { res({ act: 'x', v: {} }); d.remove(); nDlg--; setTimeout(reconcile, 300); });
    d.showModal();
  });
}
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 3200); }

// ---------- render ----------
function groupEl(g) {
  const ts = live(S.tasks).filter(t => t.g === g.id || (g.id === 'inbox' && !live(S.groups).some(x => x.id === t.g))).sort(byC);
  const sec = el('section', 'grp' + (g.open ? '' : ' shut')), h = el('div', 'gh'), body = el('div', 'gb'), ul = el('ul'),
    nm = el('span', 'gn'), ct = el('span', 'gc'), mo = el('button', 'gm');
  nm.textContent = g.name; nm.dir = 'auto'; ct.textContent = fa(ts.filter(t => !t.done).length); mo.textContent = '⋯'; mo.title = 'ویرایش گروه';
  h.append(el('i', 'chev'), nm, ct, mo);
  h.onclick = e => { if (e.target === mo) return; g.open = !g.open; g.u = now(); sec.classList.toggle('shut', !g.open); save(); };
  mo.onclick = () => editGroup(g);
  ts.forEach(t => ul.append(makeLi(t, t.text))); body.append(ul); sec.append(h, body); return sec;
}
function render() {
  if (nBite || nWrite) { deferred = true; return; }
  deferred = false;
  const gs = live(S.groups).sort(byC);
  gsel.replaceChildren(...gs.map(g => { const o = el('option'); o.value = g.id; o.textContent = g.name; return o; }));
  gsel.value = gs.some(g => g.id === lastG) ? lastG : 'inbox';
  list.replaceChildren(...gs.map(groupEl)); stats();
}
function makeLi(t, txt) {
  const li = el('li'), lb = el('label', 'chk'), cb = el('input'), sp = el('span', 't' + (t.done ? ' done' : '')), mid = el('div', 'mid');
  li.dataset.id = t.id; cb.type = 'checkbox'; cb.checked = t.done; lb.append(cb, el('i'));
  sp.dir = 'auto'; sp.textContent = txt; sp.onclick = () => editTask(t); mid.append(sp);
  if (t.alarm && (!t.done || t.rep)) { const c = el('span', 'chip'); c.textContent = t.rep ? `🔁 ${repLabel(t.rep)} · ${new Date(2000, 0, 1, 0, t.tod).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })}` : '⏰ ' + fmt(t.alarm); mid.append(c); }
  cb.onchange = () => toggle(t, sp, li, cb); li.append(lb, mid); return li;
}

// ---------- tasks and groups ----------
async function addTask(text, g) {
  text = text.trim(); if (!text) return;
  const t = { id: nid(), text, done: false, g, c: now(), u: now() }; S.tasks.push(t);
  const gr = S.groups.find(x => x.id === g); if (gr && !gr.open) { gr.open = true; gr.u = now(); }
  save(); render(); nWrite++; refresh();
  const li = list.querySelector(`li[data-id="${t.id}"]`), sp = li.querySelector('.t'), cb = li.querySelector('input');
  sp.textContent = ''; cb.disabled = true; li.scrollIntoView({ block: 'nearest' });
  const ch = [...text], step = Math.min(70, 1400 / ch.length);
  for (let i = 1; i <= ch.length; i++) { sp.textContent = ch.slice(0, i).join(''); await wait(step); }
  cb.disabled = false; nWrite--; refresh(); render(); reconcile();
}
function crumbs(li) {
  for (let i = 0; i < 8; i++) {
    const s = el('b', 'cr'); s.style.cssText = `--dx:${(Math.random() - .5) * 60}px;--dy:${10 + Math.random() * 25}px;left:${20 + Math.random() * 60}%`;
    li.append(s); setTimeout(() => s.remove(), 900);
  }
}
async function toggle(t, sp, li, cb) {
  t.done = cb.checked; t.u = now();
  if (t.done && t.rep && t.alarm > now() && dkey(t.alarm) === dkey(now())) { t.alarm = nextOcc(t, t.alarm); delete firedMap[t.id]; }   // skip today's alarm
  save();
  if (!t.done) { sp.classList.remove('done', 'biting'); return; }
  if (!t.rep) li.querySelector('.chip')?.remove(); nBite++; refresh(); sp.classList.add('biting'); crumbs(li);
  await wait(1000); sp.classList.remove('biting'); if (t.done) sp.classList.add('done'); nBite--; refresh();
  if (!nBite && live(S.tasks).length && live(S.tasks).every(k => k.done)) { party = true; refresh(); await wait(2200); party = false; }
  render(); refresh(); reconcile();
}
async function editTask(t) {
  const gs = live(S.groups).sort(byC);
  const r = await ask('ویرایش کار', [
    { k: 'text', label: 'متن', value: t.text },
    { k: 'g', label: 'گروه', type: 'select', value: t.g, options: gs.map(g => [g.id, g.name]) },
    { k: 'alarm', label: 'زنگ یادآوری', type: 'datetime-local', value: t.alarm ? loc(t.alarm) : '' },
    { k: 'rep', label: 'تکرار در روزهای هفته (هیچ‌کدام = فقط یک‌بار)', type: 'days', value: t.rep || '' }
  ], [{ label: 'ذخیره', val: 'ok', cls: 'pri' }, { label: 'حذف', val: 'del', cls: 'dng' }, { label: 'بستن', val: 'x' }]);
  if (r.act === 'ok') {
    t.text = r.v.text.trim() || t.text; t.g = r.v.g;
    const a = r.v.alarm ? new Date(r.v.alarm).getTime() : null, old = t.alarm;
    if (a && r.v.rep) { const d = new Date(a); t.rep = r.v.rep; t.tod = d.getHours() * 60 + d.getMinutes(); t.alarm = nextOcc(t, Math.max(a - 1, now())); }
    else { t.alarm = a; t.rep = ''; delete t.tod; if (!a && r.v.rep) toast('برای تکرار، ساعت زنگ را هم بگذارید'); }
    if (t.alarm !== old) delete firedMap[t.id];
  } else if (r.act === 'del') t.del = true; else return;
  t.u = now(); save(); render();
}
async function editGroup(g) {
  const r = await ask('گروه', [{ k: 'name', label: 'نام گروه', value: g.name }],
    [{ label: 'ذخیره', val: 'ok', cls: 'pri' }, ...(g.id !== 'inbox' ? [{ label: 'حذف گروه', val: 'del', cls: 'dng' }] : []), { label: 'بستن', val: 'x' }]);
  if (r.act === 'ok' && r.v.name.trim()) g.name = r.v.name.trim().slice(0, 40); else if (r.act === 'del') g.del = true; else return;
  g.u = now(); save(); render();
}
$('#addg').onclick = async () => {
  const r = await ask('گروه جدید', [{ k: 'name', label: 'نام گروه' }], [{ label: 'ساخت', val: 'ok', cls: 'pri' }, { label: 'بستن', val: 'x' }]);
  const n = r.v.name?.trim();
  if (r.act === 'ok' && n) { const g = { id: nid(), name: n.slice(0, 40), open: true, c: now(), u: now() }; S.groups.push(g); lastG = g.id; save(); render(); }
};
gsel.onchange = () => { lastG = gsel.value; };
const submit = () => { const v = inp.value, g = gsel.value; inp.value = ''; typing = false; lastG = g; queue = queue.then(() => addTask(v, g)); };
inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) submit(); });
$('#btn').addEventListener('click', () => { submit(); inp.focus(); });

// ---------- sync (e-mail account) ----------
$('#cloud').onclick = async () => {
  const c = Sync.cfg || {};
  const r = await ask('همگام‌سازی با ایمیل', [
    { k: 'projectId', label: 'Project ID', value: c.projectId || '' }, { k: 'apiKey', label: 'Web API Key', value: c.apiKey || '' },
    { k: 'email', label: 'ایمیل', type: 'email', value: c.email || '' }, { k: 'password', label: 'رمز (حداقل ۶ حرف)', type: 'password' }
  ], [{ label: 'ورود', val: 'signIn', cls: 'pri' }, { label: 'ساخت حساب (بار اول)', val: 'signUp' }, { label: 'قطع اتصال', val: 'off', cls: 'dng' }, { label: 'بستن', val: 'x' }]);
  if (r.act === 'signIn' || r.act === 'signUp') { try { await Sync.connect(r.act, r.v); toast('متصل شد ✓'); } catch (e) { toast('خطا: ' + e.message); } }
  else if (r.act === 'off') { Sync.off(); toast('قطع شد'); }
};

// ---------- alarms ----------
const firedMap = JSON.parse(localStorage.getItem(FKEY) || '{}');
let ringQ = Promise.resolve(), ac;
function beep() {
  try {
    ac = ac || new AudioContext();
    [0, .28, .56].forEach(d => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + d; o.frequency.value = 880; o.connect(g); g.connect(ac.destination);
      g.gain.setValueAtTime(.2, t); g.gain.exponentialRampToValueAtTime(.001, t + .22); o.start(t); o.stop(t + .25); });
  } catch {}
}
function checkAlarms() {
  let ch = false;
  for (const t of S.tasks) {
    if (t.del) continue;
    if (t.rep && t.done && t.alarm && dkey(t.alarm) <= dkey(now())) { t.done = false; t.u = now(); ch = true; }   // new day for a repeating task
    if (t.done || !t.alarm || t.alarm > now() || firedMap[t.id] === t.alarm) continue;
    firedMap[t.id] = t.alarm; localStorage.setItem(FKEY, JSON.stringify(firedMap)); ringQ = ringQ.then(() => ring(t));
  }
  if (ch) { save(); render(); }
}
async function ring(t) {
  if (t.done || t.del) return;
  ringing++; if (!PHONE) api.alarm(t.text);
  while (mode !== 'out' || busy) { reconcile(); await wait(300); }
  refresh(); let iv; if (!PHONE) { beep(); iv = setInterval(beep, 1400); }
  const r = await ask('⏰ وقتشه!', [], [{ label: 'انجام شد ✓', val: 'done', cls: 'pri' }, { label: '۱۰ دقیقه بعد', val: 'snz' }, { label: 'بستن', val: 'x' }], t.text);
  clearInterval(iv);
  if (r.act === 'done') { t.done = true; t.u = now(); } else if (r.act === 'snz') { t.alarm = now() + 6e5; t.u = now(); }
  if (t.rep && r.act !== 'snz') { t.alarm = nextOcc(t, now()); t.u = now(); }   // repeating: jump to the next occurrence
  ringing--; save(); render(); refresh(); reconcile();
}
const LN = () => window.Capacitor?.Plugins?.LocalNotifications;
const hid = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7) & 0x7fffffff;
function phoneAlarms() {                       // on the phone the alarms are scheduled natively, so they ring even if the app is closed
  if (!PHONE || !LN()) return; clearTimeout(pt);
  pt = setTimeout(async () => {
    try {
      const p = await LN().getPending(); if (p.notifications.length) await LN().cancel({ notifications: p.notifications });
      const l = [], base = t => ({ title: '⏰ یادآوری', body: t.text, channelId: 'alarm' });
      for (const t of live(S.tasks)) {
        if (t.rep && t.alarm) { for (const d of t.rep) l.push({ ...base(t), id: (hid(t.id) % 1e8) * 10 + +d, schedule: { on: { weekday: +d + 1, hour: Math.floor(t.tod / 60), minute: t.tod % 60 }, allowWhileIdle: true } }); }
        else if (!t.done && t.alarm > now()) l.push({ ...base(t), id: hid(t.id), schedule: { at: new Date(t.alarm), allowWhileIdle: true } });
      }
      if (l.length) await LN().schedule({ notifications: l.slice(0, 60) });
    } catch {}
  }, 800);
}

// ---------- window drag, size, menu (desktop only) ----------
if (!PHONE) {
  const drag = e0 => e0.addEventListener('pointerdown', e => {
    if (e.button || e.target.closest('button')) return;
    e0.setPointerCapture(e.pointerId); const sx = e.screenX, sy = e.screenY; api.dragStart();
    const mv = ev => api.dragMove(ev.screenX - sx, ev.screenY - sy);
    const up = () => { e0.removeEventListener('pointermove', mv); e0.removeEventListener('pointerup', up); api.dragEnd(); };
    e0.addEventListener('pointermove', mv); e0.addEventListener('pointerup', up);
  });
  drag($('#bar')); drag($('#house'));
  document.addEventListener('contextmenu', e => { e.preventDefault(); api.menu(); });
  document.addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); api.zoom(e.deltaY < 0 ? 1 : -1); } }, { passive: false });
}

// ---------- start ----------
(async () => {
  const had = localStorage.getItem(KEY);
  try { S = JSON.parse(had); } catch {}
  ensure();
  if (!had && !PHONE) {                          // bring tasks over from version 1/2
    const old = await api.load();
    S.tasks = old.map((t, i) => ({ id: String(t.id), text: t.text, done: t.done, g: 'inbox', c: i + 1, u: now() }));
  }
  if (PHONE) {
    document.body.classList.add('phone'); mode = 'out'; note.classList.add('open'); block.classList.remove('inside'); dogW.classList.remove('in'); setDog('sit');
    const ln = LN(); if (ln) { ln.requestPermissions(); ln.createChannel({ id: 'alarm', name: 'آلارم کارها', importance: 5, visibility: 1, vibration: true }); }
  } else setDog('sleep');
  save(); render();
  Sync.init({
    get: () => S,
    set: s => { S = s; ensure(); localStorage.setItem(KEY, JSON.stringify(S)); render(); stats(); phoneAlarms(); },
    status: (s, m) => { const c = $('#cloud'); c.dataset.s = s; c.title = m || 'همگام‌سازی'; }
  });
  setInterval(checkAlarms, 5000); checkAlarms();
})();
