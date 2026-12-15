/* App shell: top menu, sidebar, hub, settings, routing, global events. */
(function () {
  'use strict';
  const D = window.ChoreDates;
  const S = window.ChoreStore;
  const G = window.Grocery;
  const UI = window.UI;
  const { $, $$, esc, inkFor, plural, route, go, openModal, confirmModal, toast, liveFaces, download } = UI;
  const SECTIONS = { chores: window.Chores, groceries: window.Groceries, notes: window.Notes };
  const view = $('#view');
  let filter = '';
  let lastPath = '';

  const ctx = {
    get filter() { return filter; },
    matches: (text) => !filter || String(text || '').toLowerCase().includes(filter),
    title(t, sub, search) {
      $('#page-title').textContent = t || '';
      $('#page-sub').textContent = sub || '';
      $('.page-head').hidden = !t;
      $('.search').hidden = !search;
    }
  };

  function render() {
    const r = route();
    const path = location.hash;
    if (path !== lastPath) { filter = ''; $('#search').value = ''; lastPath = path; }
    UI.applyLook();
    document.body.dataset.section = r.section;
    const h = new Date().getHours();
    $('#greet-title').textContent = (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + ' ♡';
    $('#greet-sub').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    $('#sync-pill').outerHTML = window.Sync.pill();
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
    $('#sw-home-ic').textContent = UI.icon('home') || '⌂';
    $('#sw-chores-ic').textContent = UI.icon('chores');
    $('#sw-groceries-ic').textContent = UI.icon('groceries');
    $('#sw-notes-ic').textContent = UI.icon('notes');
    $('#side-set-ic').textContent = UI.icon('settings');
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
      html += `<nav class="nav"><button data-go="" class="${r.section === 'hub' ? 'active' : ''}"><i>${esc(UI.icon('home'))}</i> Home</button>
        <button data-go="chores"><i>${esc(UI.icon('chores'))}</i> Chores</button><button data-go="groceries"><i>${esc(UI.icon('groceries'))}</i> Groceries</button><button data-go="notes"><i>${esc(UI.icon('notes'))}</i> Notepad</button></nav>`;
    }
    $('#side-dynamic').innerHTML = html;
    $('#hh-name').textContent = S.state.settings.householdName || 'Our Home';
    $('#nav-settings').classList.toggle('active', r.section === 'settings');
  }

  /* ---------------- hub: the two big tiles ---------------- */
  function viewHub() {
    ctx.title('', '', false);
    const c = window.Chores.summary(), g = window.Groceries.summary();
    const choreFaces = c.rooms ? [
      `<strong>${c.overdue ? plural(c.overdue, 'job') + ' overdue' : 'Nothing overdue ✓'}</strong><span>${c.today} due today · ${c.week} this week</span>`
    ].concat(c.next.map((x) => `<strong>${esc(x.t.name)}</strong><span>${esc((S.getRoom(x.t.roomId) || {}).name)} · ${esc(x.st.label)}</span>`))
      : ['<strong>Set up your rooms</strong><span>Tap to start</span>'];
    const sug = G.suggestions();
    const soon = G.useSoon().map((b) => ({ b, it: G.getItem(b.itemId) })).filter((x) => x.it);
    const kit = window.Meals.nextKit();
    const tonight = window.Meals.tonight();
    const grocFaces = g.places ? [
      `<strong>${plural(g.list, 'item')} on the list</strong><span>${g.suggest ? `${g.suggest} suggested to restock` : 'Nothing running low'}</span>`
    ].concat(kit ? [`<strong>📦 ${esc(kit.provider)} arriving</strong><span>${esc(D.fromInput(kit.delivery).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' }))}</span>`] : [])
      .concat(soon.slice(0, 2).map((x) => `<strong>${esc(x.it.emoji)} ${esc(x.it.name)}</strong><span>${esc(G.expiryInfo(x.b.expiry).label)}</span>`))
      .concat(sug.slice(0, 2).map((x) => `<strong>${esc(x.item.emoji)} ${esc(x.item.name)}?</strong><span>${esc(x.reason)}</span>`))
      : ['<strong>Set up your fridge &amp; cupboards</strong><span>Tap to start</span>'];
    const nsum = window.Notes.summary();
    const noteFaces = nsum.topics ? [`<strong>${plural(nsum.open, 'open note')}</strong><span>${plural(nsum.topics, 'topic')}</span>`]
      .concat(nsum.latest.map((x) => { const t = window.Notes.getTopic(x.topicId) || {}; return `<strong>${esc(x.text.split('\n')[0])}</strong><span>${esc(t.name || '')}${x.by ? ' · ' + esc(x.by) : ''}</span>`; }))
      : ['<strong>Shared lists &amp; notes</strong><span>Tap to start one</span>'];
    view.innerHTML = `
      ${alertsHTML()}
      <div class="hub">
        <button class="tile hub-tile" data-go="chores" style="--tile:var(--c-chores);--tile-ink:var(--c-chores-ink);--i:0">
          <span class="tile-icon">${esc(UI.icon('chores'))}</span>${c.overdue ? `<span class="tile-badge bad">${c.overdue}</span>` : c.rooms ? '<span class="tile-badge ok">✓</span>' : ''}
          ${liveFaces(choreFaces)}<span class="tile-name">Chores</span>
        </button>
        <button class="tile hub-tile" data-go="groceries" style="--tile:var(--c-groceries);--tile-ink:var(--c-groceries-ink);--i:1">
          <span class="tile-icon">${esc(UI.icon('groceries'))}</span>${g.soon ? `<span class="tile-badge warn">${g.soon}</span>` : ''}
          ${liveFaces(grocFaces)}<span class="tile-name">Groceries</span>
        </button>
        <button class="tile hub-tile hub-notes" data-go="notes" style="--tile:var(--c-notes);--tile-ink:var(--c-notes-ink);--i:2">
          <span class="tile-icon">${esc(UI.icon('notes'))}</span>${nsum.fresh ? `<span class="tile-badge warn" title="Added today">${nsum.fresh}</span>` : ''}
          ${liveFaces(noteFaces)}<span class="tile-name">Notepad</span>
        </button>
      </div>
      <div class="hub-mini">
        <button class="tile" data-go="groceries/list" style="--tile:var(--c-list);--tile-ink:var(--c-list-ink);--i:2"><span class="tile-icon">${esc(UI.icon('list'))}</span><span class="tile-name">Shopping list${g.list ? ` · ${g.list}` : ''}</span></button>
        <button class="tile" data-go="chores/due" style="--tile:var(--c-due);--tile-ink:var(--c-due-ink);--i:3"><span class="tile-icon">${esc(UI.icon('due'))}</span><span class="tile-name">Due list</span></button>
        <button class="tile tile-tonight" data-go="groceries/meals" style="--tile:var(--c-setTile);--tile-ink:var(--c-setTile-ink);--i:4"><span class="tile-icon">${esc(UI.icon('meals'))}</span><span class="tile-name">${tonight ? `Tonight: ${esc(tonight.name)}` : 'Plan tonight\'s dinner'}</span></button>
      </div>`;
  }

  /* Heads-up strip: the same on both phones when sharing. */
  function alertsHTML() {
    const out = [];
    S.state.tasks.map((t) => ({ t, st: D.status(S.nextDue(t)) })).filter((x) => x.st.state === 'overdue' || x.st.state === 'today')
      .sort((a, b) => a.st.days - b.st.days).slice(0, 3).forEach((x) => {
        const room = S.getRoom(x.t.roomId) || {};
        out.push(`<button class="alert ${x.st.state === 'overdue' ? 'bad' : 'warn'}" data-go="chores/room/${encodeURIComponent(room.id || '')}">${esc(room.icon || '🧹')} <b>${esc(x.t.name)}</b> · ${esc(room.name || '')} · ${esc(x.st.label.toLowerCase())}</button>`);
      });
    G.data.items.forEach((it) => {
      const total = G.total(it.id);
      if (total > 0 && total <= it.lowAt && !it.noSuggest) out.push(`<button class="alert warn" data-go="groceries/list">${esc(it.emoji)} Low on <b>${esc(it.name.toLowerCase())}</b> · ${esc(G.fmtAmount(it.unit, total))} left</button>`);
    });
    G.useSoon().map((b) => ({ b, it: G.getItem(b.itemId), e: G.expiryInfo(b.expiry) })).filter((x) => x.it && x.e.days <= 0).slice(0, 3)
      .forEach((x) => out.push(`<button class="alert ${x.e.state === 'past' ? 'bad' : 'warn'}" data-go="groceries/place/${encodeURIComponent(x.b.placeId)}">${esc(x.it.emoji)} <b>${esc(x.it.name)}</b> · ${esc(x.e.label.toLowerCase())}</button>`));
    if (!out.length) return '';
    return `<section class="alerts" aria-label="Heads up"><h3>Heads up</h3><div class="alert-row">${out.slice(0, 8).join('')}</div></section>`;
  }

  /* ---------------- settings ---------------- */
  function viewSettings() {
    ctx.title('Settings', 'System management', false);
    const s = S.state.settings;
    view.innerHTML = `
      <form class="panel settings" id="settings-form">
        <h3>Household</h3>
        <label class="field"><span>Name</span><input name="householdName" maxlength="30" value="${esc(s.householdName)}"></label>
        <h3>Chores</h3>
        <label class="check"><input type="checkbox" name="askLevel" ${s.askLevel ? 'checked' : ''}> Ask how thorough the clean was each time</label>
        <label class="field"><span>Default cleaning level</span>
          <select name="defaultLevel">${S.LEVELS.map((l) => `<option value="${l.id}" ${l.id === s.defaultLevel ? 'selected' : ''}>${l.emoji} ${l.label}</option>`).join('')}</select>
        </label>
      </form>
      ${window.Sync.panel()}
      ${appearancePanel()}
      ${UI.typePanel()}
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
        askLevel: !!fd.get('askLevel'), defaultLevel: fd.get('defaultLevel')
      });
      toast('Settings saved');
    });
  }

  /* ---------------- appearance ---------------- */
  function appearancePanel() {
    const L = UI.look();
    return `
      <div class="panel settings" id="appearance">
        <h3>Colours</h3>
        <p class="muted">Tap any colour to change it, using the palette or the colour chart. Text colours adjust themselves so everything stays readable.</p>
        <div class="field"><span>Quick themes</span>
          <div class="presets-row">${Object.entries(UI.PRESETS).map(([name, p]) => `
            <button type="button" class="preset" data-action="apply-preset" data-name="${esc(name)}" style="background:${p.bg};color:${UI.lum(p.bg) < 0.45 ? '#eef0e4' : '#33372b'}">
              <span class="preset-sw">${['side', 'chores', 'groceries', 'list', 'accent'].map((k) => `<i style="background:${p[k]}"></i>`).join('')}</span>${esc(name)}</button>`).join('')}
          </div>
        </div>
        <div class="slots">${UI.LOOK_SLOTS.map(([k, label]) => `
          <button type="button" class="slot" data-action="pick-look" data-slot="${k}">
            <i style="background:${L[k]}"></i><span>${label}<small>${L[k]}</small></span></button>`).join('')}
        </div>
        <h3>Menu emojis</h3>
        <p class="muted">Pick the emoji shown for each menu, button and tile.</p>
        <div class="slots">${UI.ICON_SLOTS.map(([k, label]) => `
          <button type="button" class="slot" data-action="pick-icon" data-key="${k}">
            <em>${esc(UI.icon(k)) || '∅'}</em><span>${label}</span></button>`).join('')}
        </div>
        <div class="row mt"><button class="btn" data-action="reset-look">Reset colours &amp; emojis</button></div>
      </div>`;
  }
  function setLook(patch) { S.state.settings.look = Object.assign({}, UI.look(), patch); delete S.state.settings.theme; S.save(); }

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
    'reset': () => confirmModal('Erase everything?', window.Sync.isConnected() ? '⚠️ You are sharing this home: this erases everything on BOTH phones. Export a backup first if you might want it.' : 'All rooms, jobs, groceries and history will be deleted from this device. Export a backup first if you might want it.', 'Erase', () => { S.reset(); go(''); }),
    'toggle-drawer': () => document.body.classList.toggle('drawer-open'),
    'pick-look': (el) => {
      const k = el.dataset.slot;
      const label = (UI.LOOK_SLOTS.find((x) => x[0] === k) || [])[1];
      UI.pickColor(UI.look()[k], (c) => { setLook({ [k]: c }); toast(label + ' colour saved'); }, {
        title: label + ' colour',
        onPreview: (c) => { const L = UI.look(); S.state.settings.look = Object.assign({}, L, { [k]: c }); UI.applyLook(); S.state.settings.look = L; }
      });
    },
    'pick-icon': (el) => {
      const k = el.dataset.key;
      const label = (UI.ICON_SLOTS.find((x) => x[0] === k) || [])[1];
      UI.pickEmoji(UI.icon(k), (e) => { S.state.settings.icons = Object.assign({}, S.state.settings.icons, { [k]: e }); S.save(); toast(label + ' emoji saved'); }, { title: label + ' emoji' });
    },
    'apply-preset': (el) => { setLook(Object.assign({}, UI.PRESETS[el.dataset.name])); toast(el.dataset.name + ' applied'); },
    'reset-look': () => confirmModal('Reset colours & emojis?', 'Everything goes back to the original sage & cream look and default emojis. Your data is not touched.', 'Reset', () => {
      S.state.settings.look = {}; S.state.settings.icons = {}; delete S.state.settings.theme; S.save(); toast('Look reset');
    })
  };

  /* ---------------- events ---------------- */
  document.addEventListener('click', (e) => {
    if (e.target.closest('#modal-root, #picker-root')) return;
    const a = e.target.closest('[data-action]');
    if (a) {
      const name = a.dataset.action;
      const fn = appActions[name] || window.Chores.actions[name] || window.Groceries.actions[name] || window.Spending.actions[name] || window.Meals.actions[name] || window.Notes.actions[name] || window.Sync.actions[name];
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
    ({ place: window.Groceries, topic: window.Notes }[drag.kind] || window.Chores).reorder(drag.id, tile.dataset.id);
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
