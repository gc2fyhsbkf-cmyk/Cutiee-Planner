/* Shared UI helpers: DOM, escaping, colours, modals, toasts, routing. Exposes window.UI. */
(function () {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);

  /* Her palette. Tiles pick from these (or any custom colour). */
  const PALETTE = [
    ['Sage green', '#a8bf9a'], ['Pastel cream', '#f6ecd0'], ['Pastel aqua', '#b3e2da'], ['Pastel skin', '#f3d5c3'],
    ['Pastel nude', '#e3c6b4'], ['Pastel khaki', '#d8cea3'], ['Pastel rose', '#f0c3c8'], ['Pastel flesh', '#fbd8c3'],
    ['Pastel tulip', '#f2b2c2'], ['Pastel sky', '#bcdbef'], ['Pastel rouge', '#e09ea6'], ['Pastel olive', '#bac291']
  ];
  const SIZE_LABEL = { small: 'Small', medium: 'Square', wide: 'Wide', tall: 'Tall', large: 'Large' };

  /** Dark text on light colours, white on dark ones. */
  function inkFor(hex) {
    const n = parseInt(String(hex).slice(1), 16);
    const L = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    return L > 0.6 ? '#34382b' : '#ffffff';
  }
  const plural = (n, w, pl) => n + ' ' + (n === 1 ? w : pl || w + 's');

  /* ---------- routing ---------- */
  function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    // Old links from v1 (#/room/ID, #/due, #/history)
    if (parts[0] === 'room') return { section: 'chores', sub: 'room', id: parts[1] };
    if (parts[0] === 'due' || parts[0] === 'history') return { section: 'chores', sub: parts[0] };
    if (parts[0] === 'chores' || parts[0] === 'groceries' || parts[0] === 'notes') return { section: parts[0], sub: parts[1] || 'home', id: parts[2] };
    if (parts[0] === 'settings') return { section: 'settings', sub: 'home' };
    return { section: 'hub', sub: 'home' };
  }
  const go = (path) => { location.hash = '#/' + path; };
  const enc = encodeURIComponent;

  /* ---------- modal: a full-width Windows 8 style band ---------- */
  function openModal(o) {
    const root = $('#modal-root');
    root.innerHTML = `
      <div class="modal-backdrop">
        <form class="modal ${o.wide ? 'wide' : ''}" novalidate role="dialog" aria-modal="true" aria-label="${esc(o.title)}">
          <div class="modal-inner">
            <h2>${esc(o.title)}</h2>
            <div class="modal-body">${o.body}</div>
            <p class="modal-error" hidden></p>
            <div class="modal-actions">
              ${o.extra || ''}<span class="spacer"></span>
              ${o.noCancel ? '' : `<button type="button" class="btn" data-close>${esc(o.cancel || 'Cancel')}</button>`}
              ${o.noSubmit ? '' : `<button type="submit" class="btn primary ${o.danger ? 'danger' : ''}">${esc(o.submit || 'Save')}</button>`}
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
    openModal({ title, body: `<p>${msg}</p>`, submit: label, danger: true, noFocus: true, onSubmit: () => { fn(); } });
  }

  function toast(msg, undo) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Undo</button>' : ''}`;
    $('#toast-root').appendChild(el);
    const timer = setTimeout(() => el.remove(), undo ? 7000 : 3000);
    if (undo) el.querySelector('button').onclick = () => { undo(); clearTimeout(timer); el.remove(); toast('Undone'); };
  }

  /** Room/storage form shared by chores and groceries. */
  function tileFormFields(r, extra) {
    const ICONS = r.icons;
    return `
      <div class="room-form">
        <div>
          <label class="field"><span>${esc(r.nameLabel || 'Name')}</span><input name="name" maxlength="40" value="${esc(r.name)}" placeholder="${esc(r.placeholder || '')}" required></label>
          ${extra || ''}
          <div class="field"><span>Tile colour</span>
            <div class="swatches">
              ${PALETTE.map(([n, c]) => `<button type="button" class="swatch ${c === r.color ? 'on' : ''}" data-color="${c}" style="--c:${c}" title="${n}" aria-label="${n}"></button>`).join('')}
              <button type="button" class="swatch custom ${PALETTE.some((p) => p[1] === r.color) ? '' : 'on'}" data-super title="Colour chart: any colour" aria-label="More colours" style="--c:${r.color}"><span>🎨</span></button>
            </div>
            <input type="hidden" name="color" value="${r.color}">
          </div>
          <div class="field"><span>Icon</span>
            <div class="icons">${(ICONS.includes(r.icon) ? ICONS : ICONS.concat(r.icon)).map((ic) => `<button type="button" class="icon-pick ${ic === r.icon ? 'on' : ''}" data-icon="${ic}">${ic || '∅'}</button>`).join('')}<button type="button" class="icon-pick more" data-more-icons title="All emojis">＋</button></div>
            <input type="hidden" name="icon" value="${esc(r.icon)}">
          </div>
          <div class="field"><span>Tile size</span>
            <div class="seg">${Object.keys(SIZE_LABEL).map((s) => `<label><input type="radio" name="size" value="${s}" ${s === r.size ? 'checked' : ''}><span>${SIZE_LABEL[s]}</span></label>`).join('')}</div>
          </div>
        </div>
        <div class="preview-wrap"><span class="muted small">Preview</span><div class="tile preview"><span class="tile-icon"></span><span class="tile-name"></span></div></div>
      </div>`;
  }
  function wireTileForm(form) {
    const F = (n) => form.elements.namedItem(n);
    const preview = $('.preview', form);
    const sync = () => {
      const c = F('color').value;
      preview.style.setProperty('--tile', c);
      preview.style.setProperty('--tile-ink', inkFor(c));
      preview.className = 'tile preview size-' + (form.querySelector('[name=size]:checked') || {}).value;
      $('.tile-name', preview).textContent = F('name').value || 'Name';
      $('.tile-icon', preview).textContent = F('icon').value;
    };
    form.addEventListener('click', (e) => {
      const sw = e.target.closest('[data-color]');
      if (sw) { F('color').value = sw.dataset.color; $$('.swatch', form).forEach((x) => x.classList.toggle('on', x === sw)); sync(); }
      const ic = e.target.closest('[data-icon]');
      if (ic) { F('icon').value = ic.dataset.icon; $$('.icon-pick', form).forEach((x) => x.classList.toggle('on', x === ic)); sync(); }
    });
    $('[data-super]', form).addEventListener('click', () => {
      window.UI.pickColor(F('color').value, (c) => {
        F('color').value = c;
        $$('.swatch', form).forEach((x) => x.classList.toggle('on', x.dataset.color === c || (x.classList.contains('custom') && !PALETTE.some((p) => p[1] === c))));
        $('[data-super]', form).style.setProperty('--c', c);
        sync();
      }, { title: 'Tile colour' });
    });
    $('[data-more-icons]', form).addEventListener('click', () => {
      window.UI.pickEmoji(F('icon').value, (e) => {
        F('icon').value = e;
        let btn = $$('.icon-pick[data-icon]', form).find((b) => b.dataset.icon === e);
        if (!btn) { btn = document.createElement('button'); btn.type = 'button'; btn.className = 'icon-pick'; btn.dataset.icon = e; btn.textContent = e || '∅'; $('[data-more-icons]', form).before(btn); }
        $$('.icon-pick', form).forEach((x) => x.classList.toggle('on', x === btn));
        sync();
      }, { title: 'Tile icon' });
    });
    form.addEventListener('input', sync);
    form.addEventListener('change', sync);
    sync();
    return () => ({ name: F('name').value.trim(), color: F('color').value, icon: F('icon').value, size: (form.querySelector('[name=size]:checked') || {}).value });
  }

  /** Render the faces of a "live tile". */
  function liveFaces(faces) {
    return `<span class="tile-live">${faces.map((f, k) => `<span class="face${k ? '' : ' on'}">${f}</span>`).join('')}</span>`;
  }

  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  window.UI = { $, $$, esc, inkFor, plural, PALETTE, SIZE_LABEL, route, go, enc, openModal, confirmModal, toast, tileFormFields, wireTileForm, liveFaces, download };
})();
