/* App shell: top menu, sidebar, hub, settings, routing, global events. */
(function () {
  'use strict';
  const D = window.ChoreDates;
  const S = window.ChoreStore;
  const G = window.Grocery;
  const { $, $$, esc, inkFor, plural, route, go, openModal, confirmModal, toast, liveFaces, download } = window.UI;
  const SECTIONS = { chores: window.Chores, groceries: window.Groceries };
  const view = $('#view');
  let filter = '';
  let lastPath = '';

  const ctx = {
    get filter() { return filter; },
    matches: (text) => !filter || String(text || '').toLowerCase().includes(filter),
    title(t, sub, search) {
      $('#page-title').textContent = t;
      $('#page-sub').textContent = sub || '';
      $('.search').hidden = !search;
    }
  };

  function render() {
    const r = route();
    const path = location.hash;
    if (path !== lastPath) { filter = ''; $('#search').value = ''; lastPath = path; }
    document.body.dataset.theme = S.state.settings.theme === 'olive' ? 'olive' : 'cream';
    document.body.dataset.section = r.section;
    document.body.classList.remove('drawer-open');
    renderTopMenu(r);
    renderSidebar(r);
    if (SECTIONS[r.section]) SECTIONS[r.section].render(r, view, ctx);
    else if (r.section === 'settings') viewSettings();
    else viewHub();
  }

  /* ---------------- top menu (Home · Chores · Groceries) ---------------- */
  function renderTopMenu(r) {
    $$('.switcher [data-go]').forEach((b) => {
      const target = b.dataset.go || 'hub';
      b.classList.toggle('active', target === r.section || (target === '' && r.section === 'hub'));
    });
    const c = window.Chores.summary(), g = window.Groceries.summary();
    $('#sw-chores').textContent = c.overdue ? c.overdue : '';
    $('#sw-groceries').textContent = g.soon + g.suggest ? g.soon + g.suggest : '';
  }

  /* ---------------- sidebar: changes with the section ---------------- */
  function renderSidebar(r) {
    const mod = SECTIONS[r.section];
    const current = location.hash.replace(/^#\/?/, '');
    let html = '';
    if (mod) {
      const sb = mod.sidebar();
      html += `<div class="stats">${sb.stats.map(([n, label, cls, nav]) => `<button class="stat ${n ? cls : ''}" data-go="${nav}"><b>${n}</b><span>${label}</span></button>`).join('')}</div>`;
      html += `<nav class="nav" aria-label="${r.section}">${sb.nav.map(([path, icon, label]) => {
        const active = current === path || (path.split('/').length === 1 && current.startsWith(path) && !sb.nav.some((n) => n[0] !== path && current.startsWith(n[0])));
        return `<button data-go="${path}" class="${active ? 'active' : ''}"><i>${icon}</i> ${label}</button>`;
      }).join('')}</nav>`;
      html += `<div class="side-section"><h4>Quick add</h4>${sb.quick.map(([a, label]) => `<button class="side-btn" data-action="${a}">${label}</button>`).join('')}</div>`;
    } else {
      const c = window.Chores.summary(), g = window.Groceries.summary();
      html += `<div class="stats">
        <button class="stat ${c.overdue ? 'bad' : ''}" data-go="chores/due"><b>${c.overdue}</b><span>chores overdue</span></button>
        <button class="stat ${g.soon ? 'warn' : ''}" data-go="groceries"><b>${g.soon}</b><span>food to use</span></button>
        <button class="stat" data-go="groceries/list"><b>${g.list}</b><span>on the list</span></button></div>`;
      html += `<nav class="nav"><button data-go="" class="${r.section === 'hub' ? 'active' : ''}"><i>⌂</i> Home</button>
        <button data-go="chores"><i>🧹</i> Chores</button><button data-go="groceries"><i>🧺</i> Groceries</button></nav>`;
    }
    $('#side-dynamic').innerHTML = html;
    $('#hh-name').textContent = S.state.settings.householdName || 'Our Home';
    $('#nav-settings').classList.toggle('active', r.section === 'settings');
  }

  /* ---------------- hub: the two big tiles ---------------- */
  function viewHub() {
    const h = new Date().getHours();
    ctx.title((h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + ' ♡', new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }), false);
    const c = window.Chores.summary(), g = window.Groceries.summary();
    const choreFaces = c.rooms ? [
      `<strong>${c.overdue ? plural(c.overdue, 'job') + ' overdue' : 'Nothing overdue ✓'}</strong><span>${c.today} due today · ${c.week} this week</span>`
    ].concat(c.next.map((x) => `<strong>${esc(x.t.name)}</strong><span>${esc((S.getRoom(x.t.roomId) || {}).name)} · ${esc(x.st.label)}</span>`))
      : ['<strong>Set up your rooms</strong><span>Tap to start</span>'];
    const sug = G.suggestions();
    const soon = G.useSoon().map((b) => ({ b, it: G.getItem(b.itemId) })).filter((x) => x.it);
    const grocFaces = g.places ? [
      `<strong>${plural(g.list, 'item')} on the list</strong><span>${g.suggest ? `${g.suggest} suggested to restock` : 'Nothing running low'}</span>`
    ].concat(soon.slice(0, 2).map((x) => `<strong>${esc(x.it.emoji)} ${esc(x.it.name)}</strong><span>${esc(G.expiryInfo(x.b.expiry).label)}</span>`))
      .concat(sug.slice(0, 2).map((x) => `<strong>${esc(x.item.emoji)} ${esc(x.item.name)}?</strong><span>${esc(x.reason)}</span>`))
      : ['<strong>Set up your fridge &amp; cupboards</strong><span>Tap to start</span>'];
    view.innerHTML = `
      <div class="hub">
        <button class="tile hub-tile" data-go="chores" style="--tile:#a8bf9a;--tile-ink:${inkFor('#a8bf9a')};--i:0">
          <span class="tile-icon">🧹</span>${c.overdue ? `<span class="tile-badge bad">${c.overdue}</span>` : c.rooms ? '<span class="tile-badge ok">✓</span>' : ''}
          ${liveFaces(choreFaces)}<span class="tile-name">Chores</span>
        </button>
        <button class="tile hub-tile" data-go="groceries" style="--tile:#f2b2c2;--tile-ink:${inkFor('#f2b2c2')};--i:1">
          <span class="tile-icon">🧺</span>${g.soon ? `<span class="tile-badge warn">${g.soon}</span>` : ''}
          ${liveFaces(grocFaces)}<span class="tile-name">Groceries</span>
        </button>
      </div>
      <div class="hub-mini">
        <button class="tile" data-go="groceries/list" style="--tile:#b3e2da;--tile-ink:#34382b;--i:2"><span class="tile-icon">🛒</span><span class="tile-name">Shopping list${g.list ? ` · ${g.list}` : ''}</span></button>
        <button class="tile" data-go="chores/due" style="--tile:#d8cea3;--tile-ink:#34382b;--i:3"><span class="tile-icon">⏰</span><span class="tile-name">Due list</span></button>
        <button class="tile" data-go="settings" style="--tile:#e3c6b4;--tile-ink:#34382b;--i:4"><span class="tile-icon">⚙️</span><span class="tile-name">Settings</span></button>
      </div>`;
  }

  /* ---------------- settings ---------------- */
  function viewSettings() {
    ctx.title('Settings', 'System management', false);
    const s = S.state.settings;
    view.innerHTML = `
      <form class="panel settings" id="settings-form">
        <h3>Household</h3>
        <label class="field"><span>Name</span><input name="householdName" maxlength="30" value="${esc(s.householdName)}"></label>
        <div class="field"><span>Theme</span>
          <div class="seg">
            <label><input type="radio" name="theme" value="cream" ${s.theme !== 'olive' ? 'checked' : ''}><span>🌿 Sage &amp; cream (light)</span></label>
            <label><input type="radio" name="theme" value="olive" ${s.theme === 'olive' ? 'checked' : ''}><span>🫒 Olive night (dark)</span></label>
          </div>
        </div>
        <h3>Chores</h3>
        <label class="check"><input type="checkbox" name="askLevel" ${s.askLevel ? 'checked' : ''}> Ask how thorough the clean was each time</label>
        <label class="field"><span>Default cleaning level</span>
          <select name="defaultLevel">${S.LEVELS.map((l) => `<option value="${l.id}" ${l.id === s.defaultLevel ? 'selected' : ''}>${l.emoji} ${l.label}</option>`).join('')}</select>
        </label>
      </form>
      <div class="panel settings">
        <h3>Your data</h3>
        <p class="muted">Everything is saved in this browser on this device. To copy it to another phone, export a backup here and import it there.</p>
        <div class="row">
          <button class="btn" data-action="export">⇩ Export backup</button>
          <button class="btn" data-action="import">⇧ Import backup</button>
        </div>
        <h3>Try it out</h3>
        <div class="row">
          <button class="btn" data-action="sample-chores">Load sample home (chores)</button>
          <button class="btn" data-action="sample-groceries">Load sample kitchen (groceries)</button>
          <button class="btn danger" data-action="reset">Erase everything</button>
        </div>
        <p class="muted small">${plural(S.state.rooms.length, 'room')} · ${plural(S.state.tasks.length, 'job')} · ${plural(G.data.places.length, 'storage space')} · ${plural(G.data.items.length, 'remembered item')}</p>
      </div>`;
    const form = $('#settings-form');
    form.addEventListener('change', () => {
      const fd = new FormData(form);
      S.updateSettings({
        householdName: String(fd.get('householdName') || '').trim().slice(0, 30) || 'Our Home',
        theme: fd.get('theme'), askLevel: !!fd.get('askLevel'), defaultLevel: fd.get('defaultLevel')
      });
      toast('Settings saved');
    });
  }

  /* ---------------- backup ---------------- */
  function exportData() {
    download(new Blob([S.exportJSON()], { type: 'application/json' }), `chore-tiles-backup-${D.toInput(new Date())}.json`);
    toast('Backup downloaded');
  }
  $('#import-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    file.text().then((text) => {
      confirmModal('Import backup?', 'This replaces everything currently in the app with the backup.', 'Import', () => {
        try { S.importJSON(text); toast('Backup imported'); go(''); } catch (err) { toast('Import failed: ' + err.message); }
      });
    });
  });

  const appActions = {
    'export': exportData,
    'import': () => $('#import-file').click(),
    'reset': () => confirmModal('Erase everything?', 'All rooms, jobs, groceries and history will be deleted from this device. Export a backup first if you might want it.', 'Erase', () => { S.reset(); go(''); }),
    'toggle-drawer': () => document.body.classList.toggle('drawer-open')
  };

  /* ---------------- events ---------------- */
  document.addEventListener('click', (e) => {
    if (e.target.closest('#modal-root')) return;
    const a = e.target.closest('[data-action]');
    if (a) {
      const name = a.dataset.action;
      const fn = appActions[name] || window.Chores.actions[name] || window.Groceries.actions[name];
      if (fn) fn(a, e);
      return;
    }
    const n = e.target.closest('[data-go]');
    if (n) { const target = '#/' + n.dataset.go; if (location.hash === target || (target === '#/' && !location.hash)) render(); else go(n.dataset.go); }
  });

  // Drag tiles to reorder (rooms or storage places)
  let drag = null;
  view.addEventListener('dragstart', (e) => {
    const tile = e.target.closest('.tile[data-id]');
    const grid = e.target.closest('[data-reorder]');
    if (!tile || !grid) return;
    drag = { id: tile.dataset.id, kind: grid.dataset.reorder };
    tile.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', drag.id);
  });
  view.addEventListener('dragover', (e) => {
    const tile = e.target.closest('.tile[data-id]');
    if (!drag || !tile) return;
    e.preventDefault();
    $$('.tile.drop', view).forEach((t) => t.classList.remove('drop'));
    if (tile.dataset.id !== drag.id) tile.classList.add('drop');
  });
  view.addEventListener('drop', (e) => {
    const tile = e.target.closest('.tile[data-id]');
    if (!drag || !tile) return;
    e.preventDefault();
    (drag.kind === 'place' ? window.Groceries : window.Chores).reorder(drag.id, tile.dataset.id);
  });
  view.addEventListener('dragend', () => { drag = null; $$('.tile.dragging,.tile.drop', view).forEach((t) => t.classList.remove('dragging', 'drop')); });

  $('#search').addEventListener('input', (e) => {
    filter = e.target.value.trim().toLowerCase();
    const r = route();
    if (SECTIONS[r.section]) SECTIONS[r.section].render(r, view, ctx);
  });

  // "Live tiles": rotate the info shown on each tile
  setInterval(() => {
    if (document.hidden) return;
    $$('.tile-live').forEach((live, i) => {
      const faces = $$('.face', live);
      if (faces.length < 2) return;
      setTimeout(() => {
        const cur = Math.max(0, faces.findIndex((f) => f.classList.contains('on')));
        faces[cur].classList.remove('on');
        faces[(cur + 1) % faces.length].classList.add('on');
      }, (i % 6) * 350);
    });
  }, 4500);

  // Keep "overdue" / "use by" fresh across midnight and when coming back to the tab
  let lastDay = D.toInput(new Date());
  const refreshIfNewDay = () => { const d = D.toInput(new Date()); if (d !== lastDay) { lastDay = d; render(); } };
  setInterval(refreshIfNewDay, 60000);
  document.addEventListener('visibilitychange', refreshIfNewDay);

  window.addEventListener('hashchange', render);
  S.subscribe(() => {
    // Don't wipe what someone is typing in the list box when the list re-renders
    const active = document.activeElement;
    const keep = active && active.name && active.closest && active.closest('#list-add') ? { name: active.name } : null;
    render();
    if (keep) { const el = $(`#list-add [name=${keep.name}]`); if (el) { el.focus(); } }
  });
  render();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
