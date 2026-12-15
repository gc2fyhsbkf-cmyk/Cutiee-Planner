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
  /* ---------- a tile's own text style ---------- */
  const TX_DEFAULT = { custom: false, font: 'system', size: 100, bold: false, italic: false, underline: false, color: '' };
  const q = (stack) => String(stack).replace(/"/g, "'");
  function textFields(t) {
    const v = Object.assign({}, TX_DEFAULT, t || {});
    const FONTS = window.UI.FONTS || [];
    if (window.UI.loadFonts) window.UI.loadFonts(FONTS.map((f) => f[0]));
    return `
      <details class="field tx-fields" ${v.custom ? 'open' : ''}>
        <summary>Text on this tile <i>${v.custom ? '(its own style)' : '(same as the rest of the app)'}</i></summary>
        <label class="check"><input type="checkbox" name="tx_custom" ${v.custom ? 'checked' : ''}> Give this one its own font, size and colour</label>
        <div class="tx-controls" ${v.custom ? '' : 'hidden'}>
          <div class="font-grid">${FONTS.map(([k, name, stack]) => `<button type="button" class="font-btn ${k === v.font ? 'on' : ''}" data-tx-font="${k}" style="font-family:${q(stack)}"><b>Aa</b><small>${name}</small></button>`).join('')}</div>
          <div class="size-row"><span>Size</span>
            <button type="button" class="icon-btn" data-tx-step="-10" aria-label="Smaller">A−</button>
            <input type="range" name="tx_size" min="60" max="200" step="5" value="${v.size}" aria-label="Text size">
            <button type="button" class="icon-btn" data-tx-step="10" aria-label="Bigger">A+</button>
            <output>${v.size}%</output></div>
          <div class="style-row">
            <button type="button" class="style-btn ${v.bold ? 'on' : ''}" data-tx-toggle="bold" title="Bold"><b>B</b></button>
            <button type="button" class="style-btn ${v.italic ? 'on' : ''}" data-tx-toggle="italic" title="Italic"><i>I</i></button>
            <button type="button" class="style-btn ${v.underline ? 'on' : ''}" data-tx-toggle="underline" title="Underline"><u>U</u></button>
            <button type="button" class="style-btn colour" data-tx-color style="--sw:${v.color || 'transparent'}"><i></i><span>${v.color ? 'Text colour' : 'Text colour: auto'}</span></button>
            <button type="button" class="link" data-tx-auto ${v.color ? '' : 'hidden'}>auto</button>
          </div>
        </div>
        <input type="hidden" name="tx_state" value='${esc(JSON.stringify(v))}'>
      </details>`;
  }
  /** Inline style + classes that give a tile (and its page heading) its own text look. */
  function tileText(t) {
    if (!t || !t.custom) return { style: '', cls: '', hero: '' };
    const stack = q(window.UI.fontStack ? window.UI.fontStack(t.font) : 'inherit');
    if (window.UI.loadFonts) window.UI.loadFonts([t.font]);
    const sc = t.size / 100;
    return {
      style: `--f-tile:${stack};--s-tile:${sc};` + (t.color ? `--tile-ink:${t.color};--c-tile:${t.color};` : ''),
      cls: ' tx-own' + (t.bold ? ' tx-bold' : '') + (t.italic ? ' tx-italic' : '') + (t.underline ? ' tx-under' : ''),
      hero: `--f-head:${stack};--s-head:${sc};font-weight:${t.bold ? 700 : 300};font-style:${t.italic ? 'italic' : 'normal'};text-decoration:${t.underline ? 'underline' : 'none'};` + (t.color ? `color:${t.color};` : '')
    };
  }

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
          ${textFields(r.text)}
        </div>
        <div class="preview-wrap"><span class="muted small">Preview</span><div class="tile preview"><span class="tile-icon"></span><span class="tile-live"><span class="face on"><strong>Example line</strong><span>smaller detail text</span></span></span><span class="tile-name"></span></div></div>
      </div>`;
  }
  function wireTileForm(form) {
    const F = (n) => form.elements.namedItem(n);
    const preview = $('.preview', form);
    let tx = JSON.parse(F('tx_state').value);
    const readText = () => (tx.custom ? Object.assign({}, tx) : null);
    const sync = () => {
      const c = F('color').value;
      const look = tileText(readText());
      preview.setAttribute('style', look.style);
      preview.style.setProperty('--tile', c);
      if (!(tx.custom && tx.color)) preview.style.setProperty('--tile-ink', inkFor(c));
      preview.className = 'tile preview size-' + (form.querySelector('[name=size]:checked') || {}).value + look.cls;
      $('.tx-fields summary i', form).textContent = tx.custom ? '(its own style)' : '(same as the rest of the app)';
      $$('[data-tx-font]', form).forEach((b) => b.classList.toggle('on', b.dataset.txFont === tx.font));
      ['bold', 'italic', 'underline'].forEach((k) => $(`[data-tx-toggle=${k}]`, form).classList.toggle('on', !!tx[k]));
      $('[data-tx-color]', form).style.setProperty('--sw', tx.color || 'transparent');
      $('[data-tx-color] span', form).textContent = tx.color ? 'Text colour' : 'Text colour: auto';
      $('[data-tx-auto]', form).hidden = !tx.color;
      F('tx_size').value = tx.size;
      $('.tx-fields output', form).textContent = tx.size + '%';
      $('.tile-name', preview).textContent = F('name').value || 'Name';
      $('.tile-icon', preview).textContent = F('icon').value;
    };
    F('tx_custom').addEventListener('change', (e) => { tx.custom = e.target.checked; $('.tx-controls', form).hidden = !tx.custom; sync(); });
    F('tx_size').addEventListener('input', (e) => { tx.size = Number(e.target.value); sync(); });
    form.addEventListener('click', (e) => {
      const f = e.target.closest('[data-tx-font]');
      if (f) { tx.font = f.dataset.txFont; sync(); return; }
      const st = e.target.closest('[data-tx-step]');
      if (st) { tx.size = Math.max(60, Math.min(200, tx.size + Number(st.dataset.txStep))); sync(); return; }
      const tg = e.target.closest('[data-tx-toggle]');
      if (tg) { tx[tg.dataset.txToggle] = !tx[tg.dataset.txToggle]; sync(); return; }
      if (e.target.closest('[data-tx-auto]')) { tx.color = ''; sync(); return; }
      if (e.target.closest('[data-tx-color]')) { window.UI.pickColor(tx.color || inkFor(F('color').value), (c) => { tx.color = c; sync(); }, { title: 'Text colour for this tile' }); return; }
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
    return () => ({ name: F('name').value.trim(), color: F('color').value, icon: F('icon').value, size: (form.querySelector('[name=size]:checked') || {}).value, text: readText() });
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

  window.UI = { tileText, $, $$, esc, inkFor, plural, PALETTE, SIZE_LABEL, route, go, enc, openModal, confirmModal, toast, tileFormFields, wireTileForm, liveFaces, download };
})();
