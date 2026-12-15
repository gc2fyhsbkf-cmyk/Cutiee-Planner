/* Groceries section: storage places, stock, item memory, shopping list. Exposes window.Groceries. */
(function () {
  'use strict';
  const D = window.ChoreDates;
  const S = window.ChoreStore;
  const G = window.Grocery;
  const { $, $$, esc, inkFor, plural, go, enc, openModal, confirmModal, toast, tileFormFields, wireTileForm, liveFaces, download } = window.UI;

  const ICONS = ['', '🧊', '❄️', '🥫', '🍫', '🍞', '🥕', '🍷', '🧻', '🧴', '🐾', '👶', '🍼', '🫙', '🧺', '🌿'];
  const KIND_LABEL = { fridge: '🧊 Fridge', freezer: '❄️ Freezer', cupboard: '🗄️ Cupboard / shelf' };
  const g = () => G.data;

  function summary() {
    return { places: g().places.length, stock: g().stock.length, soon: G.useSoon().length, list: g().list.length, suggest: G.suggestions().length };
  }
  function sidebar() {
    const s = summary();
    return {
      stats: [[s.soon, 'use soon', 'warn', 'groceries'], [s.suggest, 'to restock', '', 'groceries/list'], [s.list, 'on list', '', 'groceries/list']],
      nav: [['groceries', window.UI.icon('storage'), 'Storage'], ['groceries/list', window.UI.icon('list'), 'Shopping list'], ['groceries/meals', window.UI.icon('meals'), 'Meals'], ['groceries/spend', window.UI.icon('spend'), 'Spending'], ['groceries/items', window.UI.icon('memory'), 'Item memory']],
      quick: [['scan-receipt', window.UI.icon('receipt') + ' Scan a receipt'], ['add-stock', '＋ Add groceries'], ['add-list', '＋ Add to list'], ['add-place', '＋ Add storage']]
    };
  }

  function render(r, view, ctx) {
    if (r.sub === 'place') return viewPlace(r.id, view, ctx);
    if (r.sub === 'list') return viewList(view, ctx);
    if (r.sub === 'items') return viewItems(view, ctx);
    if (r.sub === 'meals') return window.Meals.render(view, ctx);
    if (r.sub === 'spend') return window.Spending.render(view, ctx);
    return viewHome(view, ctx);
  }

  /* ---------------- home: storage tiles ---------------- */
  function viewHome(view, ctx) {
    ctx.title('Groceries', 'What we have, and what we need', g().places.length > 0);
    if (!g().places.length) {
      view.innerHTML = `
        <div class="empty">
          <div class="empty-tiles" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
          <h2>Where do you keep food?</h2>
          <p>Add your storage spaces (fridge, freezer, pantry, snacks drawer…). Each becomes a tile, and inside it you add what you've got.</p>
          <div class="row">
            <button class="btn primary" data-action="add-place">＋ Add storage</button>
            <button class="btn" data-action="sample-groceries">Try a sample kitchen</button>
          </div>
        </div>`;
      return;
    }
    const m = ctx.matches;
    const places = g().places.filter((p) => m(p.name) || G.inPlace(p.id).some((row) => m(row.item.name)));
    const sug = G.suggestions();
    const listFaces = [`<strong>${plural(g().list.length, 'item')} on the list</strong><span>Tap to build &amp; share it</span>`]
      .concat(sug.slice(0, 3).map((x) => `<strong>${esc(x.item.emoji)} ${esc(x.item.name)}?</strong><span>${esc(x.reason)}</span>`));
    view.innerHTML = `
      <div class="tiles" data-reorder="place">
        ${ctx.filter ? '' : `
        <button class="tile size-wide tile-list" data-go="groceries/list" style="--tile:var(--c-list);--tile-ink:var(--c-list-ink);--i:0">
          <span class="tile-icon">${esc(window.UI.icon('list'))}</span>${sug.length ? `<span class="tile-badge warn" title="Suggestions">${sug.length}</span>` : ''}
          ${liveFaces(listFaces)}<span class="tile-name">Shopping list</span>
        </button>`}
        ${places.map((p, i) => placeTile(p, i + 1)).join('')}
        ${ctx.filter ? '' : `<button class="tile tile-add size-medium" data-action="add-place" style="--i:${places.length + 1}"><span class="plus">＋</span><span class="tile-name">Add storage</span></button>`}
      </div>
      ${ctx.filter && !places.length ? '<p class="muted pad">Nothing matches that search.</p>' : ''}`;
  }

  function placeTile(p, i) {
    const rows = G.inPlace(p.id);
    const soon = rows.filter((r) => { const e = G.expiryInfo(r.expiry); return e && e.state !== 'ok'; });
    const low = rows.filter((r) => r.qty <= r.item.lowAt);
    const faces = [];
    soon.slice(0, 3).forEach((r) => faces.push(`<strong>${esc(r.item.emoji)} ${esc(r.item.name)}</strong><span>${esc(G.expiryInfo(r.expiry).label)}</span>`));
    low.filter((r) => !soon.includes(r)).slice(0, 2).forEach((r) => faces.push(`<strong>${esc(r.item.emoji)} ${esc(r.item.name)}</strong><span>Running low · ${esc(G.fmtAmount(r.item.unit, r.qty))}</span>`));
    if (!faces.length) faces.push(rows.length ? `<strong>${plural(rows.length, 'item')}</strong><span>All looking good</span>` : '<strong>Empty</strong><span>Tap to add groceries</span>');
    const tx = window.UI.tileText(p.text);
    const badge = soon.length ? `<span class="tile-badge warn" title="Use soon">${soon.length}</span>` : rows.length ? `<span class="tile-badge ok" title="Items">${rows.length}</span>` : '';
    return `
      <button class="tile size-${p.size}${tx.cls}" data-go="groceries/place/${enc(p.id)}" data-id="${esc(p.id)}" draggable="true"
        style="--tile:${p.color};--tile-ink:${inkFor(p.color)};--i:${i};${tx.style}" aria-label="${esc(`${p.name}: ${rows.length} items`)}">
        <span class="tile-icon">${esc(p.icon)}</span>${badge}${liveFaces(faces)}
        <span class="tile-name">${esc(p.name)}</span>
      </button>`;
  }

  /* ---------------- a storage place ---------------- */
  function viewPlace(id, view, ctx) {
    const p = G.getPlace(id);
    if (!p) { go('groceries'); return; }
    ctx.title('Groceries', KIND_LABEL[p.kind], true);
    const rows = G.inPlace(id).filter((r) => ctx.matches(r.item.name));
    const used = G.usedUp(id).filter((it) => ctx.matches(it.name));
    const soon = rows.filter((r) => { const e = G.expiryInfo(r.expiry); return e && e.state !== 'ok'; }).length;
    view.innerHTML = `
      <section class="room-hero" style="--tile:${p.color};--tile-ink:${inkFor(p.color)}">
        <button class="back" data-go="groceries" aria-label="Back to storage">←</button>
        <div class="hero-icon">${esc(p.icon)}</div>
        <div class="hero-text">
          <h2 style="${window.UI.tileText(p.text).hero}">${esc(p.name)}</h2>
          <p>${plural(rows.length, 'item')} in stock${soon ? ` · <b>${soon} to use soon</b>` : ''}</p>
          <p class="small">Tap − to use a portion, ＋ to add another pack, or tap an item for more.</p>
        </div>
        <div class="hero-actions">
          <button class="btn on-tile" data-action="add-stock" data-id="${esc(id)}">＋ Add groceries</button>
          <button class="btn on-tile" data-go="groceries/list">${esc(window.UI.icon('list'))} Shopping list</button>
          <button class="btn on-tile ghost" data-action="edit-place" data-id="${esc(id)}">✎ Storage settings</button>
        </div>
      </section>
      <section class="stock">
        ${rows.length ? rows.map((r) => stockRow(r, id)).join('') : `
          <div class="empty small"><p>Nothing in ${esc(p.name)} yet.</p>
          <button class="btn primary" data-action="add-stock" data-id="${esc(id)}">＋ Add groceries</button></div>`}
      </section>
      ${used.length ? `
        <h3 class="group-title">Used up <span>remembered for next time</span></h3>
        <section class="used">${used.map((it) => `
          <div class="used-row">
            <span>${esc(it.emoji)} ${esc(it.name)}</span>
            <small class="muted">finished · last bought ${esc(D.ago(new Date(it.lastStockedAt)))}</small>
            <button class="qbtn" data-action="restock" data-id="${esc(it.id)}" data-place="${esc(id)}">＋ Got more</button>
            <button class="qbtn" data-action="to-list" data-id="${esc(it.id)}">🛒 To list</button>
          </div>`).join('')}</section>` : ''}`;
  }

  function stockRow(r, placeId) {
    const it = r.item;
    const e = G.expiryInfo(r.expiry);
    const low = r.qty <= it.lowAt;
    const fill = Math.min(1, r.qty / it.packSize);
    const portion = Math.min(it.portion, r.qty);
    const ids = `data-id="${esc(it.id)}" data-place="${esc(placeId)}"`;
    return `
      <article class="stock-row ${e ? 'ex-' + e.state : ''} ${low ? 'is-low' : ''}">
        <button class="stock-emoji" data-action="item-in-place" ${ids} aria-label="More for ${esc(it.name)}">${esc(it.emoji)}</button>
        <div class="stock-main" data-action="item-in-place" ${ids}>
          <h3>${esc(it.name)} ${low ? '<span class="tag">low</span>' : ''}</h3>
          <div class="meter" title="Of one ${esc(it.packName || 'pack')}"><i style="width:${Math.round(fill * 100)}%"></i></div>
          <p class="stock-meta">${esc(G.fmtQty(it, r.qty))}${e ? ` · <span class="exp">${esc(e.label)}</span>` : ''}</p>
        </div>
        <div class="stock-actions">
          <button class="qbtn use" data-action="use" ${ids} data-amt="${portion}" title="Use one portion">− ${esc(G.fmtAmount(it.unit, portion))}</button>
          <button class="qbtn" data-action="restock" ${ids} title="Add another ${esc(G.packLabel(it))}">＋ ${esc(it.packName || (it.unit === 'pcs' ? '1' : 'pack'))}</button>
          <button class="qbtn icon" data-action="to-list" data-id="${esc(it.id)}" title="Add to shopping list">🛒</button>
        </div>
      </article>`;
  }

  /* ---------------- item memory ---------------- */
  function viewItems(view, ctx) {
    ctx.title('Item memory', 'Everything the app has learned about your groceries', true);
    const items = g().items.filter((i) => ctx.matches(i.name)).sort((a, b) => a.name.localeCompare(b.name));
    if (!g().items.length) { view.innerHTML = '<div class="empty small"><p>Nothing remembered yet. Anything you add to storage or the shopping list is remembered here: its pack size, portion, usual place and how long it keeps.</p></div>'; return; }
    view.innerHTML = `
      <p class="muted">The app remembers every item you've added, even when you've run out. Tap one to change its pack size, portion, how long it keeps, or where it lives.</p>
      <div class="memory">${items.map((it) => {
        const p = G.getPlace(it.placeId);
        const total = G.total(it.id);
        const every = G.buyEvery(it);
        return `
          <button class="mem" data-action="edit-item" data-id="${esc(it.id)}" style="--tile:${p ? p.color : '#e8e1cc'}">
            <span class="mem-emoji">${esc(it.emoji)}</span>
            <span class="mem-main"><b>${esc(it.name)}</b>
              <small>${esc(G.packLabel(it))} · uses ${esc(G.fmtAmount(it.unit, it.portion))} · ${it.shelfLife == null ? 'no expiry tracked' : `keeps ~${it.shelfLife} days`}</small>
              <small>${p ? esc(p.name) : 'No usual place'} · ${total ? `${esc(G.fmtAmount(it.unit, total))} in stock` : 'none in stock'}${every ? ` · bought every ~${every} days` : ''}${it.noSuggest ? ' · not suggested' : ''}</small>
            </span>
          </button>`;
      }).join('')}</div>`;
  }

  /* ---------------- shopping list ---------------- */
  function viewList(view, ctx) {
    ctx.title('Shopping list', 'Build it, share it, tick it off', false);
    const sug = G.suggestions();
    const groups = G.listGroups();
    const count = g().list.length;
    const checked = g().list.filter((l) => l.checked).length;
    view.innerHTML = `
      <div class="list-layout">
        <section class="panel list-panel">
          <form class="list-add" id="list-add" autocomplete="off">
            <input name="name" list="mem-items" placeholder="Add an item… e.g. milk" aria-label="Item" required>
            <input name="qty" type="number" min="1" step="1" value="1" aria-label="How many">
            <button class="btn primary" type="submit">Add</button>
          </form>
          ${memDatalist()}
          ${count ? groups.map((grp) => `
            <h4 class="list-group" style="--c:${grp.color}">${esc(grp.name)}</h4>
            <ul class="shop">${grp.rows.map(({ l, item }) => `
              <li class="${l.checked ? 'done' : ''}">
                <label><input type="checkbox" data-action="tick" data-id="${esc(l.id)}" ${l.checked ? 'checked' : ''}>
                  <span>${item ? esc(item.emoji) + ' ' : ''}${esc(G.listName(l))}${l.note ? ` <small class="muted">${esc(l.note)}</small>` : ''}</span></label>
                <span class="shop-qty">
                  <button type="button" class="icon-btn" data-action="list-qty" data-id="${esc(l.id)}" data-d="-1" aria-label="Fewer">−</button>
                  <b>${l.qty}</b>${item && item.packName ? ` <small>${esc(item.packName)}${l.qty === 1 ? '' : 's'}</small>` : ''}
                  <button type="button" class="icon-btn" data-action="list-qty" data-id="${esc(l.id)}" data-d="1" aria-label="More">＋</button>
                </span>
                <button type="button" class="icon-btn" data-action="list-remove" data-id="${esc(l.id)}" aria-label="Remove">✕</button>
              </li>`).join('')}</ul>`).join('') : '<p class="muted pad">The list is empty. Add things above, or take some suggestions.</p>'}
          ${count ? `
            <div class="row list-actions">
              <button class="btn primary" data-action="share-list">📤 Share as image</button>
              <button class="btn" data-action="copy-list">Copy as text</button>
              ${checked ? `<button class="btn" data-action="put-away" title="Adds ticked items to stock in their usual place">🧺 Put ticked away (${checked})</button>
              <button class="btn" data-action="clear-ticked">Remove ticked</button>` : ''}
              <button class="btn danger ghost" data-action="clear-list">Clear list</button>
            </div>` : ''}
        </section>
        <aside class="panel suggest">
          <h3>Suggestions</h3>
          ${sug.length ? sug.map((x) => `
            <div class="sug">
              <span class="sug-emoji">${esc(x.item.emoji)}</span>
              <div class="sug-main"><b>${esc(x.item.name)}</b><small>${esc(x.reason)}</small></div>
              <div class="sug-actions">
                <button class="qbtn use" data-action="sug-add" data-id="${esc(x.item.id)}">＋ Add</button>
                <button class="qbtn" data-action="sug-snooze" data-id="${esc(x.item.id)}" title="Hide for a week">Not this week</button>
                <button class="icon-btn" data-action="sug-never" data-id="${esc(x.item.id)}" title="Never suggest this">✕</button>
              </div>
            </div>`).join('') : '<p class="muted">Nothing to suggest right now. When things run low or run out, they show up here.</p>'}
        </aside>
      </div>`;
    $('#list-add', view).addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      const name = f.elements.namedItem('name').value.trim();
      if (!name) return;
      G.addToList({ name, qty: f.qty.value });
      toast(`${name} added`);
      setTimeout(() => { const i = $('#list-add input[name=name]'); if (i) i.focus(); }, 0);
    });
  }

  function memDatalist() {
    return `<datalist id="mem-items">${g().items.map((i) => `<option value="${esc(i.name)}">`).join('')}</datalist>`;
  }

  /* ---------------- list → text / image ---------------- */
  function listText() {
    const lines = [`🛒 Shopping list · ${new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}`];
    G.listGroups().forEach((grp) => {
      lines.push('', grp.name.toUpperCase());
      grp.rows.forEach(({ l, item }) => lines.push(`${l.checked ? '☑' : '☐'} ${G.listName(l)}${l.qty !== 1 || (item && item.packName) ? ` × ${l.qty}${item && item.packName ? ' ' + item.packName + (l.qty === 1 ? '' : 's') : ''}` : ''}${l.note ? ` (${l.note})` : ''}`));
    });
    return lines.join('\n');
  }

  function listCanvas() {
    const groups = G.listGroups();
    const W = 1080, pad = 70, rowH = 76, groupH = 92, headH = 250, footH = 110;
    const rows = groups.reduce((a, grp) => a + grp.rows.length, 0);
    const notes = groups.reduce((a, grp) => a + grp.rows.filter((r) => r.l.note).length, 0);
    const H = headH + groups.length * groupH + rows * rowH + notes * 30 + footH;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    const font = (w, s) => `${w} ${s}px "Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif`;
    x.fillStyle = '#fbf7ee'; x.fillRect(0, 0, W, H);
    const LK = window.UI.look();
    x.fillStyle = LK.groceries; x.fillRect(0, 0, W, headH - 40);
    // header tiles
    [LK.chores, LK.list, LK.home, LK.due].forEach((col, i) => { x.fillStyle = col; x.fillRect(W - pad - 150 + (i % 2) * 78, 44 + Math.floor(i / 2) * 78, 70, 70); });
    x.fillStyle = inkFor(LK.groceries); x.font = font(300, 84); x.fillText('Shopping list', pad, 128);
    x.font = font(400, 34);
    x.fillText(`${S.state.settings.householdName || 'Our Home'} · ${new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}`, pad, 180);
    let y = headH;
    groups.forEach((grp) => {
      x.fillStyle = grp.color; x.fillRect(pad, y + 28, 14, 40);
      x.fillStyle = '#7a7a63'; x.font = font(600, 30); x.fillText(grp.name.toUpperCase(), pad + 30, y + 60);
      y += groupH;
      grp.rows.forEach(({ l, item }) => {
        x.strokeStyle = '#6f8f63'; x.lineWidth = 4; x.strokeRect(pad + 2, y + 12, 40, 40);
        if (l.checked) { x.fillStyle = '#6f8f63'; x.fillRect(pad + 2, y + 12, 40, 40); }
        x.fillStyle = l.checked ? '#a3a38c' : '#33372b'; x.font = font(400, 44);
        const label = `${item ? item.emoji + ' ' : ''}${G.listName(l)}`;
        x.fillText(label, pad + 70, y + 48);
        if (l.checked) { const w = x.measureText(label).width; x.fillRect(pad + 70, y + 32, w, 3); }
        const q = `${l.qty}${item && item.packName ? ' ' + item.packName + (l.qty === 1 ? '' : 's') : l.qty !== 1 ? '×' : ''}`;
        if (q !== '1') { x.font = font(400, 36); x.fillStyle = '#7a7a63'; x.textAlign = 'right'; x.fillText(q, W - pad, y + 46); x.textAlign = 'left'; }
        if (l.note) { x.font = font(400, 28); x.fillStyle = '#9a9a82'; x.fillText(l.note, pad + 70, y + 84); y += 30; }
        y += rowH;
      });
    });
    x.fillStyle = '#e4dcc6'; x.fillRect(pad, H - footH + 20, W - pad * 2, 2);
    x.fillStyle = '#9a9a82'; x.font = font(400, 28); x.fillText('made with Chore Tiles ♡', pad, H - 40);
    return c;
  }

  function shareList() {
    if (!g().list.length) { toast('The list is empty'); return; }
    const canvas = listCanvas();
    const name = `shopping-list-${D.toInput(new Date())}.png`;
    openModal({
      title: 'Share the shopping list', submit: navigator.share ? '📤 Share' : '⇩ Save image', cancel: 'Close', noFocus: true, wide: true,
      body: `<div class="img-preview"><img alt="Shopping list image" src="${canvas.toDataURL('image/png')}"></div>
        <p class="muted small">On a phone, Share opens your messaging apps. On a computer the image downloads so you can send it.</p>`,
      extra: navigator.share ? '<button type="button" class="btn" data-save>⇩ Save image</button>' : '',
      onMount(form) { const b = $('[data-save]', form); if (b) b.onclick = () => canvas.toBlob((blob) => download(blob, name), 'image/png'); },
      onSubmit() {
        canvas.toBlob(async (blob) => {
          const file = new File([blob], name, { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            try { await navigator.share({ files: [file], title: 'Shopping list' }); return; }
            catch (err) { if (err && err.name === 'AbortError') return; }
          }
          download(blob, name);
          toast('Image saved');
        }, 'image/png');
      }
    });
  }

  /* ---------------- modals ---------------- */
  function placeModal(place) {
    const p = place || { name: '', color: '#b3e2da', icon: '', size: 'medium', kind: 'fridge' };
    const kindField = `<div class="field"><span>What kind of storage? <i>(helps guess how long things keep)</i></span>
      <div class="seg">${G.KINDS.map((k) => `<label><input type="radio" name="kind" value="${k}" ${k === p.kind ? 'checked' : ''}><span>${KIND_LABEL[k]}</span></label>`).join('')}</div></div>`;
    openModal({
      title: place ? 'Storage settings' : 'Add storage',
      submit: place ? 'Save' : 'Add storage',
      body: tileFormFields(Object.assign({ icons: ICONS, nameLabel: 'Name', placeholder: 'e.g. Fridge, Pantry, Snacks' }, p), kindField),
      extra: place ? '<button type="button" class="btn danger ghost" data-del>Delete</button>' : '',
      onMount(form, close) {
        form._read = wireTileForm(form);
        const del = $('[data-del]', form);
        if (del) del.onclick = () => {
          close();
          confirmModal(`Delete ${place.name}?`, `The ${plural(G.inPlace(place.id).length, 'item')} in stock there will be removed. Items stay in the app's memory.`, 'Delete', () => {
            G.deletePlace(place.id); go('groceries'); toast(place.name + ' deleted');
          });
        };
      },
      onSubmit(form) {
        const data = Object.assign(form._read(), { kind: (form.querySelector('[name=kind]:checked') || {}).value });
        if (!data.name) return 'Give it a name.';
        if (place) { G.updatePlace(place.id, data); toast('Saved'); }
        else { const np = G.addPlace(data); toast(np.name + ' added — now add what is in it'); go('groceries/place/' + enc(np.id)); }
      }
    });
  }

  function unitOptions(sel) {
    return G.UNITS.map((u) => `<option value="${u}" ${u === sel ? 'selected' : ''}>${{ pcs: 'items', ml: 'ml', g: 'grams' }[u]}</option>`).join('');
  }

  /** Add groceries into a place. Recognises remembered items and guesses the rest. */
  function stockModal(placeId, prefillName) {
    if (!g().places.length) { toast('Add a storage space first'); placeModal(); return; }
    const r = window.UI.route();
    const pid = placeId || (r.sub === 'place' ? r.id : g().places[0].id);
    openModal({
      title: 'Add groceries', submit: 'Add', wide: true,
      extra: '<button type="button" class="btn" data-again>Add &amp; another</button>',
      body: `
        <div class="grid2">
          <label class="field"><span>What is it?</span><input name="name" list="mem-items" maxlength="50" placeholder="e.g. Milk" value="${esc(prefillName || '')}" required></label>
          <label class="field"><span>Where's it going?</span><select name="placeId">${g().places.map((p) => `<option value="${esc(p.id)}" ${p.id === pid ? 'selected' : ''}>${esc(p.icon)} ${esc(p.name)}</option>`).join('')}</select></label>
        </div>
        ${memDatalist()}
        <p class="hint" id="hint"></p>
        <div class="field"><span>How much?</span>
          <div class="amount">
            <input type="number" name="packs" min="0.1" step="any" value="1" aria-label="How many packs">
            <span>×</span>
            <input type="number" name="packSize" min="0.01" step="any" value="1" aria-label="Pack size">
            <select name="unit" aria-label="Unit">${unitOptions('pcs')}</select>
            <input name="packName" maxlength="20" placeholder="pack name (pint, loaf…)" aria-label="Pack name">
          </div>
        </div>
        <div class="field"><span>Use by <i>(optional: leave blank if it doesn't matter)</i></span>
          <div class="row"><input type="date" name="expiry" class="date-short"><button type="button" class="link" data-clear>clear</button><span class="muted small" id="exp-note"></span></div>
        </div>
        <details class="more"><summary>More: portions, low-stock level, emoji</summary>
          <div class="grid3">
            <label class="field"><span>Use it in portions of</span><input type="number" name="portion" min="0.01" step="any"></label>
            <label class="field"><span>Call it "low" at</span><input type="number" name="lowAt" min="0" step="any"></label>
            <label class="field"><span>Emoji</span><input name="emoji" maxlength="8"></label>
          </div>
        </details>`,
      onMount(form, close) {
        const F = (n) => form.elements.namedItem(n);
        let autoExp = '';
        form._expTouched = false;
        const fill = () => {
          const name = F('name').value.trim();
          const place = G.getPlace(F('placeId').value);
          const mem = G.findItem(name);
          const guess = window.FoodGuess.guess(name);
          const src = mem ? { unit: mem.unit, pack: mem.packSize, packName: mem.packName, portion: mem.portion, lowAt: mem.lowAt, emoji: mem.emoji, item: mem }
            : { unit: guess.unit, pack: guess.pack, packName: guess.packName, portion: guess.portion, lowAt: '', emoji: guess.emoji, item: { shelfLife: guess.days } };
          F('unit').value = src.unit; F('packSize').value = src.pack; F('packName').value = src.packName;
          F('portion').value = src.portion; F('lowAt').value = src.lowAt; F('emoji').value = src.emoji;
          autoExp = G.autoExpiry(src.item, place);
          if (!form._expTouched) F('expiry').value = autoExp;
          $('#exp-note', form).textContent = autoExp && F('expiry').value === autoExp ? 'rough guess, change it if the pack says otherwise' : '';
          $('#hint', form).innerHTML = !name ? '' : mem ? `🧠 Remembered: <b>${esc(mem.name)}</b> · ${esc(G.packLabel(mem))}` : guess.known ? `✨ Recognised ${esc(guess.emoji)}, so typical sizes are filled in. Change anything.` : 'New item. Set how it comes, and the app will remember it.';
        };
        F('name').addEventListener('change', fill);
        F('name').addEventListener('input', () => { if (G.findItem(F('name').value)) fill(); });
        F('placeId').addEventListener('change', fill);
        F('expiry').addEventListener('input', () => { form._expTouched = true; $('#exp-note', form).textContent = ''; });
        $('[data-clear]', form).onclick = () => { F('expiry').value = ''; form._expTouched = true; $('#exp-note', form).textContent = ''; };
        $('[data-again]', form).onclick = () => { form._again = true; form.requestSubmit(); };
        form._autoExp = () => autoExp;
        if (prefillName) fill();
      },
      onSubmit(form) {
        const F = (n) => form.elements.namedItem(n).value;
        const name = F('name').trim();
        if (!name) return 'What is it?';
        if (!(Number(F('packs')) > 0)) return 'How many?';
        const placeId = F('placeId');
        const isNew = !G.findItem(name);
        const it = G.upsertItem({
          name, unit: F('unit'), packSize: F('packSize'), packName: F('packName'), portion: F('portion'),
          lowAt: F('lowAt'), emoji: F('emoji'), placeId: isNew ? placeId : undefined
        }, true);
        const typed = form._expTouched && F('expiry') && F('expiry') !== form._autoExp();
        G.addStock({ itemId: it.id, placeId, packs: F('packs'), expiry: F('expiry'), learn: typed });
        toast(`${it.emoji} ${it.name} added to ${G.getPlace(placeId).name}`);
        if (form._again) setTimeout(() => stockModal(placeId), 0);
      }
    });
  }

  /** Detail for one item in one place: use amounts, fix batches/dates, jump to memory. */
  function itemInPlaceModal(itemId, placeId) {
    const it = G.getItem(itemId), p = G.getPlace(placeId);
    if (!it || !p) return;
    const batches = G.batches(itemId, placeId).sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999'));
    const total = G.total(itemId, placeId);
    const half = it.packSize / 2;
    const chips = [it.portion, half, it.packSize].filter((v, i, a) => v > 0 && v <= total && a.indexOf(v) === i);
    openModal({
      title: `${it.emoji} ${it.name} · ${p.name}`, submit: 'Save changes', noFocus: true,
      body: `
        <p class="big-qty">${esc(G.fmtQty(it, total))}</p>
        <div class="field"><span>Use some</span>
          <div class="row">
            ${chips.map((v) => `<button type="button" class="qbtn use" data-use="${v}">− ${esc(G.fmtAmount(it.unit, v))}</button>`).join('')}
            <span class="custom-use"><input type="number" min="0.01" step="any" placeholder="amount" data-custom aria-label="Custom amount"> ${{ pcs: '', ml: 'ml', g: 'g' }[it.unit]}
            <button type="button" class="qbtn" data-use-custom>Use</button></span>
            <button type="button" class="qbtn" data-use="all">Used it all</button>
          </div>
        </div>
        <div class="field"><span>In stock <i>(edit amounts or dates; blank date is fine)</i></span>
          <ul class="batches">${batches.map((b) => `
            <li data-batch="${esc(b.id)}">
              <input type="number" min="0" step="any" value="${b.qty}" data-qty aria-label="Amount"> <small>${{ pcs: 'items', ml: 'ml', g: 'g' }[it.unit]}</small>
              <input type="date" value="${esc(b.expiry)}" data-exp aria-label="Use by" class="date-short">
              <small class="muted">added ${esc(D.ago(new Date(b.addedAt)))}</small>
            </li>`).join('')}</ul>
        </div>
        <div class="row">
          <button type="button" class="qbtn" data-more>＋ Add another ${esc(it.packName || 'pack')}</button>
          <button type="button" class="qbtn" data-list>🛒 Add to list</button>
          <button type="button" class="link" data-edit>Edit item details</button>
        </div>`,
      onMount(form, close) {
        const doUse = (amt) => {
          const undo = G.use(itemId, placeId, amt);
          close();
          const left = G.total(itemId, placeId);
          toast(left ? `${it.name}: ${G.fmtQty(it, left)} left` : `${it.name} used up — remembered for the shopping list`, undo);
        };
        form.addEventListener('click', (e) => {
          const u = e.target.closest('[data-use]');
          if (u) doUse(u.dataset.use === 'all' ? Infinity : Number(u.dataset.use));
          if (e.target.closest('[data-use-custom]')) { const v = Number($('[data-custom]', form).value); if (v > 0) doUse(v); }
          if (e.target.closest('[data-more]')) { close(); restock(itemId, placeId); }
          if (e.target.closest('[data-list]')) { close(); G.addToList({ itemId }); toast(`${it.name} added to the list`); }
          if (e.target.closest('[data-edit]')) { close(); itemModal(itemId); }
        });
      },
      onSubmit(form) {
        $$('[data-batch]', form).forEach((li) => G.setBatch(li.dataset.batch, { qty: $('[data-qty]', li).value, expiry: $('[data-exp]', li).value }));
        S.save();
        toast('Saved');
      }
    });
  }

  function itemModal(itemId) {
    const it = G.getItem(itemId);
    if (!it) return;
    openModal({
      title: `${it.emoji} ${it.name}`, submit: 'Save item', wide: true,
      body: `
        <p class="muted">This is what the app remembers about ${esc(it.name)}. It's used every time you add it, use it, or shop for it.</p>
        <div class="grid3">
          <label class="field"><span>Name</span><input name="name" maxlength="50" value="${esc(it.name)}"></label>
          <label class="field"><span>Emoji</span><input name="emoji" maxlength="8" value="${esc(it.emoji)}"></label>
          <label class="field"><span>Usually kept in</span><select name="placeId"><option value="">—</option>${g().places.map((p) => `<option value="${esc(p.id)}" ${p.id === it.placeId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
        </div>
        <div class="grid3">
          <label class="field"><span>Measured in</span><select name="unit">${unitOptions(it.unit)}</select></label>
          <label class="field"><span>One pack is</span><input type="number" name="packSize" min="0.01" step="any" value="${it.packSize}"></label>
          <label class="field"><span>Pack is called</span><input name="packName" maxlength="20" value="${esc(it.packName)}" placeholder="pint, loaf, bag…"></label>
        </div>
        <div class="grid3">
          <label class="field"><span>Use it in portions of</span><input type="number" name="portion" min="0.01" step="any" value="${it.portion}"></label>
          <label class="field"><span>Call it "low" at</span><input type="number" name="lowAt" min="0" step="any" value="${it.lowAt}"></label>
          <label class="field"><span>Keeps for (days) <i>blank = don't track</i></span><input type="number" name="shelfLife" min="0" step="1" value="${it.shelfLife == null ? '' : it.shelfLife}"></label>
        </div>
        <label class="check"><input type="checkbox" name="suggest" ${it.noSuggest ? '' : 'checked'}> Suggest it on the shopping list when it runs low or out</label>
        ${aliasInfo(it)}
        ${it.purchases.length ? `<p class="muted small">Added ${plural(it.purchases.length, 'time')}${G.buyEvery(it) ? `, roughly every ${G.buyEvery(it)} days` : ''}. Last: ${esc(D.fmtDate(it.purchases[it.purchases.length - 1]))}.</p>` : ''}`,
      extra: '<button type="button" class="btn danger ghost" data-del>Forget item</button>',
      onMount(form, close) {
        $('[data-del]', form).onclick = () => { close(); confirmModal(`Forget ${it.name}?`, 'It will be removed from memory, stock and the shopping list.', 'Forget', () => { G.deleteItem(itemId); toast('Forgotten'); }); };
      },
      onSubmit(form) {
        const F = (n) => form.elements.namedItem(n).value;
        if (!F('name').trim()) return 'It needs a name.';
        G.updateItem(itemId, { name: F('name'), emoji: F('emoji'), placeId: F('placeId'), unit: F('unit'), packSize: F('packSize'), packName: F('packName'), portion: F('portion'), lowAt: F('lowAt'), shelfLife: F('shelfLife'), noSuggest: !form.elements.namedItem('suggest').checked });
        toast('Item saved');
      }
    });
  }

  function aliasInfo(it) {
    const names = Object.entries(g().aliases || {}).filter(([, v]) => v === it.id).map(([k]) => k);
    const hist = G.priceHistory(it.id).slice(0, 6);
    if (!names.length && !hist.length) return '';
    return `<div class="linked-box">
      ${names.length ? `<p>🧾 On receipts as: <b>${names.map(esc).join('</b>, <b>')}</b></p>` : ''}
      ${hist.length ? `<p>💷 Recent prices: ${hist.map((h) => `${esc(h.store)} £${h.unit.toFixed(2)} <small class="muted">(${esc(D.fmtDate(D.fromInput(h.date)))})</small>`).join(' · ')}</p>` : ''}
    </div>`;
  }

  function addListModal() {
    openModal({
      title: 'Add to shopping list', submit: 'Add',
      body: `<div class="grid2"><label class="field"><span>Item</span><input name="name" list="mem-items" maxlength="50" placeholder="e.g. Milk" required></label>
        <label class="field"><span>How many</span><input name="qty" type="number" min="1" value="1"></label></div>
        <label class="field"><span>Note <i>(optional)</i></span><input name="note" maxlength="80" placeholder="e.g. the semi-skimmed one"></label>${memDatalist()}`,
      onSubmit(form) {
        const F = (n) => form.elements.namedItem(n).value;
        if (!F('name').trim()) return 'What do you need?';
        G.addToList({ name: F('name').trim(), qty: F('qty'), note: F('note') });
        toast(`${F('name').trim()} added to the list`);
      }
    });
  }

  function restock(itemId, placeId) {
    const it = G.getItem(itemId);
    const b = G.addStock({ itemId, placeId: placeId || it.placeId || (g().places[0] || {}).id, packs: 1 });
    if (!b) return;
    toast(`＋ ${G.packLabel(it)} of ${it.name}`, () => { G.setBatch(b.id, { qty: 0 }); it.purchases.pop(); S.save(); });
  }

  const actions = {
    'add-place': () => placeModal(),
    'edit-place': (el) => placeModal(G.getPlace(el.dataset.id)),
    'add-stock': (el) => stockModal(el.dataset.id),
    'add-list': () => addListModal(),
    'item-in-place': (el) => itemInPlaceModal(el.dataset.id, el.dataset.place),
    'edit-item': (el) => itemModal(el.dataset.id),
    'use': (el) => {
      const it = G.getItem(el.dataset.id);
      const undo = G.use(el.dataset.id, el.dataset.place, Number(el.dataset.amt));
      const left = G.total(el.dataset.id, el.dataset.place);
      toast(left ? `− ${G.fmtAmount(it.unit, Number(el.dataset.amt))} ${it.name} · ${G.fmtQty(it, left)} left` : `${it.name} used up, so it's remembered for the list`, undo);
    },
    'restock': (el) => restock(el.dataset.id, el.dataset.place),
    'to-list': (el) => { G.addToList({ itemId: el.dataset.id }); toast(`${G.getItem(el.dataset.id).name} added to the shopping list`); },
    'tick': (el) => { const l = g().list.find((x) => x.id === el.dataset.id); if (l) G.updateListItem(l.id, { checked: !l.checked }); },
    'list-qty': (el) => { const l = g().list.find((x) => x.id === el.dataset.id); if (l) G.updateListItem(l.id, { qty: Math.max(1, l.qty + Number(el.dataset.d)) }); },
    'list-remove': (el) => G.removeFromList(el.dataset.id),
    'sug-add': (el) => { G.addToList({ itemId: el.dataset.id }); toast('Added to the list'); },
    'sug-snooze': (el) => { G.snooze(el.dataset.id, 7); toast(`Okay, I'll ask about ${G.getItem(el.dataset.id).name} again next week`); },
    'sug-never': (el) => { G.updateItem(el.dataset.id, { noSuggest: true }); toast('Won\'t suggest that again (change it in Item memory)'); },
    'share-list': () => shareList(),
    'copy-list': () => {
      const text = listText();
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast('List copied, paste it anywhere'), () => {
        openModal({ title: 'Copy the list', body: `<textarea rows="12" readonly>${esc(text)}</textarea>`, submit: 'Done', noCancel: true });
      });
    },
    'put-away': () => {
      const res = G.putAwayChecked();
      toast(res.moved ? `${plural(res.moved, 'item')} put away into storage 🧺` : 'Add a storage space first');
    },
    'clear-ticked': () => G.clearList(true),
    'clear-list': () => confirmModal('Clear the whole list?', 'Items stay in memory, so suggestions still work.', 'Clear', () => G.clearList(false)),
    'sample-groceries': () => {
      const load = () => { G.loadSample(); go('groceries'); };
      if (g().places.length) confirmModal('Load the sample kitchen?', 'This replaces your current groceries data.', 'Load sample', load); else load();
    }
  };

  window.Groceries = { render, sidebar, summary, actions, reorder: (a, b) => G.movePlace(a, b) };
})();
