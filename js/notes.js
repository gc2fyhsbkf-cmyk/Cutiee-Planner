/*
 * Notepad: shared topics ("Movies to watch", "Gift ideas"…) with notes either of you can add.
 * Exposes window.Notes = { render, sidebar, summary, actions, reorder }.
 */
(function () {
  'use strict';
  const D = window.ChoreDates;
  const S = window.ChoreStore;
  const UI = window.UI;
  const { $, esc, inkFor, plural, go, enc, openModal, confirmModal, toast, tileFormFields, wireTileForm, liveFaces } = UI;

  const ICONS = ['', '📝', '🎬', '📺', '📚', '🎁', '✈️', '💡', '🎵', '🍽️', '🛍️', '💌', '🏡', '🎮', '🌱', '⭐'];
  const IDEAS = [['Movies to watch', '🎬', '#bcdbef'], ['TV shows', '📺', '#b3e2da'], ['Gift ideas', '🎁', '#f2b2c2'], ['Places to go', '✈️', '#d8cea3'], ['Things to fix', '🛠️', '#e3c6b4'], ['Restaurants to try', '🍽️', '#fbd8c3']];
  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  const n = () => S.state.notes;
  const me = () => (window.Sync && window.Sync.myName && window.Sync.myName()) || '';

  /* ---------------- data ---------------- */
  const getTopic = (id) => n().topics.find((t) => t.id === id);
  const notesIn = (id) => n().items.filter((x) => x.topicId === id);
  function addTopic(data) {
    const t = { id: uid(), name: data.name, color: data.color || '#bcdbef', icon: data.icon || '', size: data.size || 'medium', text: S.cleanText(data.text), description: data.description || '', checks: data.checks !== false, order: data.order || 'new' };
    n().topics.push(t); S.save(); return t;
  }
  function updateTopic(id, patch) { const t = getTopic(id); if (t) { Object.assign(t, patch); t.text = S.cleanText(t.text); S.save(); } }
  function deleteTopic(id) { const s = n(); s.topics = s.topics.filter((t) => t.id !== id); s.items = s.items.filter((x) => x.topicId !== id); S.save(); }
  function moveTopic(a, b) { const ts = n().topics; const i = ts.findIndex((t) => t.id === a), j = ts.findIndex((t) => t.id === b); if (i < 0 || j < 0 || i === j) return; ts.splice(j, 0, ts.splice(i, 1)[0]); S.save(); }
  function addNote(topicId, text) {
    const lines = String(text).split(/\n{2,}/).map((x) => x.trim()).filter(Boolean); // a blank line between = separate notes
    lines.forEach((t) => n().items.push({ id: uid(), topicId, text: t.slice(0, 2000), done: false, by: me(), at: new Date().toISOString(), doneBy: '' }));
    S.save();
    return lines.length;
  }
  const getNote = (id) => n().items.find((x) => x.id === id);

  /* ---------------- summary / sidebar ---------------- */
  function summary() {
    const open = n().items.filter((x) => !x.done);
    const day = Date.now() - 86400000;
    return { topics: n().topics.length, open: open.length, fresh: n().items.filter((x) => Date.parse(x.at) > day).length, latest: n().items.slice().sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 3) };
  }
  function sidebar() {
    const s = summary();
    return {
      stats: [[s.topics, 'topics', '', 'notes'], [s.open, 'open notes', '', 'notes'], [s.fresh, 'added today', s.fresh ? 'warn' : '', 'notes']],
      nav: [['notes', UI.icon('notes'), 'All topics']].concat(n().topics.slice(0, 8).map((t) => [`notes/topic/${enc(t.id)}`, t.icon || '•', t.name])),
      quick: [['add-topic', '＋ New topic']]
    };
  }

  /* ---------------- views ---------------- */
  function render(r, view, ctx) {
    if (r.sub === 'topic') return viewTopic(r.id, view, ctx);
    return viewHome(view, ctx);
  }

  function viewHome(view, ctx) {
    ctx.title('Notepad', 'Shared lists and notes, for both of you', n().topics.length > 0);
    if (!n().topics.length) {
      view.innerHTML = `
        <div class="empty">
          <div class="empty-tiles" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
          <h2>Start a topic</h2>
          <p>A topic is a shared list, like <em>Movies to watch</em>. Either of you can add to it, tick things off, and see what the other added.</p>
          <div class="row"><button class="btn primary" data-action="add-topic">＋ New topic</button></div>
          <p class="muted mt">Or one tap to start one of these:</p>
          <div class="chips">${IDEAS.map(([name, icon, color]) => `<button class="chip-btn" data-action="quick-topic" data-name="${esc(name)}" data-icon="${icon}" data-color="${color}">${icon} ${esc(name)}</button>`).join('')}</div>
        </div>`;
      return;
    }
    const list = n().topics.filter((t) => ctx.matches(t.name) || notesIn(t.id).some((x) => ctx.matches(x.text)));
    view.innerHTML = `
      <div class="tiles" data-reorder="topic">
        ${list.map(tile).join('')}
        ${ctx.filter ? '' : `<button class="tile tile-add size-medium" data-action="add-topic" style="--i:${list.length}"><span class="plus">＋</span><span class="tile-name">New topic</span></button>`}
      </div>
      ${ctx.filter && !list.length ? '<p class="muted pad">Nothing matches that search.</p>' : ''}`;
  }

  function tile(t, i) {
    const items = notesIn(t.id);
    const open = items.filter((x) => !x.done).sort((a, b) => (a.at < b.at ? 1 : -1));
    const tx = UI.tileText(t.text);
    const faces = open.slice(0, 4).map((x) => `<strong>${esc(x.text.split('\n')[0])}</strong><span>${x.by ? esc(x.by) + ' · ' : ''}${esc(D.ago(new Date(x.at)))}</span>`);
    if (!faces.length) faces.push(items.length ? '<strong>All ticked off ✓</strong><span>Tap to add more</span>' : '<strong>Empty</strong><span>Tap to add the first note</span>');
    return `
      <button class="tile size-${t.size}${tx.cls}" data-go="notes/topic/${enc(t.id)}" data-id="${esc(t.id)}" draggable="true"
        style="--tile:${t.color};--tile-ink:${inkFor(t.color)};--i:${i};${tx.style}" aria-label="${esc(`${t.name}: ${open.length} notes`)}">
        <span class="tile-icon">${esc(t.icon)}</span>${open.length ? `<span class="tile-badge ok">${open.length}</span>` : ''}
        ${liveFaces(faces)}<span class="tile-name">${esc(t.name)}</span>
      </button>`;
  }

  function noteRow(x, t) {
    const meta = [x.by, D.ago(new Date(x.at))].filter(Boolean).join(' · ') + (x.done && x.doneBy ? ` · ticked by ${x.doneBy}` : '');
    return `
      <li class="note ${x.done ? 'done' : ''}">
        ${t.checks ? `<input type="checkbox" data-action="note-tick" data-id="${esc(x.id)}" ${x.done ? 'checked' : ''} aria-label="Tick off">` : '<span class="note-dot">•</span>'}
        <button class="note-body" data-action="note-edit" data-id="${esc(x.id)}"><span class="note-text">${esc(x.text)}</span><small>${esc(meta)}</small></button>
        <button class="icon-btn" data-action="note-del" data-id="${esc(x.id)}" aria-label="Delete">✕</button>
      </li>`;
  }

  function viewTopic(id, view, ctx) {
    const t = getTopic(id);
    if (!t) { go('notes'); return; }
    ctx.title('Notepad', t.description || 'Shared topic', true);
    const sorter = (a, b) => (t.order === 'old' ? (a.at < b.at ? -1 : 1) : (a.at < b.at ? 1 : -1));
    const all = notesIn(id).filter((x) => ctx.matches(x.text) || ctx.matches(x.by));
    const open = all.filter((x) => !x.done || !t.checks).sort(sorter);
    const done = t.checks ? all.filter((x) => x.done).sort(sorter) : [];
    view.innerHTML = `
      <section class="room-hero" style="--tile:${t.color};--tile-ink:${inkFor(t.color)}">
        <button class="back" data-go="notes" aria-label="Back to topics">←</button>
        <div class="hero-icon">${esc(t.icon)}</div>
        <div class="hero-text"><h2 style="${UI.tileText(t.text).hero}">${esc(t.name)}</h2>
          <p>${plural(open.length, 'note')}${done.length ? ` · ${done.length} ticked off` : ''}</p>${t.description ? `<p class="small">${esc(t.description)}</p>` : ''}</div>
        <div class="hero-actions">
          <button class="btn on-tile" data-action="topic-order" data-id="${esc(id)}">${t.order === 'old' ? '↓ Oldest first' : '↑ Newest first'}</button>
          ${done.length ? `<button class="btn on-tile" data-action="clear-ticked-notes" data-id="${esc(id)}">Clear ticked</button>` : ''}
          <button class="btn on-tile ghost" data-action="edit-topic" data-id="${esc(id)}">✎ Topic settings</button>
        </div>
      </section>
      <form class="note-add" id="note-add" autocomplete="off">
        <textarea name="text" rows="1" placeholder="Add to ${esc(t.name)}…" aria-label="New note"></textarea>
        <button class="btn primary" type="submit">Add</button>
      </form>
      <p class="muted small note-tip">Enter adds it. Shift+Enter starts a new line. Pasting a list with blank lines between items adds them separately.</p>
      <ul class="notes">${open.map((x) => noteRow(x, t)).join('') || `<li class="muted pad">${ctx.filter ? 'Nothing matches.' : 'Nothing here yet. Add the first one above.'}</li>`}</ul>
      ${done.length ? `<details class="done-notes"><summary>Ticked off (${done.length})</summary><ul class="notes">${done.map((x) => noteRow(x, t)).join('')}</ul></details>` : ''}`;
    const form = $('#note-add', view);
    const ta = form.elements.namedItem('text');
    const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(220, ta.scrollHeight) + 'px'; };
    ta.addEventListener('input', grow);
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = ta.value.trim();
      if (!text) return;
      const count = addNote(id, text);
      toast(count > 1 ? `${count} notes added` : 'Added');
      setTimeout(() => { const box = $('#note-add textarea'); if (box) box.focus(); }, 0);
    });
  }

  /* ---------------- modals ---------------- */
  function topicModal(t) {
    const v = t || { name: '', color: '#bcdbef', icon: '📝', size: 'medium', description: '', checks: true, order: 'new' };
    const extra = `
      <label class="field"><span>Description <i>(optional)</i></span><input name="description" maxlength="200" value="${esc(v.description)}" placeholder="e.g. Things we keep saying we'll watch"></label>
      <label class="check"><input type="checkbox" name="checks" ${v.checks ? 'checked' : ''}> Tick boxes (to tick things off as you go)</label>`;
    openModal({
      title: t ? 'Topic settings' : 'New topic', submit: t ? 'Save' : 'Create topic',
      body: tileFormFields(Object.assign({ icons: ICONS, nameLabel: 'Topic name', placeholder: 'e.g. Movies to watch' }, v), extra),
      extra: t ? '<button type="button" class="btn danger ghost" data-del>Delete topic</button>' : '',
      onMount(form, close) {
        form._read = wireTileForm(form);
        const d = $('[data-del]', form);
        if (d) d.onclick = () => { close(); confirmModal(`Delete ${t.name}?`, `This deletes the topic and its ${plural(notesIn(t.id).length, 'note')}, on both phones.`, 'Delete', () => { deleteTopic(t.id); go('notes'); toast('Topic deleted'); }); };
      },
      onSubmit(form) {
        const data = Object.assign(form._read(), { description: form.elements.namedItem('description').value.trim(), checks: form.elements.namedItem('checks').checked });
        if (!data.name) return 'Give it a name.';
        if (t) { updateTopic(t.id, data); toast('Saved'); }
        else { const nt = addTopic(data); go('notes/topic/' + enc(nt.id)); }
      }
    });
  }

  function editNote(id) {
    const x = getNote(id);
    if (!x) return;
    openModal({
      title: 'Edit note', submit: 'Save',
      body: `<textarea name="text" rows="6" maxlength="2000">${esc(x.text)}</textarea>
        <p class="muted small">${esc([x.by ? 'Added by ' + x.by : 'Added', D.ago(new Date(x.at))].join(' · '))}</p>`,
      extra: '<button type="button" class="btn danger ghost" data-del>Delete</button>',
      onMount(form, close) { $('[data-del]', form).onclick = () => { close(); removeNote(id); }; },
      onSubmit(form) {
        const text = form.elements.namedItem('text').value.trim();
        if (!text) return 'A note can\'t be empty. Use Delete to remove it.';
        x.text = text; S.save(); toast('Saved');
      }
    });
  }
  function removeNote(id) {
    const s = n();
    const i = s.items.findIndex((x) => x.id === id);
    if (i < 0) return;
    const [gone] = s.items.splice(i, 1);
    S.save();
    toast('Note deleted', () => { s.items.splice(i, 0, gone); S.save(); });
  }

  const actions = {
    'add-topic': () => topicModal(),
    'quick-topic': (el) => { const t = addTopic({ name: el.dataset.name, icon: el.dataset.icon, color: el.dataset.color }); go('notes/topic/' + enc(t.id)); },
    'edit-topic': (el) => topicModal(getTopic(el.dataset.id)),
    'topic-order': (el) => { const t = getTopic(el.dataset.id); updateTopic(t.id, { order: t.order === 'old' ? 'new' : 'old' }); },
    'clear-ticked-notes': (el) => confirmModal('Clear ticked notes?', 'They\'re removed on both phones.', 'Clear', () => { const s = n(); s.items = s.items.filter((x) => !(x.topicId === el.dataset.id && x.done)); S.save(); }),
    'note-tick': (el) => { const x = getNote(el.dataset.id); if (x) { x.done = !x.done; x.doneBy = x.done ? me() : ''; S.save(); } },
    'note-edit': (el) => editNote(el.dataset.id),
    'note-del': (el) => removeNote(el.dataset.id)
  };

  window.Notes = { render, sidebar, summary, actions, reorder: moveTopic, getTopic };
})();
