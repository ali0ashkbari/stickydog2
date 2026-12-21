'use strict';
// Sync through the user's own e-mail account (Firebase Auth) + one Firestore document, via plain REST calls.
const Sync = (() => {
  const K = 'dogsticky.sync'; let cfg = null, tok = null, busy = false, dt, lastErr = '';
  try { cfg = JSON.parse(localStorage.getItem(K)); } catch {}
  const hooks = { get: () => ({ groups: [], tasks: [] }), set() {}, status() {} };
  const J = async (u, o) => { const r = await fetch(u, o), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error?.message || r.status); return j; };
  const byId = (a, b) => a.id < b.id ? -1 : 1;
  const canon = s => JSON.stringify(s, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v);
  const sig = s => canon({ groups: [...s.groups].sort(byId), tasks: [...s.tasks].sort(byId) });
  const mg = (x, y) => { const o = new Map(); for (const i of [...x, ...y]) { const p = o.get(i.id); if (!p || (i.u || 0) > (p.u || 0)) o.set(i.id, i); } return [...o.values()]; };
  const merge = (a, b) => ({ groups: mg(a.groups, b.groups), tasks: mg(a.tasks, b.tasks) });

  async function auth(mode, c) {
    const key = encodeURIComponent(c.apiKey.trim());
    const j = await J(`https://identitytoolkit.googleapis.com/v1/accounts:${mode === 'signUp' ? 'signUp' : 'signInWithPassword'}?key=${key}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: c.email.trim(), password: c.password, returnSecureToken: true }) });
    cfg = { projectId: c.projectId.trim(), apiKey: c.apiKey.trim(), email: c.email.trim(), refresh: j.refreshToken, uid: j.localId };
    tok = { t: j.idToken, exp: Date.now() + (+j.expiresIn - 60) * 1000 };
    localStorage.setItem(K, JSON.stringify(cfg));
  }
  async function token() {
    if (tok && tok.exp > Date.now()) return tok.t;
    const j = await J(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(cfg.apiKey)}`,
      { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(cfg.refresh) });
    tok = { t: j.id_token, exp: Date.now() + (+j.expires_in - 60) * 1000 }; return tok.t;
  }
  const url = () => `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/users/${cfg.uid}`;
  async function pull() {
    const r = await fetch(url(), { headers: { Authorization: 'Bearer ' + await token() } });
    if (r.status === 404) return null;
    const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || r.status);
    const s = JSON.parse(j.fields.json.stringValue);
    return Array.isArray(s.groups) && Array.isArray(s.tasks) ? s : null;
  }
  const push = async s => J(url() + '?updateMask.fieldPaths=json', { method: 'PATCH', headers: { Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { json: { stringValue: JSON.stringify(s) } } }) });

  async function run() {
    if (!cfg || busy) return; busy = true; lastErr = '';
    try {
      const rem = await pull(), loc = hooks.get();            // read local state AFTER the network wait
      const m = rem ? merge(loc, rem) : loc;
      if (sig(m) !== sig(loc)) hooks.set(m);
      if (!rem || sig(m) !== sig(rem)) await push(m);
      hooks.status('ok', 'همگام');
    } catch (e) { lastErr = e.message; hooks.status('err', e.message); }
    busy = false;
  }
  return {
    init(h) { Object.assign(hooks, h); hooks.status(cfg ? 'ok' : 'off', cfg ? cfg.email : ''); if (cfg) run(); setInterval(() => cfg && run(), 20000); addEventListener('focus', () => cfg && run()); },
    dirty() { if (!cfg) return; clearTimeout(dt); dt = setTimeout(run, 1500); },
    get cfg() { return cfg; },
    async connect(mode, c) { await auth(mode, c); await run(); if (lastErr) throw new Error(lastErr); },
    off() { cfg = null; tok = null; localStorage.removeItem(K); hooks.status('off', ''); },
    _merge: merge, _sig: sig
  };
})();
