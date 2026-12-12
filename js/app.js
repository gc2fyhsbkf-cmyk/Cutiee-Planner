/* UI: routing, views, modals. */
(function () {
  'use strict';
  const D = window.ChoreDates;
  const S = window.ChoreStore;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
  const view = $('#view');

  const PALETTE = [
    ['Hot pink', '#e3007d'], ['Raspberry', '#c2185b'], ['Bubblegum', '#ff5fa2'], ['Rose', '#f48fb1'],
    ['Blush', '#f8bbd0'], ['Berry', '#880e4f'], ['Orchid', '#ab47bc'], ['Lavender', '#9575cd'],
    ['Coral', '#ff7066'], ['Peach', '#ffab91'], ['Mint', '#26a69a'], ['Sky', '#29b6f6']
  ];
  const ICONS = ['', '🛏️', '🛁', '🚽', '🍳', '🛋️', '🚪', '🧺', '🪴', '🧸', '💻', '🐾', '🚗', '🏡', '✨', '💖'];
  const SIZE_LABEL = { small: 'Small', medium: 'Square', wide: 'Wide', tall: 'Tall', large: 'Large' };

  let filter = '';

  /* ---------------- helpers ---------------- */
  function inkFor(hex) {
    const n = parseInt(String(hex).slice(1), 16);
    const L = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    return L > 0.7 ? '#4a0f2e' : '#ffffff';
  }
  const levelOf = (id) => S.LEVELS.find((l) => l.id === id) || S.LEVELS[1];
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  function info(t) {
    const due = S.nextDue(t);
    return { t, due, st: D.status(due), last: S.lastCompletion(t) };
  }
  const byDue = (a, b) => a.due - b.due;
  const matches = (text) => !filter || String(text).toLowerCase().includes(filter);
  function atFromInput(s) {
    if (!s || s === D.toInput(new Date())) return new Date();
    return D.fromInput(s) || new Date();
  }

  /* ---------------- routing ---------------- */
  function route() {
    const [v, id] = location.hash.replace(/^#\/?/, '').split('/');
    if (v === 'room' && id) return { view: 'room', id: decodeURIComponent(id) };
    if (['due', 'history', 'settings'].includes(v)) return { view: v };
    return { view: 'home' };
  }
  const go = (path) => { location.hash = '#/' + path; };

  function render() {
    const r = route();
    document.body.dataset.theme = S.state.settings.theme === 'berry' ? 'berry' : 'blush';
    document.body.classList.remove('drawer-open');
    renderSidebar(r);
    if (r.view === 'room') viewRoom(r.id);
    else if (r.view === 'due') viewDue();
    else if (r.view === 'history') viewHistory();
    else if (r.view === 'settings') viewSettings();
    else viewHome();
  }

  function setTitle(title, sub, showSearch) {
    $('#page-title').textContent = title;
    $('#page-sub').textContent = sub || '';
    $('.search').hidden = !showSearch;
  }

  function renderSidebar(r) {
    const all = S.state.tasks.map(info);
    $('#c-overdue').textContent = all.filter((x) => x.st.state === 'overdue').length;
    $('#c-today').textContent = all.filter((x) => x.st.state === 'today').length;
    $('#c-week').textContent = all.filter((x) => x.st.days > 0 && x.st.days <= 7).length;
    $('#hh-name').textContent = S.state.settings.householdName || 'Our Home';
    const active = r.view === 'room' ? 'home' : r.view;
    $$('.nav [data-nav]').forEach((b) => b.classList.toggle('active', b.dataset.nav === active));
  }

  function greeting() {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  }

  /* ---------------- views ---------------- */
  function viewHome() {
    const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    setTitle(greeting() + ' ♡', today, S.state.rooms.length > 0);
    const rooms = S.state.rooms;
    if (!rooms.length) {
      view.innerHTML = `
        <div class="empty">
          <div class="empty-tiles" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
          <h2>Welcome home</h2>
          <p>Start by adding a room. Each room becomes a tile here, and you can give every tile its own colour.</p>
          <div class="row">
            <button class="btn primary" data-action="add-room">＋ Add your first room</button>
            <button class="btn" data-action="sample">Try a sample home</button>
          </div>
        </div>`;
      return;
    }
    const list = rooms.filter((r) => matches(r.name) || S.tasksForRoom(r.id).some((t) => matches(t.name)));
    view.innerHTML = `
      <div class="tiles">
        ${list.map(tileHTML).join('')}
        ${filter ? '' : `<button class="tile tile-add size-medium" data-action="add-room" style="--i:${list.length}">
          <span class="plus">＋</span><span class="tile-name">Add room</span></button>`}
      </div>
      ${filter && !list.length ? '<p class="muted pad">No rooms or jobs match that search.</p>' : ''}`;
  }

  function tileHTML(room, i) {
    const infos = S.tasksForRoom(room.id).map(info).sort(byDue);
    const overdue = infos.filter((x) => x.st.state === 'overdue').length;
    const today = infos.filter((x) => x.st.state === 'today').length;
    const last = S.lastRoomClean(room.id);
    const faces = infos.slice(0, 4).map((x) =>
      `<strong>${esc(x.t.name)}</strong><span class="st-${x.st.state}">${esc(x.st.label)}</span>`);
    if (!faces.length) faces.push('<strong>No jobs yet</strong><span>Tap to add some</span>');
    if (last) faces.push(`<strong>Last clean</strong><span>${esc(D.ago(new Date(last.at)))} · ${esc(levelOf(last.level).short)}</span>`);
    let badge = '';
    if (overdue) badge = `<span class="tile-badge bad" title="${plural(overdue, 'job')} overdue">${overdue}</span>`;
    else if (today) badge = `<span class="tile-badge warn" title="${plural(today, 'job')} due today">${today}</span>`;
    else if (infos.length) badge = '<span class="tile-badge ok" title="All up to date">✓</span>';
    const label = `${room.name}: ${overdue} overdue, ${today} due today`;
    return `
      <button class="tile size-${room.size}" data-room="${esc(room.id)}" draggable="true"
        style="--tile:${room.color};--tile-ink:${inkFor(room.color)};--i:${i}" aria-label="${esc(label)}">
        <span class="tile-icon">${esc(room.icon)}</span>${badge}
        <span class="tile-live">${faces.map((f, k) => `<span class="face${k ? '' : ' on'}">${f}</span>`).join('')}</span>
        <span class="tile-name">${esc(room.name)}</span>
      </button>`;
  }

  function viewRoom(id) {
    const room = S.getRoom(id);
    if (!room) { go(''); return; }
    setTitle(S.state.settings.householdName || 'Our Home', 'Room', false);
    const infos = S.tasksForRoom(id).map(info).sort(byDue);
    const overdue = infos.filter((x) => x.st.state === 'overdue').length;
    const last = S.lastRoomClean(id);
    view.innerHTML = `
      <section class="room-hero" style="--tile:${room.color};--tile-ink:${inkFor(room.color)}">
        <button class="back" data-nav="home" aria-label="Back to home">←</button>
        <div class="hero-icon">${esc(room.icon)}</div>
        <div class="hero-text">
          <h2>${esc(room.name)}</h2>
          <p>${plural(infos.length, 'job')}${overdue ? ` · <b>${overdue} overdue</b>` : ''}</p>
          <p>${last ? `Last clean ${esc(D.ago(new Date(last.at)))} (${esc(D.fmtDate(last.at))}) · ${esc(levelOf(last.level).emoji)} ${esc(levelOf(last.level).label)}` : 'No cleans logged yet'}</p>
        </div>
        <div class="hero-actions">
          <button class="btn on-tile" data-action="add-job" data-room-id="${esc(id)}">＋ Add job</button>
          <button class="btn on-tile" data-action="log-clean" data-room-id="${esc(id)}">🧹 Log a clean</button>
          <button class="btn on-tile ghost" data-action="edit-room" data-room-id="${esc(id)}">✎ Room settings</button>
        </div>
      </section>
      <section class="jobs">
        ${infos.length ? infos.map((x) => jobHTML(x, false)).join('') : `
          <div class="empty small">
            <p>No jobs in ${esc(room.name)} yet. Add things like <em>change sheets</em>, <em>hoover</em> or <em>dust</em>.</p>
            <button class="btn primary" data-action="add-job" data-room-id="${esc(id)}">＋ Add the first job</button>
          </div>`}
      </section>`;
  }

  function jobHTML(x, showRoom) {
    const t = x.t;
    const room = S.getRoom(t.roomId);
    const linked = S.linkedTasks(t).map((o) => (S.getRoom(o.roomId) || {}).name).filter(Boolean);
    const lastTxt = x.last
      ? `Last done ${D.ago(new Date(x.last.at))} · ${levelOf(x.last.level).short}`
      : 'Not done yet';
    return `
      <article class="job st-${x.st.state}" style="--tile:${room.color};--tile-ink:${inkFor(room.color)}">
        <div class="job-main">
          ${showRoom ? `<a class="job-room" href="#/room/${encodeURIComponent(room.id)}">${esc(room.icon)} ${esc(room.name)}</a>` : ''}
          <h3>${esc(t.name)}</h3>
          ${t.description ? `<p class="job-desc">${esc(t.description)}</p>` : ''}
          <ul class="job-meta">
            <li title="Frequency">↻ ${esc(D.freqLabel(t.frequency))}</li>
            <li title="Last done">✓ ${esc(lastTxt)}</li>
            <li title="Next due">📅 ${esc(D.fmtDate(x.due))}</li>
            ${linked.length ? `<li title="Linked rooms">🔗 Also in ${esc(linked.join(', '))}</li>` : ''}
          </ul>
        </div>
        <div class="job-side">
          <span class="chip">${esc(x.st.label)}</span>
          <button class="btn-done" data-action="done" data-task="${esc(t.id)}">✓ Done</button>
          <div class="job-tools">
            <button data-action="task-history" data-task="${esc(t.id)}">History</button>
            <button data-action="edit-task" data-task="${esc(t.id)}">Edit</button>
          </div>
        </div>
      </article>`;
  }

  function viewDue() {
    setTitle('Due list', 'Everything, soonest first', true);
    const all = S.state.tasks.map(info)
      .filter((x) => matches(x.t.name) || matches((S.getRoom(x.t.roomId) || {}).name))
      .sort(byDue);
    if (!S.state.tasks.length) {
      view.innerHTML = '<div class="empty small"><p>No jobs yet. Open a room and add some.</p></div>';
      return;
    }
    const groups = [
      ['Overdue', all.filter((x) => x.st.state === 'overdue')],
      ['Due today', all.filter((x) => x.st.state === 'today')],
      ['Next 7 days', all.filter((x) => x.st.days > 0 && x.st.days <= 7)],
      ['Later', all.filter((x) => x.st.days > 7)]
    ].filter((g) => g[1].length);
    view.innerHTML = groups.map(([name, items]) => `
      <h3 class="group-title">${name} <span>${items.length}</span></h3>
      <section class="jobs">${items.map((x) => jobHTML(x, true)).join('')}</section>`).join('')
      || '<p class="muted pad">Nothing matches that search.</p>';
  }

  function viewHistory() {
    setTitle('History', 'Everything that has been done', false);
    const entries = S.allEntries().slice(0, 300);
    if (!entries.length) {
      view.innerHTML = '<div class="empty small"><p>Nothing logged yet. Hit <b>✓ Done</b> on a job and it will show up here.</p></div>';
      return;
    }
    let html = '';
    let day = '';
    entries.forEach((e) => {
      const d = new Date(e.at).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      if (d !== day) { html += `${day ? '</ul>' : ''}<h3 class="group-title">${esc(d)}</h3><ul class="history">`; day = d; }
      const room = S.getRoom(e.roomId) || { name: '?', color: '#999', icon: '' };
      const lv = levelOf(e.level);
      html += `
        <li style="--tile:${room.color}">
          <span class="h-room">${esc(room.icon)} ${esc(room.name)}</span>
          <span class="h-title">${e.kind === 'room' ? '<b>Room clean</b>' : esc(e.title)}${e.note ? ` <small>“${esc(e.note)}”</small>` : ''}</span>
          <span class="pill lv-${lv.id}">${lv.emoji} ${esc(lv.short)}</span>
          <button class="icon-btn" title="Delete this entry" data-action="del-entry" data-kind="${e.kind}" data-owner="${esc(e.owner)}" data-entry="${esc(e.id)}">✕</button>
        </li>`;
    });
    view.innerHTML = html + '</ul>';
  }

  function viewSettings() {
    setTitle('Settings', 'System management', false);
    const s = S.state.settings;
    view.innerHTML = `
      <form class="panel settings" id="settings-form">
        <h3>Household</h3>
        <label class="field"><span>Name</span><input name="householdName" maxlength="30" value="${esc(s.householdName)}"></label>
        <div class="field"><span>Theme</span>
          <div class="seg">
            <label><input type="radio" name="theme" value="blush" ${s.theme !== 'berry' ? 'checked' : ''}><span>🌸 Blush (light)</span></label>
            <label><input type="radio" name="theme" value="berry" ${s.theme === 'berry' ? 'checked' : ''}><span>🍇 Berry (dark)</span></label>
          </div>
        </div>
        <h3>Marking jobs done</h3>
        <label class="check"><input type="checkbox" name="askLevel" ${s.askLevel ? 'checked' : ''}> Ask how thorough the clean was each time</label>
        <label class="field"><span>Default cleaning level</span>
          <select name="defaultLevel">${S.LEVELS.map((l) => `<option value="${l.id}" ${l.id === s.defaultLevel ? 'selected' : ''}>${l.emoji} ${l.label}</option>`).join('')}</select>
        </label>
      </form>
      <div class="panel settings">
        <h3>Your data</h3>
        <p class="muted">Everything is saved in this browser on this device. Export a backup to move it to another phone or laptop, then import it there.</p>
        <div class="row">
          <button class="btn" data-action="export">⇩ Export backup</button>
          <button class="btn" data-action="import">⇧ Import backup</button>
          <button class="btn" data-action="sample">Load sample home</button>
          <button class="btn danger" data-action="reset">Erase everything</button>
        </div>
        <p class="muted small">${plural(S.state.rooms.length, 'room')} · ${plural(S.state.tasks.length, 'job')} · ${plural(S.allEntries().length, 'history entry').replace('entrys', 'entries')}</p>
      </div>`;
    const form = $('#settings-form');
    form.addEventListener('change', () => {
      const fd = new FormData(form);
      S.updateSettings({
        householdName: String(fd.get('householdName') || '').trim().slice(0, 30) || 'Our Home',
        theme: fd.get('theme'),
        askLevel: !!fd.get('askLevel'),
        defaultLevel: fd.get('defaultLevel')
      });
      toast('Settings saved');
    });
  }

  /* ---------------- modal + toast ---------------- */
  function openModal(o) {
    const root = $('#modal-root');
    root.innerHTML = `
      <div class="modal-backdrop">
        <form class="modal" novalidate role="dialog" aria-modal="true" aria-label="${esc(o.title)}">
          <div class="modal-inner">
            <h2>${esc(o.title)}</h2>
            <div class="modal-body">${o.body}</div>
            <p class="modal-error" hidden></p>
            <div class="modal-actions">
              ${o.extra || ''}<span class="spacer"></span>
              ${o.noCancel ? '' : '<button type="button" class="btn" data-close>Cancel</button>'}
              <button type="submit" class="btn primary ${o.danger ? 'danger' : ''}">${esc(o.submit || 'Save')}</button>
            </div>
          </div>
        </form>
      </div>`;
    const form = $('.modal', root);
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    function close() { root.innerHTML = ''; document.removeEventListener('keydown', onKey); }
    document.addEventListener('keydown', onKey);
    $('.modal-backdrop', root).addEventListener('mousedown', (e) => { if (e.target.classList.contains('modal-backdrop')) close(); });
    $$('[data-close]', root).forEach((b) => b.addEventListener('click', close));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const err = o.onSubmit ? o.onSubmit(form, close) : null;
      if (typeof err === 'string') { const p = $('.modal-error', form); p.textContent = err; p.hidden = false; }
      else if (err !== false) close();
    });
    if (o.onMount) o.onMount(form, close);
    const first = form.querySelector('input:not([type=hidden]):not([type=radio]):not([type=checkbox]), textarea');
    if (first && !o.noFocus) first.focus();
    return close;
  }

  function confirmModal(title, msg, label, fn) {
    openModal({ title, body: `<p>${msg}</p>`, submit: label, danger: true, onSubmit: () => { fn(); } });
  }

  function toast(msg, undo) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Undo</button>' : ''}`;
    $('#toast-root').appendChild(el);
    const timer = setTimeout(() => el.remove(), undo ? 7000 : 3000);
    if (undo) el.querySelector('button').onclick = () => { undo(); clearTimeout(timer); el.remove(); toast('Undone'); };
  }

  /* ---------------- form pieces ---------------- */
  function freqInputs(key, f) {
    return `
      <div class="freq">
        <span>Every</span>
        <input type="number" name="fv_${key}" min="1" max="999" value="${f.value}" inputmode="numeric" aria-label="Number">
        <select name="fu_${key}" aria-label="Unit">
          ${S.UNITS.map((u) => `<option value="${u}" ${u === f.unit ? 'selected' : ''}>${u.slice(0, -1)}(s)</option>`).join('')}
        </select>
      </div>`;
  }
  const readFreq = (fd, key) => ({ value: fd.get('fv_' + key), unit: fd.get('fu_' + key) });

  function levelPicker(sel) {
    return `
      <div class="field"><span>How thorough was it?</span>
        <div class="levels">
          ${S.LEVELS.map((l) => `
            <label class="level lv-${l.id}"><input type="radio" name="level" value="${l.id}" ${l.id === sel ? 'checked' : ''}>
              <span><em>${l.emoji}</em><b>${l.label}</b><small>${l.hint}</small></span></label>`).join('')}
        </div>
      </div>`;
  }

  function whenFields() {
    const today = D.toInput(new Date());
    return `
      <div class="grid2">
        <label class="field"><span>When</span><input type="date" name="date" value="${today}" max="${today}"></label>
        <label class="field"><span>Note <i>(optional)</i></span><input name="note" maxlength="200" placeholder="e.g. used the new spray"></label>
      </div>`;
  }

  /* ---------------- room modal ---------------- */
  function roomModal(room) {
    const r = room || { name: '', color: PALETTE[0][1], icon: '', size: 'medium' };
    openModal({
      title: room ? 'Room settings' : 'Add a room',
      submit: room ? 'Save room' : 'Add room',
      body: `
        <div class="room-form">
          <div>
            <label class="field"><span>Room name</span><input name="name" maxlength="40" value="${esc(r.name)}" placeholder="e.g. Bedroom" required></label>
            <div class="field"><span>Tile colour</span>
              <div class="swatches">
                ${PALETTE.map(([n, c]) => `<button type="button" class="swatch ${c === r.color ? 'on' : ''}" data-color="${c}" style="--c:${c}" title="${n}" aria-label="${n}"></button>`).join('')}
                <label class="swatch custom" title="Pick any colour"><input type="color" value="${r.color}" aria-label="Custom colour"><span>🎨</span></label>
              </div>
              <input type="hidden" name="color" value="${r.color}">
            </div>
            <div class="field"><span>Icon</span>
              <div class="icons">${ICONS.map((ic) => `<button type="button" class="icon-pick ${ic === r.icon ? 'on' : ''}" data-icon="${ic}">${ic || '∅'}</button>`).join('')}</div>
              <input type="hidden" name="icon" value="${esc(r.icon)}">
            </div>
            <div class="field"><span>Tile size</span>
              <div class="seg">${S.SIZES.map((s) => `<label><input type="radio" name="size" value="${s}" ${s === r.size ? 'checked' : ''}><span>${SIZE_LABEL[s]}</span></label>`).join('')}</div>
            </div>
          </div>
          <div class="preview-wrap"><span class="muted small">Preview</span><div class="tile preview"><span class="tile-icon"></span><span class="tile-name"></span></div></div>
        </div>`,
      extra: room ? '<button type="button" class="btn danger ghost" data-del>Delete room</button>' : '',
      onMount(form, close) {
        const preview = $('.preview', form);
        const sync = () => {
          const c = form.elements.namedItem('color').value;
          preview.style.setProperty('--tile', c);
          preview.style.setProperty('--tile-ink', inkFor(c));
          preview.className = 'tile preview size-' + (form.querySelector('[name=size]:checked') || {}).value;
          $('.tile-name', preview).textContent = form.elements.namedItem('name').value || 'Room name';
          $('.tile-icon', preview).textContent = form.elements.namedItem('icon').value;
        };
        form.addEventListener('click', (e) => {
          const sw = e.target.closest('[data-color]');
          if (sw) { form.elements.namedItem('color').value = sw.dataset.color; $$('.swatch', form).forEach((x) => x.classList.toggle('on', x === sw)); sync(); }
          const ic = e.target.closest('[data-icon]');
          if (ic) { form.elements.namedItem('icon').value = ic.dataset.icon; $$('.icon-pick', form).forEach((x) => x.classList.toggle('on', x === ic)); sync(); }
        });
        $('input[type=color]', form).addEventListener('input', (e) => {
          form.elements.namedItem('color').value = e.target.value;
          $$('.swatch', form).forEach((x) => x.classList.toggle('on', x.classList.contains('custom')));
          sync();
        });
        form.addEventListener('input', sync);
        form.addEventListener('change', sync);
        sync();
        const del = $('[data-del]', form);
        if (del) del.onclick = () => {
          close();
          const n = S.tasksForRoom(room.id).length;
          confirmModal('Delete ' + room.name + '?', `This removes the room and its ${plural(n, 'job')}, including their history. This can't be undone.`, 'Delete room', () => {
            S.deleteRoom(room.id); go(''); toast(room.name + ' deleted');
          });
        };
      },
      onSubmit(form) {
        const data = { name: form.elements.namedItem('name').value.trim(), color: form.elements.namedItem('color').value, icon: form.elements.namedItem('icon').value, size: (form.querySelector('[name=size]:checked') || {}).value };
        if (!data.name) return 'Give the room a name.';
        if (room) { S.updateRoom(room.id, data); toast('Room saved'); }
        else { const nr = S.addRoom(data); toast(nr.name + ' added — now add some jobs'); go('room/' + encodeURIComponent(nr.id)); }
      }
    });
  }

  /* ---------------- add job modal ---------------- */
  function jobModal(roomId) {
    const rooms = S.state.rooms;
    if (!rooms.length) { toast('Add a room first'); roomModal(); return; }
    const pre = roomId || (route().view === 'room' ? route().id : rooms.length === 1 ? rooms[0].id : null);
    const today = D.toInput(new Date());
    openModal({
      title: 'Add a job',
      submit: 'Add job',
      body: `
        <label class="field"><span>Job</span><input name="name" maxlength="60" placeholder="e.g. Change sheets" required></label>
        <label class="field"><span>Description <i>(optional)</i></span><textarea name="description" rows="2" maxlength="300" placeholder="Any details — what counts as done?"></textarea></label>
        <div class="field"><span>Which rooms? <i>(pick more than one if it isn't room-specific)</i></span>
          <div class="room-picks">
            ${rooms.map((r) => `<label class="room-pick" style="--c:${r.color};--ci:${inkFor(r.color)}">
              <input type="checkbox" name="rooms" value="${esc(r.id)}" ${r.id === pre ? 'checked' : ''}><span>${esc(r.icon)} ${esc(r.name)}</span></label>`).join('')}
          </div>
        </div>
        <div class="field" id="mode-field" hidden><span>Frequency across rooms</span>
          <div class="seg">
            <label><input type="radio" name="mode" value="same" checked><span>All the same</span></label>
            <label><input type="radio" name="mode" value="per"><span>Set per room</span></label>
          </div>
        </div>
        <div class="field" id="freq-same"><span>How often?</span>
          ${freqInputs('same', { value: 1, unit: 'weeks' })}
          <div class="presets">
            <button type="button" data-preset="1,days">Daily</button><button type="button" data-preset="3,days">Every 3 days</button>
            <button type="button" data-preset="1,weeks">Weekly</button><button type="button" data-preset="2,weeks">Fortnightly</button>
            <button type="button" data-preset="1,months">Monthly</button>
          </div>
        </div>
        <div class="field" id="freq-per" hidden><span>How often in each room?</span>
          ${rooms.map((r) => `<div class="per-row" data-per="${esc(r.id)}" hidden><b style="--c:${r.color}">${esc(r.icon)} ${esc(r.name)}</b>${freqInputs(r.id, { value: 1, unit: 'weeks' })}</div>`).join('')}
        </div>
        <div class="field"><span>Starting point</span>
          <div class="seg">
            <label><input type="radio" name="start" value="date" checked><span>First due on…</span></label>
            <label><input type="radio" name="start" value="justdone"><span>Just done it — start the clock today</span></label>
          </div>
          <input type="date" name="startDate" value="${today}" class="mt">
        </div>`,
      onMount(form) {
        const sync = () => {
          const picked = $$('[name=rooms]:checked', form).map((c) => c.value);
          const multi = picked.length > 1;
          $('#mode-field', form).hidden = !multi;
          const per = multi && form.elements.mode.value === 'per';
          $('#freq-same', form).hidden = per;
          $('#freq-per', form).hidden = !per;
          $$('[data-per]', form).forEach((row) => { row.hidden = !picked.includes(row.dataset.per); });
          form.startDate.disabled = form.elements.start.value === 'justdone';
        };
        form.addEventListener('change', sync);
        form.addEventListener('click', (e) => {
          const p = e.target.closest('[data-preset]');
          if (!p) return;
          const [v, u] = p.dataset.preset.split(',');
          form.fv_same.value = v; form.fu_same.value = u;
        });
        sync();
      },
      onSubmit(form) {
        const fd = new FormData(form);
        const name = String(fd.get('name') || '').trim();
        const picked = fd.getAll('rooms');
        if (!name) return 'Give the job a name.';
        if (!picked.length) return 'Pick at least one room.';
        const per = picked.length > 1 && fd.get('mode') === 'per';
        const assignments = picked.map((id) => ({ roomId: id, frequency: readFreq(fd, per ? id : 'same') }));
        S.addJob({ name, description: fd.get('description'), assignments, startDate: fd.get('startDate'), justDone: fd.get('start') === 'justdone' });
        toast(`“${name}” added to ${plural(picked.length, 'room')}`);
      }
    });
  }

  /* ---------------- edit / delete job ---------------- */
  function editTaskModal(id) {
    const t = S.getTask(id);
    if (!t) return;
    const linked = S.linkedTasks(t);
    const names = linked.map((o) => (S.getRoom(o.roomId) || {}).name).join(', ');
    const room = S.getRoom(t.roomId);
    openModal({
      title: `Edit job · ${room ? room.name : ''}`,
      body: `
        <label class="field"><span>Job</span><input name="name" maxlength="60" value="${esc(t.name)}" required></label>
        <label class="field"><span>Description</span><textarea name="description" rows="2" maxlength="300">${esc(t.description)}</textarea></label>
        <div class="field"><span>How often?</span>${freqInputs('edit', t.frequency)}</div>
        ${linked.length ? `
          <div class="linked-box">
            <p>🔗 This job is also in <b>${esc(names)}</b>.</p>
            <label class="check"><input type="checkbox" name="textToLinked" checked> Update the name &amp; description there too</label>
            <label class="check"><input type="checkbox" name="freqToLinked"> Use this frequency there too</label>
          </div>` : ''}`,
      extra: '<button type="button" class="btn danger ghost" data-del>Delete job</button>',
      onMount(form, close) {
        $('[data-del]', form).onclick = () => { close(); deleteTaskModal(t); };
      },
      onSubmit(form) {
        const fd = new FormData(form);
        if (!String(fd.get('name') || '').trim()) return 'Give the job a name.';
        S.updateTask(id, { name: fd.get('name'), description: fd.get('description'), frequency: readFreq(fd, 'edit') },
          { textToLinked: !!fd.get('textToLinked'), freqToLinked: !!fd.get('freqToLinked') });
        toast('Job saved');
      }
    });
  }

  function deleteTaskModal(t) {
    const linked = S.linkedTasks(t);
    const room = S.getRoom(t.roomId) || {};
    if (!linked.length) {
      confirmModal(`Delete “${t.name}”?`, 'Its history will be removed too.', 'Delete job', () => { S.deleteTask(t.id, false); toast('Job deleted'); });
      return;
    }
    openModal({
      title: `Delete “${t.name}”?`,
      submit: 'Delete', danger: true, noFocus: true,
      body: `
        <div class="seg vertical">
          <label><input type="radio" name="scope" value="one" checked><span>Only from ${esc(room.name)}</span></label>
          <label><input type="radio" name="scope" value="all"><span>From all ${linked.length + 1} rooms</span></label>
        </div>`,
      onSubmit(form) { S.deleteTask(t.id, form.elements.scope.value === 'all'); toast('Job deleted'); }
    });
  }

  /* ---------------- done + logging ---------------- */
  function doneFlow(id) {
    const t = S.getTask(id);
    if (!t) return;
    const s = S.state.settings;
    const finish = (opts) => {
      const token = S.complete([id], opts);
      toast(`✓ ${t.name} done · next due ${D.fmtDate(S.nextDue(S.getTask(id)))}`, () => S.undo(token));
    };
    if (!s.askLevel) { finish({ level: s.defaultLevel }); return; }
    openModal({
      title: `Done: ${t.name}`,
      submit: '✓ Mark done', noFocus: true,
      body: levelPicker(s.defaultLevel) + whenFields(),
      onSubmit(form) {
        const fd = new FormData(form);
        finish({ level: fd.get('level'), at: atFromInput(fd.get('date')), note: fd.get('note') });
      }
    });
  }

  function logCleanModal(roomId) {
    const room = S.getRoom(roomId);
    if (!room) return;
    const infos = S.tasksForRoom(roomId).map(info).sort(byDue);
    openModal({
      title: `Log a clean · ${room.name}`,
      submit: 'Log clean', noFocus: true,
      body: `
        <p class="muted">Record a clean of the whole room. Tick the jobs you did — their timers reset.</p>
        ${infos.length ? `
          <div class="field"><span>What was done? <button type="button" class="link" data-all>all</button> · <button type="button" class="link" data-none>none</button></span>
            <div class="checklist">
              ${infos.map((x) => `<label class="check"><input type="checkbox" name="tasks" value="${esc(x.t.id)}" checked> ${esc(x.t.name)} <small class="st-${x.st.state}">${esc(x.st.label)}</small></label>`).join('')}
            </div>
          </div>` : ''}
        ${levelPicker(S.state.settings.defaultLevel)}
        ${whenFields()}`,
      onMount(form) {
        form.addEventListener('click', (e) => {
          if (e.target.matches('[data-all],[data-none]')) $$('[name=tasks]', form).forEach((c) => { c.checked = e.target.matches('[data-all]'); });
        });
      },
      onSubmit(form) {
        const fd = new FormData(form);
        const taskIds = fd.getAll('tasks');
        const token = S.logRoomClean(roomId, { taskIds, level: fd.get('level'), at: atFromInput(fd.get('date')), note: fd.get('note') });
        toast(`${room.name} clean logged${taskIds.length ? ` · ${plural(taskIds.length, 'job')} done` : ''}`, () => S.undo(token));
      }
    });
  }

  function taskHistoryModal(id) {
    const t = S.getTask(id);
    if (!t) return;
    const list = () => t.history.slice().sort((a, b) => (a.at < b.at ? 1 : -1));
    const rows = () => list().map((e) => {
      const lv = levelOf(e.level);
      return `<li><span>${esc(D.fmtDate(e.at))} <small class="muted">${esc(D.ago(new Date(e.at)))}</small></span>
        <span class="pill lv-${lv.id}">${lv.emoji} ${esc(lv.short)}</span>
        ${e.note ? `<small>“${esc(e.note)}”</small>` : '<span></span>'}
        <button type="button" class="icon-btn" data-rm="${esc(e.id)}" title="Delete entry">✕</button></li>`;
    }).join('') || '<li class="muted">Not done yet.</li>';
    openModal({
      title: `History · ${t.name}`,
      submit: 'Close', noCancel: true, noFocus: true,
      body: `<p class="muted">${esc(D.freqLabel(t.frequency))} · next due ${esc(D.fmtDate(S.nextDue(t)))}</p><ul class="history compact">${rows()}</ul>`,
      onMount(form) {
        form.addEventListener('click', (e) => {
          const b = e.target.closest('[data-rm]');
          if (!b) return;
          S.removeEntry('task', id, b.dataset.rm);
          $('.history', form).innerHTML = rows();
          $('.modal-body .muted', form).textContent = `${D.freqLabel(t.frequency)} · next due ${D.fmtDate(S.nextDue(t))}`;
        });
      }
    });
  }

  /* ---------------- import / export ---------------- */
  function exportData() {
    const blob = new Blob([S.exportJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `chore-tiles-backup-${D.toInput(new Date())}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Backup downloaded');
  }
  $('#import-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    file.text().then((text) => {
      confirmModal('Import backup?', 'This replaces everything currently in the app with the backup.', 'Import', () => {
        try { S.importJSON(text); toast('Backup imported'); go(''); }
        catch (err) { toast('Import failed: ' + err.message); }
      });
    });
  });

  /* ---------------- events ---------------- */
  document.addEventListener('click', (e) => {
    if (e.target.closest('#modal-root')) return;
    const a = e.target.closest('[data-action]');
    if (a) {
      const rid = a.dataset.roomId;
      switch (a.dataset.action) {
        case 'add-room': return roomModal();
        case 'edit-room': return roomModal(S.getRoom(rid));
        case 'add-job': return jobModal(rid);
        case 'log-clean': return logCleanModal(rid);
        case 'done': return doneFlow(a.dataset.task);
        case 'edit-task': return editTaskModal(a.dataset.task);
        case 'task-history': return taskHistoryModal(a.dataset.task);
        case 'del-entry': S.removeEntry(a.dataset.kind, a.dataset.owner, a.dataset.entry); return toast('Entry deleted');
        case 'sample': return S.state.rooms.length
          ? confirmModal('Load the sample home?', 'This replaces your current rooms and jobs.', 'Load sample', () => { S.loadSample(); go(''); })
          : (S.loadSample(), go(''));
        case 'export': return exportData();
        case 'import': return $('#import-file').click();
        case 'reset': return confirmModal('Erase everything?', 'All rooms, jobs and history will be deleted from this device. Export a backup first if you might want it.', 'Erase', () => { S.reset(); go(''); });
        case 'toggle-drawer': return document.body.classList.toggle('drawer-open');
      }
      return;
    }
    const n = e.target.closest('[data-nav]');
    if (n) { go(n.dataset.nav === 'home' ? '' : n.dataset.nav); if (n.dataset.nav === 'home' && route().view === 'home') render(); return; }
    const tile = e.target.closest('.tile[data-room]');
    if (tile) go('room/' + encodeURIComponent(tile.dataset.room));
  });

  // Drag tiles to reorder
  let dragId = null;
  view.addEventListener('dragstart', (e) => {
    const tile = e.target.closest('.tile[data-room]');
    if (!tile) return;
    dragId = tile.dataset.room;
    tile.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragId);
  });
  view.addEventListener('dragover', (e) => {
    const tile = e.target.closest('.tile[data-room]');
    if (!dragId || !tile) return;
    e.preventDefault();
    $$('.tile.drop', view).forEach((t) => t.classList.remove('drop'));
    if (tile.dataset.room !== dragId) tile.classList.add('drop');
  });
  view.addEventListener('drop', (e) => {
    const tile = e.target.closest('.tile[data-room]');
    if (!dragId || !tile) return;
    e.preventDefault();
    S.moveRoom(dragId, tile.dataset.room);
  });
  view.addEventListener('dragend', () => { dragId = null; $$('.tile.dragging,.tile.drop', view).forEach((t) => t.classList.remove('dragging', 'drop')); });

  $('#search').addEventListener('input', (e) => {
    filter = e.target.value.trim().toLowerCase();
    const r = route();
    if (r.view === 'due') viewDue(); else viewHome();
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

  // Re-render at midnight / when returning to the tab so "overdue" counts stay fresh
  let lastDay = D.toInput(new Date());
  const refreshIfNewDay = () => { const d = D.toInput(new Date()); if (d !== lastDay) { lastDay = d; render(); } };
  setInterval(refreshIfNewDay, 60000);
  document.addEventListener('visibilitychange', refreshIfNewDay);

  window.addEventListener('hashchange', render);
  S.subscribe(render);
  render();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
