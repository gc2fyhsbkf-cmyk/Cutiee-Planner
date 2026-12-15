/* Chores section: rooms, jobs, due list, history. Exposes window.Chores. */
(function () {
  'use strict';
  const D = window.ChoreDates;
  const S = window.ChoreStore;
  const { $, $$, esc, inkFor, plural, go, enc, openModal, confirmModal, toast, tileFormFields, wireTileForm, liveFaces } = window.UI;

  const ICONS = ['', '🛏️', '🛁', '🚽', '🍳', '🛋️', '🚪', '🧺', '🪴', '🧸', '💻', '🐾', '🚗', '🏡', '✨', '🌿'];
  const levelOf = (id) => S.LEVELS.find((l) => l.id === id) || S.LEVELS[1];
  const byDue = (a, b) => a.due - b.due;
  function info(t) { const due = S.nextDue(t); return { t, due, st: D.status(due), last: S.lastCompletion(t) }; }
  function atFromInput(s) { return !s || s === D.toInput(new Date()) ? new Date() : D.fromInput(s) || new Date(); }

  function summary() {
    const all = S.state.tasks.map(info);
    return {
      rooms: S.state.rooms.length,
      jobs: all.length,
      overdue: all.filter((x) => x.st.state === 'overdue').length,
      today: all.filter((x) => x.st.state === 'today').length,
      week: all.filter((x) => x.st.days > 0 && x.st.days <= 7).length,
      next: all.sort(byDue).slice(0, 3)
    };
  }

  function sidebar() {
    const s = summary();
    return {
      stats: [[s.overdue, 'overdue', 'bad', 'chores/due'], [s.today, 'due today', 'warn', 'chores/due'], [s.week, 'this week', '', 'chores/due']],
      nav: [['chores', window.UI.icon('rooms'), 'Rooms'], ['chores/due', window.UI.icon('due'), 'Due list'], ['chores/history', window.UI.icon('history'), 'History']],
      quick: [['add-room', '＋ Add room'], ['add-job', '＋ Add job']]
    };
  }

  /* ---------------- views ---------------- */
  function render(r, view, ctx) {
    if (r.sub === 'room') return viewRoom(r.id, view, ctx);
    if (r.sub === 'due') return viewDue(view, ctx);
    if (r.sub === 'history') return viewHistory(view, ctx);
    return viewHome(view, ctx);
  }

  function viewHome(view, ctx) {
    ctx.title('Chores', 'Tap a room to see its jobs', S.state.rooms.length > 0);
    const rooms = S.state.rooms;
    if (!rooms.length) {
      view.innerHTML = `
        <div class="empty">
          <div class="empty-tiles" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
          <h2>No rooms yet</h2>
          <p>Add a room and it becomes a tile here, and you can give every tile its own colour.</p>
          <div class="row">
            <button class="btn primary" data-action="add-room">＋ Add your first room</button>
            <button class="btn" data-action="sample-chores">Try a sample home</button>
          </div>
        </div>`;
      return;
    }
    const m = ctx.matches;
    const list = rooms.filter((r) => m(r.name) || S.tasksForRoom(r.id).some((t) => m(t.name)));
    view.innerHTML = `
      <div class="tiles" data-reorder="room">
        ${list.map(tileHTML).join('')}
        ${ctx.filter ? '' : `<button class="tile tile-add size-medium" data-action="add-room" style="--i:${list.length}">
          <span class="plus">＋</span><span class="tile-name">Add room</span></button>`}
      </div>
      ${ctx.filter && !list.length ? '<p class="muted pad">No rooms or jobs match that search.</p>' : ''}`;
  }

  function tileHTML(room, i) {
    const infos = S.tasksForRoom(room.id).map(info).sort(byDue);
    const overdue = infos.filter((x) => x.st.state === 'overdue').length;
    const today = infos.filter((x) => x.st.state === 'today').length;
    const last = S.lastRoomClean(room.id);
    const tx = window.UI.tileText(room.text);
    const faces = infos.slice(0, 4).map((x) => `<strong>${esc(x.t.name)}</strong><span class="st-${x.st.state}">${esc(x.st.label)}</span>`);
    if (!faces.length) faces.push('<strong>No jobs yet</strong><span>Tap to add some</span>');
    if (last) faces.push(`<strong>Last clean</strong><span>${esc(D.ago(new Date(last.at)))} · ${esc(levelOf(last.level).short)}</span>`);
    let badge = '';
    if (overdue) badge = `<span class="tile-badge bad" title="${plural(overdue, 'job')} overdue">${overdue}</span>`;
    else if (today) badge = `<span class="tile-badge warn" title="${plural(today, 'job')} due today">${today}</span>`;
    else if (infos.length) badge = '<span class="tile-badge ok" title="All up to date">✓</span>';
    return `
      <button class="tile size-${room.size}${tx.cls}" data-go="chores/room/${enc(room.id)}" data-id="${esc(room.id)}" draggable="true"
        style="--tile:${room.color};--tile-ink:${inkFor(room.color)};--i:${i};${tx.style}" aria-label="${esc(`${room.name}: ${overdue} overdue, ${today} due today`)}">
        <span class="tile-icon">${esc(room.icon)}</span>${badge}${liveFaces(faces)}
        <span class="tile-name">${esc(room.name)}</span>
      </button>`;
  }

  function viewRoom(id, view, ctx) {
    const room = S.getRoom(id);
    if (!room) { go('chores'); return; }
    ctx.title('Chores', 'Room', false);
    const infos = S.tasksForRoom(id).map(info).sort(byDue);
    const overdue = infos.filter((x) => x.st.state === 'overdue').length;
    const last = S.lastRoomClean(id);
    view.innerHTML = `
      <section class="room-hero" style="--tile:${room.color};--tile-ink:${inkFor(room.color)}">
        <button class="back" data-go="chores" aria-label="Back to rooms">←</button>
        <div class="hero-icon">${esc(room.icon)}</div>
        <div class="hero-text">
          <h2 style="${window.UI.tileText(room.text).hero}">${esc(room.name)}</h2>
          <p>${plural(infos.length, 'job')}${overdue ? ` · <b>${overdue} overdue</b>` : ''}</p>
          <p>${last ? `Last clean ${esc(D.ago(new Date(last.at)))} (${esc(D.fmtDate(last.at))}) · ${esc(levelOf(last.level).emoji)} ${esc(levelOf(last.level).label)}` : 'No cleans logged yet'}</p>
        </div>
        <div class="hero-actions">
          <button class="btn on-tile" data-action="add-job" data-id="${esc(id)}">＋ Add job</button>
          <button class="btn on-tile" data-action="log-clean" data-id="${esc(id)}">🧹 Log a clean</button>
          <button class="btn on-tile ghost" data-action="edit-room" data-id="${esc(id)}">✎ Room settings</button>
        </div>
      </section>
      <section class="jobs">
        ${infos.length ? infos.map((x) => jobHTML(x, false)).join('') : `
          <div class="empty small">
            <p>No jobs in ${esc(room.name)} yet. Add things like <em>change sheets</em>, <em>hoover</em> or <em>dust</em>.</p>
            <button class="btn primary" data-action="add-job" data-id="${esc(id)}">＋ Add the first job</button>
          </div>`}
      </section>`;
  }

  function jobHTML(x, showRoom) {
    const t = x.t;
    const room = S.getRoom(t.roomId);
    const linked = S.linkedTasks(t).map((o) => (S.getRoom(o.roomId) || {}).name).filter(Boolean);
    const lastTxt = x.last ? `Last done ${D.ago(new Date(x.last.at))} · ${levelOf(x.last.level).short}` : 'Not done yet';
    return `
      <article class="job st-${x.st.state}" style="--tile:${room.color};--tile-ink:${inkFor(room.color)}">
        <div class="job-main">
          ${showRoom ? `<a class="job-room" href="#/chores/room/${enc(room.id)}">${esc(room.icon)} ${esc(room.name)}</a>` : ''}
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
          <button class="btn-done" data-action="done" data-id="${esc(t.id)}">✓ Done</button>
          <div class="job-tools">
            <button data-action="task-history" data-id="${esc(t.id)}">History</button>
            <button data-action="edit-task" data-id="${esc(t.id)}">Edit</button>
          </div>
        </div>
      </article>`;
  }

  function viewDue(view, ctx) {
    ctx.title('Due list', 'Every job, soonest first', true);
    if (!S.state.tasks.length) { view.innerHTML = '<div class="empty small"><p>No jobs yet. Open a room and add some.</p></div>'; return; }
    const all = S.state.tasks.map(info).filter((x) => ctx.matches(x.t.name) || ctx.matches((S.getRoom(x.t.roomId) || {}).name)).sort(byDue);
    const groups = [
      ['Overdue', all.filter((x) => x.st.state === 'overdue')],
      ['Due today', all.filter((x) => x.st.state === 'today')],
      ['Next 7 days', all.filter((x) => x.st.days > 0 && x.st.days <= 7)],
      ['Later', all.filter((x) => x.st.days > 7)]
    ].filter((g) => g[1].length);
    view.innerHTML = groups.map(([name, items]) => `
      <h3 class="group-title">${name} <span>${items.length}</span></h3>
      <section class="jobs">${items.map((x) => jobHTML(x, true)).join('')}</section>`).join('') || '<p class="muted pad">Nothing matches that search.</p>';
  }

  function viewHistory(view, ctx) {
    ctx.title('Chore history', 'Everything that has been done', false);
    const entries = S.allEntries().slice(0, 300);
    if (!entries.length) { view.innerHTML = '<div class="empty small"><p>Nothing logged yet. Hit <b>✓ Done</b> on a job and it will show up here.</p></div>'; return; }
    let html = '', day = '';
    entries.forEach((e) => {
      const d = new Date(e.at).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      if (d !== day) { html += `${day ? '</ul>' : ''}<h3 class="group-title">${esc(d)}</h3><ul class="history">`; day = d; }
      const room = S.getRoom(e.roomId) || { name: '?', color: '#ccc', icon: '' };
      const lv = levelOf(e.level);
      html += `
        <li style="--tile:${room.color}">
          <span class="h-room">${esc(room.icon)} ${esc(room.name)}</span>
          <span class="h-title">${e.kind === 'room' ? '<b>Room clean</b>' : esc(e.title)}${e.note ? ` <small>“${esc(e.note)}”</small>` : ''}</span>
          <span class="pill lv-${lv.id}">${lv.emoji} ${esc(lv.short)}</span>
          <button class="icon-btn" title="Delete this entry" data-action="del-entry" data-kind="${e.kind}" data-owner="${esc(e.owner)}" data-id="${esc(e.id)}">✕</button>
        </li>`;
    });
    view.innerHTML = html + '</ul>';
  }

  /* ---------------- form pieces ---------------- */
  function freqInputs(key, f) {
    return `
      <div class="freq"><span>Every</span>
        <input type="number" name="fv_${key}" min="1" max="999" value="${f.value}" inputmode="numeric" aria-label="Number">
        <select name="fu_${key}" aria-label="Unit">${S.UNITS.map((u) => `<option value="${u}" ${u === f.unit ? 'selected' : ''}>${u.slice(0, -1)}(s)</option>`).join('')}</select>
      </div>`;
  }
  const readFreq = (fd, key) => ({ value: fd.get('fv_' + key), unit: fd.get('fu_' + key) });
  function levelPicker(sel) {
    return `
      <div class="field"><span>How thorough was it?</span>
        <div class="levels">${S.LEVELS.map((l) => `
          <label class="level lv-${l.id}"><input type="radio" name="level" value="${l.id}" ${l.id === sel ? 'checked' : ''}>
            <span><em>${l.emoji}</em><b>${l.label}</b><small>${l.hint}</small></span></label>`).join('')}</div>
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

  /* ---------------- modals ---------------- */
  function roomModal(room) {
    const r = room || { name: '', color: '#a8bf9a', icon: '', size: 'medium' };
    openModal({
      title: room ? 'Room settings' : 'Add a room',
      submit: room ? 'Save room' : 'Add room',
      body: tileFormFields(Object.assign({ icons: ICONS, nameLabel: 'Room name', placeholder: 'e.g. Bedroom' }, r)),
      extra: room ? '<button type="button" class="btn danger ghost" data-del>Delete room</button>' : '',
      onMount(form, close) {
        form._read = wireTileForm(form);
        const del = $('[data-del]', form);
        if (del) del.onclick = () => {
          close();
          confirmModal('Delete ' + room.name + '?', `This removes the room and its ${plural(S.tasksForRoom(room.id).length, 'job')}, including their history. This can't be undone.`, 'Delete room', () => {
            S.deleteRoom(room.id); go('chores'); toast(room.name + ' deleted');
          });
        };
      },
      onSubmit(form) {
        const data = form._read();
        if (!data.name) return 'Give the room a name.';
        if (room) { S.updateRoom(room.id, data); toast('Room saved'); }
        else { const nr = S.addRoom(data); toast(nr.name + ' added — now add some jobs'); go('chores/room/' + enc(nr.id)); }
      }
    });
  }

  function jobModal(roomId) {
    const rooms = S.state.rooms;
    if (!rooms.length) { toast('Add a room first'); roomModal(); return; }
    const r = window.UI.route();
    const pre = roomId || (r.sub === 'room' ? r.id : rooms.length === 1 ? rooms[0].id : null);
    const today = D.toInput(new Date());
    openModal({
      title: 'Add a job', submit: 'Add job',
      body: `
        <label class="field"><span>Job</span><input name="name" maxlength="60" placeholder="e.g. Change sheets" required></label>
        <label class="field"><span>Description <i>(optional)</i></span><textarea name="description" rows="2" maxlength="300" placeholder="Any details — what counts as done?"></textarea></label>
        <div class="field"><span>Which rooms? <i>(pick more than one if it isn't room-specific)</i></span>
          <div class="room-picks">${rooms.map((rm) => `<label class="room-pick" style="--c:${rm.color};--ci:${inkFor(rm.color)}">
            <input type="checkbox" name="rooms" value="${esc(rm.id)}" ${rm.id === pre ? 'checked' : ''}><span>${esc(rm.icon)} ${esc(rm.name)}</span></label>`).join('')}</div>
        </div>
        <div class="field" id="mode-field" hidden><span>Frequency across rooms</span>
          <div class="seg"><label><input type="radio" name="mode" value="same" checked><span>All the same</span></label>
          <label><input type="radio" name="mode" value="per"><span>Set per room</span></label></div>
        </div>
        <div class="field" id="freq-same"><span>How often?</span>${freqInputs('same', { value: 1, unit: 'weeks' })}
          <div class="presets">
            <button type="button" data-preset="1,days">Daily</button><button type="button" data-preset="3,days">Every 3 days</button>
            <button type="button" data-preset="1,weeks">Weekly</button><button type="button" data-preset="2,weeks">Fortnightly</button>
            <button type="button" data-preset="1,months">Monthly</button>
          </div>
        </div>
        <div class="field" id="freq-per" hidden><span>How often in each room?</span>
          ${rooms.map((rm) => `<div class="per-row" data-per="${esc(rm.id)}" hidden><b style="--c:${rm.color}">${esc(rm.icon)} ${esc(rm.name)}</b>${freqInputs(rm.id, { value: 1, unit: 'weeks' })}</div>`).join('')}
        </div>
        <div class="field"><span>Starting point</span>
          <div class="seg"><label><input type="radio" name="start" value="date" checked><span>First due on…</span></label>
          <label><input type="radio" name="start" value="justdone"><span>Just done it — start the clock today</span></label></div>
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
        S.addJob({ name, description: fd.get('description'), assignments: picked.map((id) => ({ roomId: id, frequency: readFreq(fd, per ? id : 'same') })), startDate: fd.get('startDate'), justDone: fd.get('start') === 'justdone' });
        toast(`“${name}” added to ${plural(picked.length, 'room')}`);
      }
    });
  }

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
      onMount(form, close) { $('[data-del]', form).onclick = () => { close(); deleteTaskModal(t); }; },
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
    if (!linked.length) { confirmModal(`Delete “${t.name}”?`, 'Its history will be removed too.', 'Delete job', () => { S.deleteTask(t.id, false); toast('Job deleted'); }); return; }
    openModal({
      title: `Delete “${t.name}”?`, submit: 'Delete', danger: true, noFocus: true,
      body: `<div class="seg vertical">
          <label><input type="radio" name="scope" value="one" checked><span>Only from ${esc(room.name)}</span></label>
          <label><input type="radio" name="scope" value="all"><span>From all ${linked.length + 1} rooms</span></label></div>`,
      onSubmit(form) { S.deleteTask(t.id, form.elements.scope.value === 'all'); toast('Job deleted'); }
    });
  }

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
      title: `Done: ${t.name}`, submit: '✓ Mark done', noFocus: true,
      body: levelPicker(s.defaultLevel) + whenFields(),
      onSubmit(form) { const fd = new FormData(form); finish({ level: fd.get('level'), at: atFromInput(fd.get('date')), note: fd.get('note') }); }
    });
  }

  function logCleanModal(roomId) {
    const room = S.getRoom(roomId);
    if (!room) return;
    const infos = S.tasksForRoom(roomId).map(info).sort(byDue);
    openModal({
      title: `Log a clean · ${room.name}`, submit: 'Log clean', noFocus: true,
      body: `
        <p class="muted">Record a clean of the whole room. Tick the jobs you did — their timers reset.</p>
        ${infos.length ? `
          <div class="field"><span>What was done? <button type="button" class="link" data-all>all</button> · <button type="button" class="link" data-none>none</button></span>
            <div class="checklist">${infos.map((x) => `<label class="check"><input type="checkbox" name="tasks" value="${esc(x.t.id)}" checked> ${esc(x.t.name)} <small class="st-${x.st.state}">${esc(x.st.label)}</small></label>`).join('')}</div>
          </div>` : ''}
        ${levelPicker(S.state.settings.defaultLevel)}${whenFields()}`,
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
    const rows = () => t.history.slice().sort((a, b) => (a.at < b.at ? 1 : -1)).map((e) => {
      const lv = levelOf(e.level);
      return `<li><span>${esc(D.fmtDate(e.at))} <small class="muted">${esc(D.ago(new Date(e.at)))}</small></span>
        <span class="pill lv-${lv.id}">${lv.emoji} ${esc(lv.short)}</span>
        ${e.note ? `<small>“${esc(e.note)}”</small>` : '<span></span>'}
        <button type="button" class="icon-btn" data-rm="${esc(e.id)}" title="Delete entry">✕</button></li>`;
    }).join('') || '<li class="muted">Not done yet.</li>';
    const sub = () => `${D.freqLabel(t.frequency)} · next due ${D.fmtDate(S.nextDue(t))}`;
    openModal({
      title: `History · ${t.name}`, submit: 'Close', noCancel: true, noFocus: true,
      body: `<p class="muted" id="th-sub">${esc(sub())}</p><ul class="history compact">${rows()}</ul>`,
      onMount(form) {
        form.addEventListener('click', (e) => {
          const b = e.target.closest('[data-rm]');
          if (!b) return;
          S.removeEntry('task', id, b.dataset.rm);
          $('.history', form).innerHTML = rows();
          $('#th-sub', form).textContent = sub();
        });
      }
    });
  }

  const actions = {
    'add-room': () => roomModal(),
    'edit-room': (el) => roomModal(S.getRoom(el.dataset.id)),
    'add-job': (el) => jobModal(el.dataset.id),
    'log-clean': (el) => logCleanModal(el.dataset.id),
    'done': (el) => doneFlow(el.dataset.id),
    'edit-task': (el) => editTaskModal(el.dataset.id),
    'task-history': (el) => taskHistoryModal(el.dataset.id),
    'del-entry': (el) => { S.removeEntry(el.dataset.kind, el.dataset.owner, el.dataset.id); toast('Entry deleted'); },
    'sample-chores': () => {
      const load = () => { S.loadSample(); go('chores'); };
      if (S.state.rooms.length) confirmModal('Load the sample home?', 'This replaces your current rooms and jobs.', 'Load sample', load); else load();
    }
  };

  window.Chores = { render, sidebar, summary, actions, reorder: (a, b) => S.moveRoom(a, b) };
})();
