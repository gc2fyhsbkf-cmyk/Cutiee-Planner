/*
 * Two-phone sharing with Supabase (free). Optional: the app works fine without it.
 *
 * Every rooms/job/stock/list/receipt/meal item is one row in a "records" table. Each phone:
 *  - pushes only what changed since the last sync (kept in a local snapshot, so offline edits survive),
 *  - pulls everything on open and when coming back to the app,
 *  - listens live (Supabase Realtime) so the other person's changes appear in about a second.
 * Exposes window.Sync = { panel, actions, pill, isLive }.
 */
(function () {
  'use strict';
  const S = window.ChoreStore;
  const UI = window.UI;
  const { $, esc, toast, confirmModal } = UI;
  const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';
  const CFG = 'chore-tiles:sync', SNAP = 'chore-tiles:sync-snap';
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* full or blocked */ } }
  };

  let cfg = store.get(CFG, {});
  if (!cfg.device) { cfg.device = Math.random().toString(36).slice(2, 10); store.set(CFG, cfg); }
  const saveCfg = () => store.set(CFG, cfg);
  let sb = null, user = null, channel = null, members = {}, state = 'off', lastSync = '', lastError = '';
  let pushTimer = null, pushing = false, pushAgain = false, queue = [], queueTimer = null;

  /* ---------------- mapping app data <-> rows ---------------- */
  const ARR = [
    ['room', (s) => s.rooms], ['task', (s) => s.tasks], ['place', (s) => s.grocery.places], ['item', (s) => s.grocery.items],
    ['stock', (s) => s.grocery.stock], ['list', (s) => s.grocery.list], ['trip', (s) => s.grocery.trips],
    ['kit', (s) => s.grocery.kits], ['recipe', (s) => s.grocery.recipes],
    ['topic', (s) => s.notes.topics], ['note', (s) => s.notes.items]
  ];
  const MAPS = [['plan', (s) => s.grocery.plan], ['alias', (s) => s.grocery.aliases]];
  const ORDER = ARR.map((a) => a[0]).concat(['plan', 'alias', 'settings']);
  const SHARED_SETTINGS = ['householdName', 'askLevel', 'defaultLevel', 'look', 'icons', 'theme', 'type'];

  function stable(v) {
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }
  const keyOf = (kind, id) => kind + '|' + id;
  function records(st) {
    const m = new Map();
    ARR.forEach(([k, get]) => (get(st) || []).forEach((x, i) => m.set(keyOf(k, x.id), Object.assign({}, x, { _pos: i }))));
    MAPS.forEach(([k, get]) => Object.entries(get(st) || {}).forEach(([id, v]) => m.set(keyOf(k, id), { v })));
    const shared = {};
    SHARED_SETTINGS.forEach((k) => { if (st.settings[k] !== undefined) shared[k] = st.settings[k]; });
    m.set(keyOf('settings', 'main'), shared);
    return m;
  }

  /** Put rows from the server into the app's data (without echoing them back). */
  function applyRows(rows) {
    if (!rows.length) return;
    rows = rows.slice().sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
    const st = JSON.parse(JSON.stringify(S.state));
    rows.forEach((r) => {
      const gone = r.deleted || !r.data;
      const a = ARR.find((x) => x[0] === r.kind);
      if (a) {
        const list = a[1](st);
        const i = list.findIndex((x) => x.id === r.id);
        if (gone) { if (i >= 0) list.splice(i, 1); return; }
        const d = Object.assign({}, r.data);
        d.__pos = d._pos; delete d._pos;
        if (i >= 0) list[i] = d; else list.push(d);
        return;
      }
      const m = MAPS.find((x) => x[0] === r.kind);
      if (m) { const obj = m[1](st); if (gone) delete obj[r.id]; else obj[r.id] = r.data.v; return; }
      if (r.kind === 'settings' && !gone) Object.assign(st.settings, r.data);
    });
    ARR.forEach(([, get]) => {
      const list = get(st);
      if (list.some((x) => x.__pos != null)) list.sort((a, b) => (a.__pos == null ? 1e9 : a.__pos) - (b.__pos == null ? 1e9 : b.__pos));
      list.forEach((x) => { delete x.__pos; });
    });
    S.replaceState(st);
    // The server and this phone now agree on these rows: remember that so they aren't pushed back.
    const cur = records(S.state);
    const snap = store.get(SNAP, {});
    rows.forEach((r) => { const k = keyOf(r.kind, r.id); if (cur.has(k)) snap[k] = stable(cur.get(k)); else delete snap[k]; });
    store.set(SNAP, snap);
  }

  /* ---------------- push / pull ---------------- */
  function schedulePush() {
    if (!isConnected()) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(push, 500);
  }
  async function push() {
    if (!isConnected()) return;
    if (pushing) { pushAgain = true; return; }
    pushing = true;
    try {
      const cur = records(S.state);
      const snap = store.get(SNAP, {});
      const before = Object.assign({}, snap);
      const rows = [];
      cur.forEach((v, k) => { const j = stable(v); if (snap[k] !== j) { const [kind, ...rest] = k.split('|'); rows.push({ k, j, row: { household_id: cfg.householdId, kind, id: rest.join('|'), data: v, deleted: false, device: cfg.device } }); } });
      Object.keys(snap).forEach((k) => { if (!cur.has(k)) { const [kind, ...rest] = k.split('|'); rows.push({ k, j: null, row: { household_id: cfg.householdId, kind, id: rest.join('|'), data: null, deleted: true, device: cfg.device } }); } });
      for (let i = 0; i < rows.length; i += 400) {
        const chunk = rows.slice(i, i + 400);
        const { error } = await sb.from('records').upsert(chunk.map((x) => x.row), { onConflict: 'household_id,kind,id' });
        if (error) throw error;
        const s2 = store.get(SNAP, {});
        chunk.forEach((x) => { if (x.j === null) delete s2[x.k]; else s2[x.k] = x.j; });
        store.set(SNAP, s2);
      }
      if (rows.length) { lastSync = new Date().toISOString(); try { tellOthers(rows, before, cur); } catch (e) { /* never block syncing */ } }
      if (state === 'offline') setState('live');
    } catch (e) {
      lastError = e.message || String(e);
      setState('offline');
      setTimeout(schedulePush, 15000);
    } finally {
      pushing = false;
      if (pushAgain) { pushAgain = false; schedulePush(); }
    }
  }
  /* ---------------- notifications ---------------- */
  /** After our own changes are saved, tell the other person's phones about the interesting ones. */
  function tellOthers(rows, before, cur) {
    if (!Object.keys(before).length) return; // first upload of a home: nothing to announce
    const me = cfg.displayName || 'Someone';
    const added = [], done = [], low = [], noted = [];
    rows.forEach(({ k, row }) => {
      if (row.deleted || !row.data) return;
      if (row.kind === 'list' && !before[k]) {
        const it = row.data.itemId && window.Grocery.getItem(row.data.itemId);
        added.push(it ? it.name : row.data.name);
      }
      if (row.kind === 'note' && !before[k]) {
        const t = (S.state.notes.topics || []).find((x) => x.id === row.data.topicId);
        noted.push({ topic: t ? t.name : 'the notepad', text: row.data.text.split('\n')[0].slice(0, 60) });
      }
      if (row.kind === 'task' && before[k]) {
        try { if ((row.data.history || []).length > (JSON.parse(before[k]).history || []).length) done.push(row.data.name); } catch (e) { /* ignore */ }
      }
    });
    if (rows.some((x) => x.row.kind === 'stock')) {
      const totals = (src) => { const t = {}; Object.entries(src).forEach(([k, v]) => { if (!k.startsWith('stock|')) return; const d = typeof v === 'string' ? JSON.parse(v) : v; t[d.itemId] = (t[d.itemId] || 0) + (Number(d.qty) || 0); }); return t; };
      const was = totals(before), now = totals(Object.fromEntries(cur));
      window.Grocery.data.items.forEach((it) => {
        if (it.noSuggest || !(it.id in was)) return;
        const a = was[it.id] || 0, b = now[it.id] || 0;
        if (a > it.lowAt && b <= it.lowAt) low.push(b ? `${it.name} is running low (${window.Grocery.fmtAmount(it.unit, b)} left)` : `${it.name} has run out`);
      });
    }
    const list = (a) => (a.length > 3 ? a.slice(0, 3).join(', ') + ` and ${a.length - 3} more` : a.join(', '));
    if (noted.length) {
      const topicsHit = Array.from(new Set(noted.map((n) => n.topic)));
      notify('notes', '📝 ' + (topicsHit.length === 1 ? topicsHit[0] : 'Notepad'), noted.length === 1 ? `${me} added “${noted[0].text}”${topicsHit.length === 1 ? '' : ' to ' + noted[0].topic}` : `${me} added ${noted.length} notes: ${list(noted.map((n) => n.text))}`, 'notes');
    }
    if (added.length) notify('list', '🛒 Shopping list', `${me} added ${list(added)}`, 'list');
    if (done.length) notify('chores', '✓ Chores', `${me} did ${list(done)}`, 'chores');
    if (low.length) notify('low', '🥛 Running low', low.join(' · '), 'low');
  }
  function notify(kind, title, text, tag) {
    if (!sb || !isConnected()) return;
    try { sb.functions.invoke('notify', { body: { action: 'event', household_id: cfg.householdId, kind, title, text, tag } }).catch(() => {}); } catch (e) { /* notifications are a bonus */ }
  }

  const PUSH_DEFAULTS = { list: true, chores: true, low: true, notes: true, daily: true, hour: 8 };
  const pushPrefs = () => Object.assign({}, PUSH_DEFAULTS, cfg.pushPrefs || {});
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  function pushSupport() {
    if (location.protocol === 'file:') return 'Notifications only work once the app is on the web (your GitHub Pages link).';
    if (isIOS() && !standalone()) return 'Open the app from its Home Screen icon (not Safari) to turn on notifications.';
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'This phone or browser can\'t do notifications. On iPhone you need iOS 16.4 or newer.';
    if (Notification.permission === 'denied') return 'Notifications are blocked for this app. On iPhone: Settings → Notifications → Our Home → Allow Notifications, then come back here.';
    return '';
  }
  const b64ToBytes = (b) => { const t = b.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b.length + 3) % 4); const s2 = atob(t); return Uint8Array.from(s2, (c) => c.charCodeAt(0)); };

  async function savePushSub(sub) {
    const { error } = await sb.from('push_subs').upsert({ endpoint: sub.endpoint, household_id: cfg.householdId, sub: sub.toJSON ? sub.toJSON() : sub, prefs: pushPrefs(), updated_at: new Date().toISOString() }, { onConflict: 'endpoint' });
    if (error) throw error;
  }
  async function turnOnPush() {
    const why = pushSupport();
    if (why) throw new Error(why);
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Notifications weren\'t allowed. If you tapped Don\'t Allow: iPhone Settings → Notifications → Our Home → Allow Notifications.');
    const { data, error } = await sb.functions.invoke('notify', { body: { action: 'key' } });
    if (error || !data || !data.publicKey) throw new Error('The notify function isn\'t set up yet. Do Part 2 of the guide (steps N1–N3).');
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (sub) { const same = sub.options && sub.options.applicationServerKey && btoa(String.fromCharCode(...new Uint8Array(sub.options.applicationServerKey))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') === data.publicKey; if (!same) { await sub.unsubscribe(); sub = null; } }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(data.publicKey) });
    await savePushSub(sub);
    cfg.pushOn = true; cfg.timerOk = !!data.timerOk; saveCfg();
  }
  async function turnOffPush() {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) { await sb.from('push_subs').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
    } catch (e) { /* already off */ }
    cfg.pushOn = false; saveCfg();
  }
  async function refreshPush() {
    // keep this phone's settings on the server, and notice if iOS dropped the subscription
    if (!cfg.pushOn || pushSupport()) return;
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (!sub) { cfg.pushOn = false; saveCfg(); rerender(); return; }
      await savePushSub(sub);
    } catch (e) { /* try again next time */ }
  }

  function notifyPanel() {
    const why = pushSupport();
    const p = pushPrefs();
    if (!cfg.pushOn) {
      return `<div class="notif"><h4>🔔 Notifications on this phone</h4>
        ${why ? `<p class="muted">${esc(why)}</p>` : `<p class="muted">Get a buzz when the other person adds to the shopping list or does a chore, when something runs low, plus a morning summary. Needs Part 2 of the setup guide done once (in Supabase).</p>
        <button class="btn primary" data-action="push-on">🔔 Turn on notifications</button>`}</div>`;
    }
    const hours = Array.from({ length: 17 }, (_, i) => i + 5);
    return `<div class="notif"><h4>🔔 Notifications on this phone: on</h4>
      ${cfg.timerOk === false ? '<p class="sync-msg bad">⚠️ Morning summaries can\'t run yet: in Supabase, switch off <b>Verify JWT</b> for the notify function (guide step N3), then tap Turn on notifications again.</p>' : ''}
      <label class="check"><input type="checkbox" data-pref="list" ${p.list ? 'checked' : ''}> When the other person adds to the shopping list</label>
      <label class="check"><input type="checkbox" data-pref="chores" ${p.chores ? 'checked' : ''}> When the other person does a chore</label>
      <label class="check"><input type="checkbox" data-pref="low" ${p.low ? 'checked' : ''}> When something runs low or runs out</label>
      <label class="check"><input type="checkbox" data-pref="notes" ${p.notes ? 'checked' : ''}> When the other person adds to the notepad</label>
      <label class="check"><input type="checkbox" data-pref="daily" ${p.daily ? 'checked' : ''}> Morning summary at
        <select data-pref="hour" class="inline-select">${hours.map((h) => `<option value="${h}" ${h === Number(p.hour) ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('')}</select></label>
      <p class="muted small">Morning summary: chores due, food to use today, what's running low, and tonight's meal. Nothing is sent if there's nothing to say.</p>
      <div class="row">
        <button class="btn" data-action="push-test">Send me a test</button>
        <button class="btn" data-action="push-preview">Preview morning summary</button>
        <button class="btn danger ghost" data-action="push-off">Turn off</button>
      </div></div>`;
  }
  document.addEventListener('change', (e) => {
    const k = e.target.dataset && e.target.dataset.pref;
    if (!k) return;
    cfg.pushPrefs = Object.assign(pushPrefs(), { [k]: e.target.type === 'checkbox' ? e.target.checked : Number(e.target.value) });
    saveCfg();
    refreshPush().then(() => toast('Notification settings saved'));
  });

  async function pullAll() {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from('records').select('kind,id,data,deleted,updated_by').eq('household_id', cfg.householdId).range(from, from + 999);
      if (error) throw error;
      out.push(...data);
      if (data.length < 1000) break;
    }
    return out;
  }
  /** Catch up: take the other phone's changes, keep any of ours that haven't been sent yet, then send ours. */
  async function syncNow() {
    if (!isConnected()) return;
    setState('syncing');
    try {
      const rows = await pullAll();
      const snap = store.get(SNAP, {});
      const cur = records(S.state);
      const apply = rows.filter((r) => {
        const k = keyOf(r.kind, r.id);
        const remote = r.deleted || !r.data ? undefined : stable(r.data);
        if (remote === snap[k]) return false;
        const local = cur.has(k) ? stable(cur.get(k)) : undefined;
        return local === snap[k]; // only if we have no unsent change of our own to that thing
      });
      applyRows(apply);
      await loadMembers();
      await push();
      lastSync = new Date().toISOString();
      setState('live');
    } catch (e) {
      lastError = e.message || String(e);
      setState('offline');
    }
  }
  async function loadMembers() {
    const { data } = await sb.from('members').select('user_id,display_name').eq('household_id', cfg.householdId);
    members = {};
    (data || []).forEach((m) => { members[m.user_id] = m.display_name || 'Someone'; });
  }

  /* ---------------- live updates ---------------- */
  function subscribe() {
    if (channel) { sb.removeChannel(channel); channel = null; }
    channel = sb.channel('home-' + cfg.householdId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'records', filter: 'household_id=eq.' + cfg.householdId }, (p) => {
        const r = p.new;
        if (!r || r.device === cfg.device) return;
        queue.push(r);
        clearTimeout(queueTimer);
        queueTimer = setTimeout(flushQueue, 250);
      })
      .subscribe((st) => {
        if (st === 'SUBSCRIBED') setState('live');
        else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') setState('offline');
      });
  }
  async function flushQueue() {
    const rows = queue;
    queue = [];
    if (rows.some((r) => r.updated_by && !members[r.updated_by])) { try { await loadMembers(); } catch (e) { /* names are a nicety */ } }
    const before = records(S.state);
    applyRows(rows);
    // A friendly heads-up for the things you'd want to know about.
    rows.forEach((r) => {
      const who = members[r.updated_by] || 'Someone';
      if (r.deleted || !r.data) return;
      const k = keyOf(r.kind, r.id);
      if (r.kind === 'list' && !before.has(k)) {
        const it = r.data.itemId && window.Grocery.getItem(r.data.itemId);
        toast(`🛒 ${who} added ${it ? it.name : r.data.name} to the list`);
      }
      if (r.kind === 'note' && !before.has(k)) {
        const t = (S.state.notes.topics || []).find((x) => x.id === r.data.topicId);
        toast(`📝 ${who} added “${String(r.data.text).split('\n')[0].slice(0, 50)}”${t ? ' to ' + t.name : ''}`);
      }
      if (r.kind === 'task') {
        const old = before.get(k);
        if (old && (r.data.history || []).length > (old.history || []).length) toast(`✓ ${who} did “${r.data.name}”`);
      }
    });
  }

  /* ---------------- setup / auth ---------------- */
  const isConnected = () => !!(sb && user && cfg.householdId);
  const isLive = () => isConnected() && state === 'live';
  function setState(s) { state = s; const p = document.getElementById('sync-pill'); if (p) p.outerHTML = pill(); }

  function loadLib() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = LIB;
      s.onload = res;
      s.onerror = () => rej(new Error('Couldn\'t reach Supabase. Check your internet connection.'));
      document.head.appendChild(s);
    });
  }
  async function client() {
    if (sb) return sb;
    await loadLib();
    sb = window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'chore-tiles-auth' } });
    const { data } = await sb.auth.getSession();
    user = data && data.session ? data.session.user : null;
    return sb;
  }
  async function start() {
    if (!cfg.url || !cfg.key) return;
    try {
      await client();
      if (isConnected()) { await syncNow(); subscribe(); refreshPush(); }
      rerender();
    } catch (e) { lastError = e.message; setState('offline'); }
  }

  /** Secret keys must never live in an app: refuse sb_secret_ and old-style service_role keys. */
  function isSecretKey(k) {
    if (/^sb_secret_/.test(k)) return true;
    if (/^eyJ/.test(k)) { try { return JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role !== 'anon'; } catch (e) { return true; } }
    return false;
  }
  /** Find the Project URL and publishable key anywhere in pasted text (Connect box, .env lines, settings pages). */
  function sniff(text) {
    const t = String(text || '');
    let url = (t.match(/https:\/\/([a-z0-9]{15,30})\.supabase\.(co|in)/i) || [])[0] || '';
    if (!url) { const ref = (t.match(/postgres\.([a-z0-9]{15,30})[:@]/i) || t.match(/db\.([a-z0-9]{15,30})\.supabase/i) || t.match(/project\/([a-z0-9]{15,30})\b/i) || [])[1]; if (ref) url = `https://${ref}.supabase.co`; }
    let key = (t.match(/sb_publishable_[A-Za-z0-9_-]+/) || [])[0] || '';
    if (!key) { const jwts = t.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) || []; key = jwts.find((j) => !isSecretKey(j)) || ''; }
    return { url, key, secret: /sb_secret_/.test(t) };
  }
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'sy-blob') return;
    const f = sniff(e.target.value);
    const box = document.getElementById('sy-found');
    if (f.url) document.getElementById('sy-url').value = f.url;
    if (f.key) document.getElementById('sy-key').value = f.key;
    box.innerHTML = `<li class="${f.url ? 'yes' : 'no'}">Project URL: ${f.url ? '✓ ' + esc(f.url) : 'not found yet'}</li>
      <li class="${f.key ? 'yes' : 'no'}">Publishable key: ${f.key ? '✓ found (' + esc(f.key.slice(0, 18)) + '…)' : 'not found yet. See step 3b of the guide'}</li>
      ${f.secret ? '<li class="no">⚠️ That text has a SECRET key in it. It has been ignored. Don\'t paste secret keys anywhere.</li>' : ''}`;
  });
  const URL_RE = /^https:\/\/[a-z0-9-]+\.supabase\.(co|in)\/?$/i;
  function cleanUrl(u) { u = String(u || '').trim().replace(/\/+$/, ''); if (/^[a-z0-9]{15,30}$/i.test(u)) u = `https://${u}.supabase.co`; return u; }

  function encodeSetup() { return 'OURHOME-' + btoa(JSON.stringify({ u: cfg.url, k: cfg.key, c: cfg.code, n: cfg.homeName || '' })); }
  function decodeSetup(text) {
    const m = String(text || '').replace(/\s+/g, '').match(/OURHOME-([A-Za-z0-9+/=]+)/);
    if (!m) return null;
    try { const o = JSON.parse(atob(m[1])); return o.u && o.k ? o : null; } catch (e) { return null; }
  }

  function friendly(err) {
    const m = (err && err.message) || String(err);
    if (/Invalid login credentials/i.test(m)) return 'That email and password don\'t match. Check them, or tap Create account if you haven\'t made one yet.';
    if (/already registered|already exists/i.test(m)) return 'That email already has an account. Tap Sign in instead.';
    if (/Email not confirmed/i.test(m)) return 'Supabase is waiting for an email confirmation. Do Step 4 of the guide (turn off "Confirm email"), then tap Sign in.';
    if (/Password should be|at least 6/i.test(m)) return 'Password needs at least 6 characters.';
    if (/Invalid API key|No API key|apikey/i.test(m)) return 'The key doesn\'t look right. Copy the Publishable key again (Step 3).';
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Couldn\'t reach Supabase. Check the Project URL and your internet connection.';
    if (/create_household|join_household|function .* does not exist|schema cache|relation .* does not exist/i.test(m)) return 'The database isn\'t set up yet. Do Step 2 of the guide (paste and run setup.sql).';
    return m;
  }
  const rerender = () => window.dispatchEvent(new Event('hashchange'));

  /* ---------------- settings panel ---------------- */
  function pill() {
    if (!cfg.url) return '<span id="sync-pill" hidden></span>';
    const map = { live: ['ok', '☁️ Shared · live'], syncing: ['', '⏳ Syncing…'], offline: ['warn', '⚠️ Offline: will catch up'], off: ['', '☁️ Not signed in'] };
    const [cls, label] = isConnected() ? map[state] || map.off : map.off;
    return `<button id="sync-pill" class="sync-pill ${cls}" data-go="settings" title="${esc(lastError || '')}">${label}</button>`;
  }

  function panel() {
    let body = '';
    if (!cfg.url || !cfg.key) {
      body = `
        <p class="muted">Use the app on both your phones, with changes showing up on the other phone straight away. It's free with Supabase. Follow the setup guide (SUPABASE-SETUP.md in the project). It takes about 15 minutes, once.</p>
        <div class="sync-choice">
          <details class="sync-step" open><summary><b>Setting it up on the first phone</b></summary>
            <label class="field"><span>Paste what you copied from Supabase here. A whole block of text is fine: the app picks out the two bits it needs.</span>
              <textarea id="sy-blob" rows="4" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste here…"></textarea></label>
            <ul class="sy-found" id="sy-found"><li class="no">Project URL: not found yet</li><li class="no">Publishable key: not found yet</li></ul>
            <details class="more"><summary>Or type them in separately</summary>
              <label class="field"><span>Project URL (https://….supabase.co, or just the project code)</span><input id="sy-url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://xxxxxxxx.supabase.co"></label>
              <label class="field"><span>Publishable key (starts sb_publishable_)</span><input id="sy-key" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="sb_publishable_…"></label>
            </details>
            <button class="btn primary" data-action="sync-connect">Connect</button>
          </details>
          <details class="sync-step"><summary><b>I've been sent a setup code</b> (second phone)</summary>
            <label class="field"><span>Paste the whole code (starts OURHOME-)</span><textarea id="sy-code" rows="3" autocapitalize="off" spellcheck="false"></textarea></label>
            <button class="btn primary" data-action="sync-paste">Continue</button>
          </details>
        </div>`;
    } else if (!user) {
      body = `
        <p class="muted">Connected to Supabase ✓. Now make an account for this phone: each person has their own. If you've made one before, just sign in.</p>
        <div class="grid3">
          <label class="field"><span>Your name</span><input id="sy-name" autocomplete="given-name" value="${esc(cfg.displayName || '')}" placeholder="e.g. Sam"></label>
          <label class="field"><span>Email</span><input id="sy-email" type="email" autocomplete="username" autocapitalize="off" value="${esc(cfg.email || '')}"></label>
          <label class="field"><span>Password (6+ characters)</span><input id="sy-pass" type="password" autocomplete="current-password"></label>
        </div>
        <div class="row"><button class="btn primary" data-action="sync-signup">Create account</button><button class="btn" data-action="sync-signin">Sign in</button>
        <span class="spacer"></span><button class="btn danger ghost" data-action="sync-forget">Use a different Supabase project</button></div>`;
    } else if (!cfg.householdId) {
      body = `
        <p class="muted">Signed in as <b>${esc(user.email)}</b>. Last step:</p>
        ${cfg.pendingCode ? `<p>You were invited to <b>${esc(cfg.pendingName || 'a shared home')}</b>.</p>
          <div class="row"><button class="btn primary" data-action="sync-join" data-code="${esc(cfg.pendingCode)}">Join home ${esc(cfg.pendingCode)}</button></div>
          <p class="muted small">Joining replaces what's on this phone with the shared home's data.</p>` : `
          <div class="sync-choice">
            <div class="sync-step"><b>First phone?</b><p class="muted small">Starts a shared home and uploads what's already on this phone.</p><button class="btn primary" data-action="sync-create">Start our shared home</button></div>
            <div class="sync-step"><b>Joining?</b><label class="field"><span>Home code</span><input id="sy-join" maxlength="6" autocapitalize="characters" placeholder="ABC123"></label><button class="btn" data-action="sync-join">Join</button></div>
          </div>`}
        <div class="row"><button class="btn ghost" data-action="sync-signout">Sign out</button></div>`;
    } else {
      const names = Object.values(members);
      body = `
        <p>${pill()} ${lastSync ? `<small class="muted">Last synced ${esc(new Date(lastSync).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }))}</small>` : ''}</p>
        ${lastError && state === 'offline' ? `<p class="muted small">Last problem: ${esc(friendly(lastError))}</p>` : ''}
        <p>Shared home: <b>${esc(cfg.homeName || 'Our Home')}</b> · code <b class="code">${esc(cfg.code || '')}</b><br>
        <span class="muted">${names.length ? 'Members: ' + names.map(esc).join(', ') : ''}</span></p>
        <p class="muted small">To add the other phone, send them the setup code. They paste it into Settings → Share between phones.</p>
        <div class="row">
          <button class="btn primary" data-action="sync-copy">📋 Copy setup code for the other phone</button>
          <button class="btn" data-action="sync-now">↻ Sync now</button>
          <button class="btn ghost" data-action="sync-signout">Sign out</button>
          <button class="btn danger ghost" data-action="sync-leave">Stop sharing on this phone</button>
        </div>
        ${notifyPanel()}`;
    }
    return `<div class="panel settings" id="sync-panel"><h3>📱 Share between phones</h3>${body}<p class="sync-msg" id="sy-msg" hidden></p></div>`;
  }

  function msg(text, ok) { const p = document.getElementById('sy-msg'); if (!p) { toast(text); return; } p.textContent = text; p.hidden = false; p.className = 'sync-msg ' + (ok ? 'ok' : 'bad'); }
  const val = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
  async function busy(btn, fn) {
    if (btn) { btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = 'Working…'; }
    try { await fn(); } catch (e) { msg(friendly(e)); } finally { if (btn && document.body.contains(btn)) { btn.disabled = false; btn.textContent = btn.dataset.label; } }
  }

  async function afterJoin(h, isNew) {
    cfg.householdId = h.id; cfg.code = h.code; cfg.homeName = h.name; delete cfg.pendingCode; delete cfg.pendingName; saveCfg();
    if (isNew) {
      store.set(SNAP, {});
      await push();
    } else {
      const rows = await pullAll();
      store.set(SNAP, {});
      S.replaceState({ settings: S.state.settings, rooms: [], tasks: [], grocery: {} });
      store.set(SNAP, {});
      applyRows(rows.filter((r) => !r.deleted && r.data));
      if (!rows.length) await push();
    }
    await loadMembers();
    subscribe();
    lastSync = new Date().toISOString();
    setState('live');
    rerender();
  }

  const actions = {
    'sync-connect': (el) => busy(el, async () => {
      const f = sniff(val('sy-blob'));
      const url = cleanUrl(f.url || val('sy-url')), key = f.key || val('sy-key');
      if (!url && !key) throw new Error('Paste the text from Supabase into the box first (step 3 of the guide).');
      if (!key) throw new Error('Got the Project URL ✓ but not the publishable key yet. Do step 3b of the guide and paste that too (you can paste both into the box, one after the other).');
      if (!URL_RE.test(url)) throw new Error('The Project URL should look like https://abcdefgh.supabase.co (Step 3 of the guide).');
      if (!/^(sb_publishable_|eyJ)/.test(key) || isSecretKey(key)) throw new Error('That isn\'t the publishable key. It starts with sb_publishable_ (Step 3 of the guide). Never use a secret or service_role key.');
      cfg.url = url; cfg.key = key; saveCfg(); sb = null;
      await client();
      rerender();
    }),
    'sync-paste': (el) => busy(el, async () => {
      const o = decodeSetup(val('sy-code'));
      if (!o || isSecretKey(o.k)) throw new Error('That doesn\'t look like a setup code. It should start with OURHOME-. Ask for it to be copied again.');
      cfg.url = o.u; cfg.key = o.k; cfg.pendingCode = o.c || ''; cfg.pendingName = o.n || ''; saveCfg(); sb = null;
      await client();
      rerender();
    }),
    'sync-signup': (el) => busy(el, async () => {
      const name = val('sy-name'), email = val('sy-email'), pass = document.getElementById('sy-pass').value;
      if (!name) throw new Error('Add your name, so the other phone can show who changed what.');
      if (!email || !pass) throw new Error('Fill in an email and a password.');
      cfg.displayName = name; cfg.email = email; saveCfg();
      const { data, error } = await sb.auth.signUp({ email, password: pass });
      if (error) throw error;
      if (!data.session) throw new Error('Account made, but Supabase wants the email confirmed first. Do Step 4 of the guide (turn off "Confirm email"), then tap Sign in.');
      user = data.session.user;
      rerender();
    }),
    'sync-signin': (el) => busy(el, async () => {
      const email = val('sy-email'), pass = document.getElementById('sy-pass').value;
      if (val('sy-name')) cfg.displayName = val('sy-name');
      cfg.email = email; saveCfg();
      const { data, error } = await sb.auth.signInWithPassword({ email, password: pass });
      if (error) throw error;
      user = data.user;
      if (cfg.householdId) { await syncNow(); subscribe(); }
      rerender();
    }),
    'sync-create': (el) => busy(el, async () => {
      const { data, error } = await sb.rpc('create_household', { p_name: S.state.settings.householdName || 'Our Home', p_display: cfg.displayName || '' });
      if (error) throw error;
      await afterJoin(Array.isArray(data) ? data[0] : data, true);
      toast('Shared home started! Now copy the setup code for the other phone.');
    }),
    'sync-join': (el) => {
      const code = (el.dataset.code || val('sy-join')).toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code)) { msg('The home code is 6 letters/numbers.'); return; }
      const doIt = () => busy(el, async () => {
        const { data, error } = await sb.rpc('join_household', { p_code: code, p_display: cfg.displayName || '' });
        if (error) throw error;
        await afterJoin(Array.isArray(data) ? data[0] : data, false);
        toast('Joined! You\'re now sharing everything.');
      });
      if (S.state.rooms.length || window.Grocery.data.items.length) confirmModal('Join the shared home?', 'What\'s on this phone now will be replaced by the shared home\'s data. Export a backup first if you want to keep it.', 'Join', doIt);
      else doIt();
    },
    'sync-copy': () => {
      const code = encodeSetup();
      const done = () => toast('Setup code copied. Send it to the other phone by text or WhatsApp.');
      (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(done, () => {
        UI.openModal({ title: 'Setup code', body: `<p class="muted">Copy all of this and send it to the other phone:</p><textarea rows="5" readonly onclick="this.select()">${esc(code)}</textarea>`, submit: 'Done', noCancel: true });
      });
    },
    'sync-now': (el) => busy(el, async () => { await syncNow(); msg('All synced ✓', true); }),
    'sync-signout': () => confirmModal('Sign out?', 'The app keeps working on this phone; changes sync again when you sign back in.', 'Sign out', async () => {
      if (channel) { sb.removeChannel(channel); channel = null; }
      await sb.auth.signOut();
      user = null; setState('off'); rerender();
    }),
    'sync-leave': () => confirmModal('Stop sharing on this phone?', 'This phone keeps a copy of everything but stops syncing. The other phone isn\'t affected.', 'Stop sharing', async () => {
      if (channel) { sb.removeChannel(channel); channel = null; }
      try { await sb.auth.signOut(); } catch (e) { /* offline is fine */ }
      cfg = { device: cfg.device }; saveCfg(); store.set(SNAP, {}); sb = null; user = null; setState('off'); rerender();
    }),
    'push-on': (el) => busy(el, async () => { await turnOnPush(); rerender(); toast(cfg.timerOk === false ? 'Notifications on, but see the warning about morning summaries' : 'Notifications are on 🔔'); }),
    'push-off': (el) => busy(el, async () => { await turnOffPush(); rerender(); toast('Notifications off for this phone'); }),
    'push-test': (el) => busy(el, async () => {
      const { data, error } = await sb.functions.invoke('notify', { body: { action: 'test' } });
      if (error) throw new Error('The notify function didn\'t answer. Check guide steps N1–N3.');
      msg(data && data.sent ? 'Test sent: it should pop up in a few seconds. (On iPhone, lock the screen or leave the app to see it.)' : 'Nothing was sent: try Turn off, then Turn on notifications again.', !!(data && data.sent));
    }),
    'push-preview': (el) => busy(el, async () => {
      const { error } = await sb.functions.invoke('notify', { body: { action: 'summary-now' } });
      if (error) throw new Error('The notify function didn\'t answer. Check guide steps N1–N3.');
      msg('Preview sent.', true);
    }),
    'sync-forget': () => { cfg = { device: cfg.device }; saveCfg(); sb = null; user = null; rerender(); }
  };

  S.subscribe(schedulePush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { try { if (navigator.clearAppBadge) navigator.clearAppBadge(); } catch (e) { /* optional */ } }
    if (document.visibilityState === 'visible' && isConnected()) { syncNow(); if (!channel || channel.state !== 'joined') subscribe(); }
  });
  window.addEventListener('online', () => { if (isConnected()) syncNow(); });
  start();

  window.Sync = { panel, actions, pill, isLive, isConnected, myName: () => cfg.displayName || '' };
})();
