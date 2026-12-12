/*
 * Appearance: every app colour and menu emoji is adjustable.
 * Adds to window.UI: look(), icon(), applyLook(), pickColor(), pickEmoji(), LOOK_SLOTS, ICON_SLOTS, PRESETS.
 */
(function () {
  'use strict';
  const S = window.ChoreStore;
  const UI = window.UI;
  const { $, $$, esc, inkFor, PALETTE } = UI;
  const HEX = /^#[0-9a-f]{6}$/i;

  /* ---------- colour maths ---------- */
  const hex2rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgb2hex = (r, g, b) => '#' + [r, g, b].map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); };
  const lum = (h) => { const [r, g, b] = hex2rgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
  function rgb2hsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(h * 60 + 360) % 360, max ? d / max : 0, max];
  }
  function hsv2hex(h, s, v) {
    const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return rgb2hex(f(5) * 255, f(3) * 255, f(1) * 255);
  }

  /* ---------- the adjustable bits ---------- */
  const LOOK_SLOTS = [
    ['bg', 'Background'], ['card', 'Cards & panels'], ['side', 'Side menu'], ['accent', 'Buttons'],
    ['home', 'Home button'], ['chores', 'Chores'], ['groceries', 'Groceries'],
    ['list', 'Shopping list tile'], ['due', 'Due list tile'], ['setTile', 'Meals tile']
  ];
  const ICON_SLOTS = [
    ['home', 'Home'], ['chores', 'Chores'], ['groceries', 'Groceries'], ['settings', 'Settings'],
    ['rooms', 'Rooms'], ['due', 'Due list'], ['history', 'History'],
    ['storage', 'Storage'], ['list', 'Shopping list'], ['meals', 'Meals'], ['spend', 'Spending'], ['receipt', 'Scan receipt'], ['memory', 'Item memory']
  ];
  const LOOK_DEFAULT = { bg: '#fbf7ee', card: '#fffdf8', side: '#a8bf9a', accent: '#6f8f63', home: '#d8cea3', chores: '#a8bf9a', groceries: '#f2b2c2', list: '#b3e2da', due: '#d8cea3', setTile: '#e3c6b4' };
  const ICON_DEFAULT = { home: '🏠', chores: '🧹', groceries: '🧺', settings: '⚙️', rooms: '🚪', due: '⏰', history: '📜', storage: '🗄️', list: '🛒', meals: '🍝', spend: '💷', receipt: '🧾', memory: '🧠' };
  const PRESETS = {
    'Sage & cream': LOOK_DEFAULT,
    'Blush': { bg: '#fdf4f3', card: '#fffafa', side: '#f2b2c2', accent: '#b9636e', home: '#fbd8c3', chores: '#f0c3c8', groceries: '#a8bf9a', list: '#bcdbef', due: '#f3d5c3', setTile: '#e3c6b4' },
    'Aqua & sky': { bg: '#f3f9f8', card: '#ffffff', side: '#b3e2da', accent: '#4a8a82', home: '#f6ecd0', chores: '#b3e2da', groceries: '#bcdbef', list: '#f2b2c2', due: '#d8cea3', setTile: '#e3c6b4' },
    'Khaki & olive': { bg: '#f7f4e8', card: '#fffdf6', side: '#bac291', accent: '#767d47', home: '#d8cea3', chores: '#bac291', groceries: '#e3c6b4', list: '#b3e2da', due: '#f6ecd0', setTile: '#f3d5c3' },
    'Nude & rouge': { bg: '#faf5f1', card: '#fffcf9', side: '#e3c6b4', accent: '#b0646d', home: '#f6ecd0', chores: '#e09ea6', groceries: '#f3d5c3', list: '#bac291', due: '#fbd8c3', setTile: '#d8cea3' },
    'Olive night (dark)': { bg: '#22261d', card: '#2d3326', side: '#171a13', accent: '#a8bf9a', home: '#d8cea3', chores: '#a8bf9a', groceries: '#f2b2c2', list: '#b3e2da', due: '#d8cea3', setTile: '#e3c6b4' }
  };

  function look() {
    const s = S.state.settings;
    const base = s.theme === 'olive' && !(s.look && s.look.bg) ? PRESETS['Olive night (dark)'] : LOOK_DEFAULT;
    const out = Object.assign({}, base);
    Object.entries(s.look || {}).forEach(([k, v]) => { if (HEX.test(v) && k in out) out[k] = v; });
    return out;
  }
  function icon(key) {
    const v = (S.state.settings.icons || {})[key];
    return typeof v === 'string' ? v : ICON_DEFAULT[key] || '';
  }

  /** Turn the chosen colours into CSS variables (text colours are worked out automatically). */
  function applyLook() {
    const L = look();
    const dark = lum(L.bg) < 0.45;
    const ink = dark ? '#eef0e4' : '#33372b';
    const st = document.body.style;
    const set = (k, v) => st.setProperty(k, v);
    set('--bg', L.bg); set('--bg-2', mix(L.bg, dark ? '#ffffff' : '#6b5a2a', dark ? 0.06 : 0.07));
    set('--card', L.card); set('--line', mix(L.card, ink, 0.13));
    set('--ink', ink); set('--muted', mix(ink, L.bg, 0.42));
    set('--side', L.side); set('--side-2', mix(L.side, '#000000', 0.07)); set('--side-ink', inkFor(L.side) === '#ffffff' ? '#f4f6ee' : '#25321f');
    set('--accent', L.accent); set('--accent-ink', inkFor(L.accent));
    ['home', 'chores', 'groceries', 'list', 'due', 'setTile'].forEach((k) => { set('--c-' + k, L[k]); set('--c-' + k + '-ink', inkFor(L[k])); });
    document.body.classList.toggle('dark', dark);
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.setAttribute('content', L.bg);
  }

  /* ---------- the "super picker": palette + colour chart + shades + hex ---------- */
  function overlay(html) {
    const root = $('#picker-root');
    root.innerHTML = `<div class="picker-backdrop">${html}</div>`;
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } };
    function close() { root.innerHTML = ''; window.removeEventListener('keydown', onKey, true); }
    window.addEventListener('keydown', onKey, true);
    $('.picker-backdrop', root).addEventListener('mousedown', (e) => { if (e.target.classList.contains('picker-backdrop')) close(); });
    return { root, close };
  }

  function pickColor(current, onPick, opts) {
    opts = opts || {};
    const start = HEX.test(current) ? current : '#a8bf9a';
    let [h, s, v] = rgb2hsv(...hex2rgb(start));
    const recent = (S.state.settings.recentColors || []).filter((c) => HEX.test(c));
    const { root, close } = overlay(`
      <div class="picker" role="dialog" aria-label="Pick a colour">
        <h3>${esc(opts.title || 'Pick a colour')}</h3>
        <div class="pk-sec"><span>Palette</span>
          <div class="pk-swatches">${PALETTE.map(([n, c]) => `<button type="button" class="pk-sw" data-c="${c}" style="--c:${c};--ci:${inkFor(c)}" title="${n}"><small>${n.replace('Pastel ', '').replace(' green', '')}</small></button>`).join('')}</div>
        </div>
        <div class="pk-sec"><span>Colour chart: drag to pick any colour</span>
          <div class="pk-sv"><i class="pk-dot"></i></div>
          <div class="pk-hue"><i class="pk-hdot"></i></div>
        </div>
        <div class="pk-sec"><span>Lighter ← shades → darker</span><div class="pk-shades"></div></div>
        ${recent.length ? `<div class="pk-sec"><span>Recently used</span><div class="pk-recent">${recent.map((c) => `<button type="button" class="pk-mini" data-c="${c}" style="--c:${c}" title="${c}"></button>`).join('')}</div></div>` : ''}
        <div class="pk-bottom">
          <span class="pk-preview"><span class="pk-was" style="background:${start}" title="Before"></span><span class="pk-now"></span></span>
          <input class="pk-hex" maxlength="7" spellcheck="false" aria-label="Hex colour">
        </div>
        <div class="pk-actions"><button type="button" class="btn" data-cancel>Cancel</button><button type="button" class="btn primary" data-use>Use colour</button></div>
      </div>`);
    const P = $('.picker', root);
    const sv = $('.pk-sv', P), hue = $('.pk-hue', P), hex = $('.pk-hex', P);
    const cur = () => hsv2hex(h, s, v);
    function update(fromHex) {
      const c = cur();
      sv.style.background = `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${h}, 100%, 50%))`;
      $('.pk-dot', P).style.cssText = `left:${s * 100}%;top:${(1 - v) * 100}%;background:${c}`;
      $('.pk-hdot', P).style.left = (h / 360) * 100 + '%';
      $('.pk-now', P).style.background = c;
      if (!fromHex) hex.value = c;
      const shades = [0.8, 0.6, 0.4, 0.2].map((t) => mix(c, '#ffffff', t)).concat([c], [0.15, 0.3, 0.45, 0.6].map((t) => mix(c, '#000000', t)));
      $('.pk-shades', P).innerHTML = shades.map((x) => `<button type="button" class="pk-mini ${x === c ? 'on' : ''}" data-c="${x}" style="--c:${x}" title="${x}"></button>`).join('');
      $$('.pk-sw', P).forEach((b) => b.classList.toggle('on', b.dataset.c === c));
      if (opts.onPreview) opts.onPreview(c);
    }
    function setHex(c, fromHex) { const hsv = rgb2hsv(...hex2rgb(c)); if (hsv[1] > 0) h = hsv[0]; s = hsv[1]; v = hsv[2]; update(fromHex); }
    function drag(el, fn) {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        const move = (ev) => { const r = el.getBoundingClientRect(); fn(Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height))); update(); };
        move(e);
        el.onpointermove = (ev) => { if (el.hasPointerCapture(ev.pointerId)) move(ev); };
        el.onpointerup = () => { el.onpointermove = null; };
      });
    }
    drag(sv, (x, y) => { s = x; v = 1 - y; });
    drag(hue, (x) => { h = x * 359.9; });
    hex.addEventListener('input', () => { let t = hex.value.trim(); if (!t.startsWith('#')) t = '#' + t; if (HEX.test(t)) setHex(t.toLowerCase(), true); });
    P.addEventListener('click', (e) => {
      const b = e.target.closest('[data-c]');
      if (b) setHex(b.dataset.c);
      if (e.target.closest('[data-cancel]')) { if (opts.onPreview) opts.onPreview(start); close(); }
      if (e.target.closest('[data-use]')) {
        const c = cur();
        const rec = [c].concat((S.state.settings.recentColors || []).filter((x) => x !== c)).slice(0, 10);
        S.state.settings.recentColors = rec;
        close();
        onPick(c);
        S.save();
      }
    });
    update();
  }

  /* ---------- emoji picker ---------- */
  const EMOJI = {
    'Home & cute': '🏠🏡🏘️🛖🪴🌿🌱🍃🌸🌷🌼🌻💐🌈☀️🌙⭐✨💫💖💗💕🤍🩷💚🩵💜🤎🫶🎀🦋🐝🧸',
    'Cleaning': '🧹🧺🧽🧼🫧🪣🧴🧻🚿🛁🚽🪥🧤🗑️♻️🪟🛏️🛋️🪑🚪🖼️💡🔌🪞👕🧦',
    'Food': '🛒🥛🧀🥚🍞🥐🥦🥕🍅🥑🍎🍌🍓🍇🍋🍗🥩🐟🍝🍚🥫🍫🍪🍿🧃☕🫖🍷🍺🧊❄️🍳🥗🍕🧁',
    'Things': '⏰⏳📅🗓️📋📝✅📌🔔⚙️🛠️🔧🧠📦🗄️🏷️💼🎁🎈🐾🐶🐱👶🍼🚗🚲💻📱🎮📚🎵📜🗂️'
  };
  const splitEmoji = (str) => str.match(/\p{Extended_Pictographic}️?(‍\p{Extended_Pictographic}️?)*/gu) || [];

  function pickEmoji(current, onPick, opts) {
    opts = opts || {};
    const { root, close } = overlay(`
      <div class="picker emoji-picker" role="dialog" aria-label="Pick an emoji">
        <h3>${esc(opts.title || 'Pick an emoji')}</h3>
        <div class="pk-bottom top">
          <span class="pk-big">${esc(current || '∅')}</span>
          <input class="pk-type" maxlength="8" placeholder="or type / paste any emoji" value="${esc(current || '')}" aria-label="Type an emoji">
          ${opts.allowNone === false ? '' : '<button type="button" class="btn" data-e="">None</button>'}
        </div>
        ${Object.entries(EMOJI).map(([name, str]) => `
          <div class="pk-sec"><span>${name}</span>
            <div class="pk-emojis">${splitEmoji(str).map((e) => `<button type="button" class="pk-emo ${e === current ? 'on' : ''}" data-e="${e}">${e}</button>`).join('')}</div></div>`).join('')}
        <div class="pk-actions"><button type="button" class="btn" data-cancel>Cancel</button><button type="button" class="btn primary" data-use>Use typed</button></div>
      </div>`);
    const P = $('.picker', root);
    const done = (e) => { close(); onPick(e); };
    P.addEventListener('click', (e) => {
      const b = e.target.closest('[data-e]');
      if (b) done(b.dataset.e);
      if (e.target.closest('[data-cancel]')) close();
      if (e.target.closest('[data-use]')) done($('.pk-type', P).value.trim().slice(0, 8));
    });
    $('.pk-type', P).addEventListener('input', (e) => { $('.pk-big', P).textContent = e.target.value || '∅'; });
    $('.pk-type', P).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); done(e.target.value.trim().slice(0, 8)); } });
  }

  Object.assign(UI, { look, icon, applyLook, pickColor, pickEmoji, LOOK_SLOTS, ICON_SLOTS, LOOK_DEFAULT, ICON_DEFAULT, PRESETS, mix, lum });
})();
