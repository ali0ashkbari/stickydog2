'use strict';
const $ = s => document.querySelector(s), wait = ms => new Promise(r => setTimeout(r, ms));
const app = $('#app'), block = $('#block'), dogW = $('#dog'), dogS = $('#dogSvg'), note = $('#note'),
  list = $('#list'), inp = $('#inp'), say = $('#say'), de = document.documentElement;
let tasks = [], mode = 'in', busy = false, hovering = false, nBite = 0, nWrite = 0, typing = false, party = false,
  queue = Promise.resolve(), lt, tt;
const fa = n => n.toLocaleString('fa-IR');
const setFlips = p => { app.classList.toggle('fx', !!p.fx); app.classList.toggle('fy', !!p.fy); };
api.onFlips(setFlips);
const setDog = s => dogS.setAttribute('class', 's-' + s);
const speak = t => { say.textContent = t; say.style.display = t ? 'block' : 'none'; };

// what the dog is doing while it sits outside
function refresh() {
  if (mode !== 'out' || busy) return;
  if (nBite) { setDog('bite'); speak('نوم نوم!'); }
  else if (nWrite || typing) { setDog('write'); speak('✎ …'); }
  else if (party) { setDog('happy'); speak('همه‌ی کارها تموم شد! 🎉'); }
  else { setDog('sit'); speak(''); }
}
function save() {
  api.save(tasks);
  const left = tasks.filter(t => !t.done).length;
  $('#cnt').textContent = tasks.length ? `${fa(left)} از ${fa(tasks.length)}` : '';
  $('#num').textContent = left ? fa(left) : (tasks.length ? '✓' : '');
}

// ---------- hover: dog comes out / goes back into its house ----------
async function open() {
  busy = true;
  setFlips(await api.plan()); await api.expand(true); await wait(80);
  setDog('sit'); block.classList.remove('inside'); dogW.classList.remove('in'); dogW.classList.add('moving');
  await wait(1000); dogW.classList.remove('moving');
  note.classList.add('open'); await wait(350);
  mode = 'out'; busy = false; refresh(); reconcile();
}
async function close() {
  busy = true; speak(''); note.classList.remove('open'); await wait(300);
  setDog('sit'); dogW.classList.add('moving', 'in'); await wait(1000); dogW.classList.remove('moving');
  setDog('sleep'); block.classList.add('inside');
  await api.expand(false); mode = 'in'; busy = false; reconcile();
}
function reconcile() {
  if (busy) return;
  const want = hovering || document.activeElement === inp || nBite + nWrite > 0 || typing;
  if (want && mode === 'in') open(); else if (!want && mode === 'out') close();
}
de.addEventListener('mouseenter', () => { clearTimeout(lt); hovering = true; reconcile(); });
de.addEventListener('mouseleave', () => { clearTimeout(lt); lt = setTimeout(() => { hovering = false; reconcile(); }, 600); });
inp.addEventListener('blur', () => setTimeout(reconcile, 300));
inp.addEventListener('input', () => {            // typing -> dog takes out paper and pencil
  typing = true; clearTimeout(tt); refresh();
  tt = setTimeout(() => { typing = false; refresh(); reconcile(); }, 1500);
});

// ---------- tasks ----------
function makeLi(t, txt) {
  const li = document.createElement('li'), lb = document.createElement('label'), cb = document.createElement('input'),
    i = document.createElement('i'), sp = document.createElement('span'), x = document.createElement('button');
  lb.className = 'chk'; cb.type = 'checkbox'; cb.checked = t.done; lb.append(cb, i);
  sp.className = 't' + (t.done ? ' done' : ''); sp.dir = 'auto'; sp.textContent = txt;
  x.className = 'del'; x.textContent = '×'; x.title = 'حذف';
  cb.onchange = () => toggle(t, sp, li, cb);
  x.onclick = () => { tasks = tasks.filter(k => k !== t); li.remove(); save(); };
  li.append(lb, sp, x); return li;
}
function render() { list.replaceChildren(...tasks.map(t => makeLi(t, t.text))); save(); }

async function addTask(text) {
  text = text.trim(); if (!text) return;
  const t = { id: Date.now() + Math.random(), text, done: false };
  tasks.push(t); save();
  nWrite++; refresh();
  const li = makeLi(t, ''), sp = li.querySelector('.t'), cb = li.querySelector('input');
  cb.disabled = true; list.append(li);
  const ch = [...text], step = Math.min(70, 1400 / ch.length);
  for (let i = 1; i <= ch.length; i++) { sp.textContent = ch.slice(0, i).join(''); list.scrollTop = list.scrollHeight; await wait(step); }
  cb.disabled = false; nWrite--; refresh(); reconcile();
}
function crumbs(li) {
  for (let i = 0; i < 8; i++) {
    const s = document.createElement('b'); s.className = 'cr';
    s.style.cssText = `--dx:${(Math.random() - .5) * 60}px;--dy:${10 + Math.random() * 25}px;left:${20 + Math.random() * 60}%`;
    li.append(s); setTimeout(() => s.remove(), 900);
  }
}
async function toggle(t, sp, li, cb) {
  t.done = cb.checked; save();
  if (!t.done) { sp.classList.remove('done', 'biting'); return; }
  nBite++; refresh(); sp.classList.add('biting'); crumbs(li);
  await wait(1000);
  sp.classList.remove('biting'); if (t.done) sp.classList.add('done');
  nBite--; refresh();
  if (nBite === 0 && tasks.length && tasks.every(k => k.done)) { party = true; refresh(); await wait(2200); party = false; }
  refresh(); reconcile();
}
const submit = () => { const v = inp.value; inp.value = ''; typing = false; queue = queue.then(() => addTask(v)); };
inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) submit(); });
$('#btn').addEventListener('click', () => { submit(); inp.focus(); });

// ---------- drag, size, menu ----------
function drag(el) {
  el.addEventListener('pointerdown', e => {
    if (e.button || e.target.closest('button')) return;
    el.setPointerCapture(e.pointerId);
    const sx = e.screenX, sy = e.screenY; api.dragStart();
    const mv = ev => api.dragMove(ev.screenX - sx, ev.screenY - sy);
    const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); api.dragEnd(); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
  });
}
drag($('#bar')); drag($('#house'));
document.addEventListener('contextmenu', e => { e.preventDefault(); api.menu(); });
document.addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); api.zoom(e.deltaY < 0 ? 1 : -1); } }, { passive: false });

setDog('sleep');
api.load().then(t => { tasks = t; render(); });
