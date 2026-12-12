/*
 * Receipt scanning (free, on-device OCR with Tesseract.js) + the Spending screen.
 * Exposes window.Spending = { render, actions, scanImages, ocrFiles }.
 */
(function () {
  'use strict';
  const D = window.ChoreDates;
  const S = window.ChoreStore;
  const G = window.Grocery;
  const RP = window.ReceiptParse;
  const UI = window.UI;
  const { $, $$, esc, plural, openModal, confirmModal, toast } = UI;
  const g = () => G.data;
  const TESS_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  const gbp = (n) => '£' + (Number(n) || 0).toFixed(2);

  /* ---------------- OCR ---------------- */
  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = TESS_URL;
      s.onload = res;
      s.onerror = () => rej(new Error('Couldn\'t load the text reader. Check your internet connection and try again.'));
      document.head.appendChild(s);
    });
  }

  /** Straighten up a phone photo for OCR: right way up, sensible size, greyscale, stretched contrast. */
  async function prepImage(file) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { bmp = await createImageBitmap(file); }
    const long = Math.max(bmp.width, bmp.height);
    const scale = long > 2600 ? 2600 / long : long < 1400 ? 1400 / long : 1;
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(bmp, 0, 0, c.width, c.height);
    const img = x.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    const hist = new Uint32Array(256);
    for (let i = 0; i < d.length; i += 4) { const v = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 | 0; d[i] = v; hist[v]++; }
    const total = d.length / 4;
    let lo = 0, hi = 255, acc = 0;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > total * 0.02) { lo = v; break; } }
    acc = 0;
    for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > total * 0.02) { hi = v; break; } }
    const span = Math.max(1, hi - lo);
    for (let i = 0; i < d.length; i += 4) { const v = Math.max(0, Math.min(255, ((d[i] - lo) * 255) / span)); d[i] = d[i + 1] = d[i + 2] = v; }
    x.putImageData(img, 0, 0);
    return c;
  }

  async function ocrFiles(files, onProgress) {
    await loadTesseract();
    const n = files.length;
    let done = 0;
    const worker = await window.Tesseract.createWorker('eng', 1, {
      logger: (m) => { if (m.status === 'recognizing text' && onProgress) onProgress((done + m.progress) / n, 'Reading text…'); else if (onProgress && /load|initial/i.test(m.status)) onProgress(0.02, 'Getting the text reader ready (first time can take a moment)…'); }
    });
    await worker.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
    let text = '';
    for (const f of files) {
      const canvas = await prepImage(f);
      const { data } = await worker.recognize(canvas);
      text += data.text + '\n';
      done++;
    }
    await worker.terminate();
    return text;
  }

  /**
   * Shared "scan or paste" dialog, used for receipts and meal-kit emails.
   * onText(text) is called with what was read.
   */
  function scanImages({ title, intro, pasteLabel, onText }) {
    openModal({
      title, noSubmit: true, noFocus: true, cancel: 'Close',
      body: `
        <p class="muted">${intro}</p>
        <div class="scan-opts">
          <label class="scan-btn"><span>📷</span><b>Take a photo</b><input type="file" accept="image/*" capture="environment" hidden data-file></label>
          <label class="scan-btn"><span>🖼️</span><b>Choose photos or screenshots</b><input type="file" accept="image/*" multiple hidden data-file></label>
        </div>
        <details class="more"><summary>📋 ${esc(pasteLabel || 'Or paste the text instead')}</summary>
          <textarea name="text" rows="8" placeholder="Paste here…"></textarea>
          <button type="button" class="btn primary mt" data-paste>Read this text</button>
        </details>
        <div class="scan-progress" hidden><div class="bar"><i></i></div><span class="muted small">Starting…</span></div>
        <p class="muted small">Tips: lay it flat in good light and fill the frame. For a long receipt, take two photos and choose both. Everything stays on this phone; nothing is uploaded.</p>`,
      onMount(form, close) {
        const prog = $('.scan-progress', form);
        const setP = (p, msg) => { prog.hidden = false; $('i', prog).style.width = Math.round(p * 100) + '%'; $('span', prog).textContent = msg; };
        $$('[data-file]', form).forEach((inp) => inp.addEventListener('change', async () => {
          const files = Array.from(inp.files || []);
          if (!files.length) return;
          $$('.scan-btn', form).forEach((b) => b.classList.add('busy'));
          try {
            setP(0.01, 'Starting…');
            const text = await ocrFiles(files, setP);
            close();
            onText(text);
          } catch (err) {
            setP(0, err.message || 'Something went wrong reading that. Try again or paste the text.');
            $$('.scan-btn', form).forEach((b) => b.classList.remove('busy'));
          }
        }));
        $('[data-paste]', form).onclick = () => { const t = form.elements.namedItem('text').value; if (t.trim()) { close(); onText(t); } };
      }
    });
  }

  /* ---------------- receipt review ---------------- */
  function suggestPlace(item, name) {
    if (item && item.placeId && G.getPlace(item.placeId)) return item.placeId;
    const guess = window.FoodGuess.guess(name);
    if (!guess.where) return '';
    const p = g().places.find((x) => x.kind === guess.where);
    return p ? p.id : '';
  }

  function linesFromParse(parsed) {
    return parsed.items.map((it) => {
      const m = RP.matchItem(it.raw, g().items, g().aliases);
      const name = m.item ? m.item.name : it.name;
      return { include: !it.skip, raw: it.raw, name, itemId: m.item ? m.item.id : '', via: m.via, qty: it.qty, price: it.price, placeId: it.skip ? '' : suggestPlace(m.item, name) };
    });
  }

  const VIA = { remembered: '🧠 remembered', dupe: '✨ recognised', similar: '✨ looks like', new: '🆕 new item' };

  function reviewReceipt(text) {
    const parsed = RP.parseReceipt(text);
    const lines = linesFromParse(parsed);
    const placeOpts = (sel) => `<option value="">Don't stock it</option>${g().places.map((p) => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${esc(p.icon)} ${esc(p.name)}</option>`).join('')}`;
    const row = (l, i) => `
      <div class="rv-row ${l.include ? '' : 'off'}" data-i="${i}">
        <input type="checkbox" data-f="include" ${l.include ? 'checked' : ''} aria-label="Keep this line">
        <div class="rv-name">
          <input data-f="name" list="mem-items" value="${esc(l.name)}" aria-label="Item">
          <small>${l.raw ? `<span class="raw">${esc(l.raw)}</span> · ` : ''}<span class="via via-${l.via || 'new'}">${VIA[l.via || 'new']}</span></small>
        </div>
        <label class="rv-qty"><span>Qty</span><input type="number" data-f="qty" min="1" step="1" value="${l.qty}"></label>
        <label class="rv-price"><span>£</span><input data-f="price" inputmode="decimal" value="${l.price.toFixed(2)}"></label>
        <select data-f="placeId" aria-label="Where it goes">${placeOpts(l.placeId)}</select>
      </div>`;
    const stores = G.stores();
    openModal({
      title: '🧾 Check the receipt', submit: 'Save & add to stock', wide: true, noFocus: true,
      body: `
        <div class="grid3">
          <label class="field"><span>Shop</span><input name="store" list="store-list" value="${esc(parsed.store)}" placeholder="e.g. Aldi"></label>
          <label class="field"><span>Date</span><input type="date" name="date" value="${esc(parsed.date || D.toInput(new Date()))}"></label>
          <label class="field"><span>Receipt total £</span><input name="total" inputmode="decimal" value="${parsed.total != null ? parsed.total.toFixed(2) : ''}" placeholder="leave blank to add up the items"></label>
        </div>
        <datalist id="store-list">${['Aldi', 'Lidl', 'Tesco', 'Sainsbury\'s', 'Asda', 'Morrisons', 'Co-op', 'Waitrose', 'M&S', 'Iceland', 'Ocado'].concat(stores).filter((v, i, a) => a.indexOf(v) === i).map((s) => `<option value="${esc(s)}">`).join('')}</datalist>
        <datalist id="mem-items">${g().items.map((i) => `<option value="${esc(i.name)}">`).join('')}</datalist>
        <p class="muted">${lines.length ? `Found <b>${plural(lines.length, 'item')}</b>. Untick anything wrong, fix names (pick from the list to link to something the app already knows), and choose where each goes. The app remembers your fixes for next time.` : 'Couldn\'t pick out any items. Add them below, or try another photo in better light.'}</p>
        <div class="rv-table">${lines.map(row).join('')}</div>
        <button type="button" class="qbtn" data-add-line>＋ Add a line</button>
        <p class="rv-sum" id="rv-sum"></p>`,
      onMount(form) {
        const table = $('.rv-table', form);
        const read = () => $$('.rv-row', form).forEach((r) => {
          const l = lines[r.dataset.i];
          l.include = $('[data-f=include]', r).checked;
          l.qty = Number($('[data-f=qty]', r).value) || 1;
          l.price = Number(String($('[data-f=price]', r).value).replace(',', '.')) || 0;
          l.placeId = $('[data-f=placeId]', r).value;
          r.classList.toggle('off', !l.include);
        });
        const sum = () => {
          read();
          const s = lines.filter((l) => l.include).reduce((a, l) => a + l.price, 0);
          const t = Number(String(form.elements.namedItem('total').value).replace(',', '.'));
          $('#rv-sum', form).innerHTML = `Ticked items add up to <b>${gbp(s)}</b>${t ? ` · receipt total <b>${gbp(t)}</b>${Math.abs(t - s) > 0.05 ? ` <span class="muted">(${gbp(Math.abs(t - s))} ${t > s ? 'not itemised: missed lines or bags' : 'over'})</span>` : ' ✓'}` : ''}`;
        };
        form.addEventListener('input', sum);
        form.addEventListener('change', (e) => {
          const r = e.target.closest('.rv-row');
          if (r && e.target.dataset.f === 'name') {
            const l = lines[r.dataset.i];
            l.name = e.target.value.trim();
            const it = G.findItem(l.name);
            l.itemId = it ? it.id : '';
            const via = $('.via', r);
            via.className = 'via via-' + (it ? 'remembered' : 'new');
            via.textContent = it ? '🧠 linked to ' + it.name : '🆕 new item';
            $('[data-f=placeId]', r).value = suggestPlace(it, l.name) || $('[data-f=placeId]', r).value;
          }
          sum();
        });
        $('[data-add-line]', form).onclick = () => {
          lines.push({ include: true, raw: '', name: '', itemId: '', via: 'new', qty: 1, price: 0, placeId: '' });
          table.insertAdjacentHTML('beforeend', row(lines[lines.length - 1], lines.length - 1));
          $$('.rv-row [data-f=name]', form).pop().focus();
        };
        sum();
      },
      onSubmit(form) {
        $$('.rv-row', form).forEach((r) => { lines[r.dataset.i].name = $('[data-f=name]', r).value.trim(); });
        const F = (n) => form.elements.namedItem(n).value;
        const res = G.saveTrip({ store: F('store'), date: F('date'), total: F('total').replace(',', '.'), lines });
        toast(`Receipt saved · ${gbp(res.trip.total)} at ${res.trip.store}${res.stocked ? ` · ${plural(res.stocked, 'item')} added to stock` : ''}`);
        window.UI.go('groceries/spend');
      }
    });
    // fill in names typed into the inputs before change events
    $$('.rv-row [data-f=name]').forEach((inp) => inp.addEventListener('input', () => { const l = lines[inp.closest('.rv-row').dataset.i]; l.name = inp.value; }));
  }

  function scanReceipt() {
    scanImages({
      title: '🧾 Scan a receipt',
      intro: 'Take a photo of a paper receipt, or choose a screenshot of an online order. The app reads it on your phone, then you check it before anything is saved.',
      pasteLabel: 'Got it as text (online order email)? Paste it instead',
      onText: reviewReceipt
    });
  }

  function manualTripModal() {
    openModal({
      title: 'Add a shop', submit: 'Save',
      body: `<p class="muted">For spend tracking without a receipt.</p>
        <div class="grid3">
          <label class="field"><span>Shop</span><input name="store" list="store-list2" placeholder="e.g. Aldi" required></label>
          <label class="field"><span>Date</span><input type="date" name="date" value="${D.toInput(new Date())}"></label>
          <label class="field"><span>Total £</span><input name="total" inputmode="decimal" required></label>
        </div>
        <datalist id="store-list2">${['Aldi', 'Lidl', 'Tesco', 'Sainsbury\'s', 'Asda', 'Morrisons', 'Co-op'].concat(G.stores()).filter((v, i, a) => a.indexOf(v) === i).map((s) => `<option value="${esc(s)}">`).join('')}</datalist>`,
      onSubmit(form) {
        const F = (n) => form.elements.namedItem(n).value;
        const total = Number(F('total').replace(',', '.'));
        if (!F('store').trim()) return 'Which shop?';
        if (!(total > 0)) return 'How much was it?';
        G.saveTrip({ store: F('store'), date: F('date'), total, lines: [], source: 'manual' });
        toast('Shop saved');
      }
    });
  }

  function tripModal(id) {
    const t = G.getTrip(id);
    if (!t) return;
    const sum = t.lines.reduce((a, l) => a + l.price, 0);
    openModal({
      title: `${t.store} · ${D.fmtDate(D.fromInput(t.date))}`, submit: 'Close', noCancel: true, noFocus: true,
      body: `
        <p class="big-qty">${gbp(t.total)}</p>
        ${t.lines.length ? `<ul class="trip-lines">${t.lines.map((l) => { const it = l.itemId && G.getItem(l.itemId); return `<li><span>${it ? esc(it.emoji) + ' ' : ''}${esc(it ? it.name : l.name)}${l.qty > 1 ? ` <small class="muted">× ${l.qty}</small>` : ''}${l.raw ? `<small class="raw">${esc(l.raw)}</small>` : ''}</span><b>${gbp(l.price)}</b></li>`; }).join('')}</ul>
          ${Math.abs(t.total - sum) > 0.05 ? `<p class="muted small">Other / not itemised: ${gbp(t.total - sum)}</p>` : ''}` : '<p class="muted">Total only (no item lines).</p>'}`,
      extra: '<button type="button" class="btn danger ghost" data-del>Delete receipt</button>',
      onMount(form, close) {
        $('[data-del]', form).onclick = () => { close(); confirmModal('Delete this receipt?', 'It comes out of the spending figures. Stock that was added stays.', 'Delete', () => { G.deleteTrip(id); toast('Receipt deleted'); }); };
      }
    });
  }

  /* ---------------- spending maths ---------------- */
  function weekStart(d) { const x = D.startOfDay(d); const dow = (x.getDay() + 6) % 7; x.setDate(x.getDate() - dow); return x; }
  const iso = (d) => D.toInput(d);
  function lastWeeks(n) {
    const out = [];
    const ws = weekStart(new Date());
    for (let i = n - 1; i >= 0; i--) {
      const a = D.addInterval(ws, -7 * i, 'days'), b = D.addInterval(a, 6, 'days');
      out.push({ label: a.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), value: G.spendBetween(iso(a), iso(b)), title: `Week of ${D.fmtDate(a)}`, current: i === 0 });
    }
    return out;
  }
  function lastMonths(n) {
    const out = [];
    const now = new Date();
    for (let i = n - 1; i >= 0; i--) {
      const a = new Date(now.getFullYear(), now.getMonth() - i, 1), b = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);
      out.push({ label: a.toLocaleDateString(undefined, { month: 'short' }), value: G.spendBetween(iso(a), iso(b)), title: a.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), current: i === 0 });
    }
    return out;
  }
  function byStore(fromIso) {
    const m = new Map();
    g().trips.filter((t) => t.date >= fromIso).forEach((t) => m.set(t.store, (m.get(t.store) || 0) + (t.total || 0)));
    return Array.from(m.entries()).map(([store, v]) => ({ store, value: Math.round(v * 100) / 100 })).sort((a, b) => b.value - a.value);
  }
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  function priceRises() {
    const now = new Date();
    const cut1 = iso(D.addInterval(now, -30, 'days')), cut2 = iso(D.addInterval(now, -120, 'days'));
    const out = [];
    g().items.forEach((it) => {
      const h = G.priceHistory(it.id);
      const recent = h.filter((x) => x.date >= cut1).map((x) => x.unit);
      const before = h.filter((x) => x.date < cut1 && x.date >= cut2).map((x) => x.unit);
      if (!recent.length || !before.length) return;
      const a = avg(before), b = avg(recent);
      const pct = (b - a) / a;
      if (Math.abs(pct) >= 0.05) out.push({ it, before: a, now: b, pct });
    });
    return out.sort((x, y) => y.pct - x.pct);
  }
  function cheaperAt() {
    const cut = iso(D.addInterval(new Date(), -120, 'days'));
    const out = [];
    g().items.forEach((it) => {
      const per = new Map();
      G.priceHistory(it.id).filter((x) => x.date >= cut).forEach((x) => { if (!per.has(x.store)) per.set(x.store, []); per.get(x.store).push(x.unit); });
      if (per.size < 2) return;
      const rows = Array.from(per.entries()).map(([store, v]) => ({ store, price: avg(v) })).sort((a, b) => a.price - b.price);
      const save = rows[rows.length - 1].price - rows[0].price;
      if (save >= 0.05) out.push({ it, rows, save });
    });
    return out.sort((a, b) => b.save - a.save);
  }

  /* ---------------- charts: one hue, thin rounded bars, hover details ---------------- */
  function barChart(data, opts) {
    opts = opts || {};
    const W = 640, H = 200, padL = 44, padB = 26, padT = 18;
    const max = Math.max(1, ...data.map((d) => d.value));
    const nice = Math.ceil(max / 10) * 10;
    const step = (W - padL) / data.length;
    const bw = Math.min(46, step - 2);
    const y = (v) => padT + (H - padT - padB) * (1 - v / nice);
    const grid = [0, 0.5, 1].map((f) => { const v = nice * f; return `<line x1="${padL}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="ch-grid"/><text x="${padL - 6}" y="${y(v) + 4}" class="ch-axis" text-anchor="end">£${Math.round(v)}</text>`; }).join('');
    const bars = data.map((d, i) => {
      const x = padL + i * step + (step - bw) / 2;
      const top = y(d.value), base = y(0), h = Math.max(0, base - top);
      const r = Math.min(4, h);
      const path = h ? `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${base} Z` : '';
      const label = d.current || i === data.length - 1 ? `<text x="${x + bw / 2}" y="${top - 6}" text-anchor="middle" class="ch-val">£${Math.round(d.value)}</text>` : '';
      return `<g class="ch-bar ${d.current ? 'cur' : ''}" data-tip="${esc(d.title)}: ${gbp(d.value)}">
        <rect x="${padL + i * step}" y="${padT}" width="${step}" height="${H - padT - padB}" class="ch-hit"/>
        ${path ? `<path d="${path}"/>` : ''}${label}
        <text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle" class="ch-axis">${esc(d.label)}</text></g>`;
    }).join('');
    return `<figure class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label || 'Spending chart')}">${grid}${bars}</svg>
      <table class="sr-only"><caption>${esc(opts.label || '')}</caption>${data.map((d) => `<tr><th>${esc(d.title)}</th><td>${gbp(d.value)}</td></tr>`).join('')}</table></figure>`;
  }
  function hbars(rows) {
    const max = Math.max(1, ...rows.map((r) => r.value));
    return `<div class="hbars">${rows.map((r) => `
      <div class="hbar" data-tip="${esc(r.store)}: ${gbp(r.value)}"><span class="hb-label">${esc(r.store)}</span>
        <span class="hb-track"><i style="width:${(r.value / max) * 100}%"></i></span><b>${gbp(r.value)}</b></div>`).join('')}</div>`;
  }

  /* ---------------- the Spending screen ---------------- */
  function render(view, ctx) {
    ctx.title('Spending', 'Weekly & monthly grocery spend, and where things are cheaper', false);
    const trips = g().trips;
    const actions = `<div class="row">
        <button class="btn primary" data-action="scan-receipt">${esc(UI.icon('receipt'))} Scan a receipt</button>
        <button class="btn" data-action="manual-trip">＋ Add a shop without a receipt</button></div>`;
    if (!trips.length) {
      view.innerHTML = `<div class="empty"><h2>No shops logged yet</h2>
        <p>Scan your next receipt. It's read on your phone, the items go straight into stock, and prices are saved so you can see weekly and monthly spend and where things are cheaper.</p>${actions}</div>`;
      return;
    }
    const now = new Date();
    const ws = weekStart(now);
    const thisWeek = G.spendBetween(iso(ws), iso(D.addInterval(ws, 6, 'days')));
    const m0 = new Date(now.getFullYear(), now.getMonth(), 1);
    const thisMonth = G.spendBetween(iso(m0), iso(new Date(now.getFullYear(), now.getMonth() + 1, 0)));
    const lastMonth = G.spendBetween(iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)), iso(new Date(now.getFullYear(), now.getMonth(), 0)));
    const weeks = lastWeeks(8);
    const weekAvg = avg(weeks.slice(0, -1).map((w) => w.value));
    const rises = priceRises();
    const cheaper = cheaperAt();
    const shops = byStore(iso(D.addInterval(now, -30, 'days')));
    view.innerHTML = `
      ${actions}
      <div class="stat-tiles">
        <div class="stat-tile"><span>This week</span><b>${gbp(thisWeek)}</b><small>since ${esc(D.fmtDate(ws))}</small></div>
        <div class="stat-tile"><span>This month</span><b>${gbp(thisMonth)}</b><small>last month ${gbp(lastMonth)}</small></div>
        <div class="stat-tile"><span>Typical week</span><b>${gbp(weekAvg)}</b><small>average of the last 7 weeks</small></div>
        <div class="stat-tile"><span>Receipts</span><b>${trips.length}</b><small>${plural(G.stores().length, 'shop')}</small></div>
      </div>
      <div class="spend-grid">
        <section class="panel"><h3>Last 8 weeks</h3>${barChart(weeks, { label: 'Spend per week, last 8 weeks' })}</section>
        <section class="panel"><h3>Last 6 months</h3>${barChart(lastMonths(6), { label: 'Spend per month, last 6 months' })}</section>
        <section class="panel"><h3>By shop <small class="muted">last 30 days</small></h3>${shops.length ? hbars(shops) : '<p class="muted">Nothing in the last 30 days.</p>'}</section>
        <section class="panel"><h3>Price changes <small class="muted">last 30 days vs before</small></h3>
          ${rises.length ? `<ul class="price-list">${rises.slice(0, 8).map((r) => `<li><span>${esc(r.it.emoji)} ${esc(r.it.name)}</span><span class="muted">${gbp(r.before)} → ${gbp(r.now)}</span><b class="${r.pct > 0 ? 'up' : 'down'}">${r.pct > 0 ? '▲' : '▼'} ${Math.round(Math.abs(r.pct) * 100)}%</b></li>`).join('')}</ul>` : '<p class="muted">Not enough history yet. Prices show here once you\'ve bought something more than once.</p>'}
        </section>
        <section class="panel"><h3>Cheaper at… <small class="muted">same item, different shops</small></h3>
          ${cheaper.length ? `<ul class="price-list">${cheaper.slice(0, 8).map((c) => `<li><span>${esc(c.it.emoji)} ${esc(c.it.name)}</span><span class="muted">${c.rows.map((r) => `${esc(r.store)} ${gbp(r.price)}`).join(' · ')}</span><b class="down">save ${gbp(c.save)} at ${esc(c.rows[0].store)}</b></li>`).join('')}</ul>` : '<p class="muted">Once the same item has been bought at two shops, the cheaper one shows here. For own-brand names like Aldi\'s, link the receipt line to the item you already know (e.g. "Flaked Corn Pieces" → Cornflakes) and the app remembers.</p>'}
        </section>
        <section class="panel"><h3>Receipts</h3>
          <ul class="trips">${trips.slice(0, 40).map((t) => `
            <li><button data-action="view-trip" data-id="${esc(t.id)}"><span><b>${esc(t.store)}</b><small>${esc(D.fmtDate(D.fromInput(t.date)))}${t.lines.length ? ` · ${plural(t.lines.length, 'item')}` : ''}</small></span><b>${gbp(t.total)}</b></button></li>`).join('')}</ul>
        </section>
      </div>`;
  }

  // one floating tooltip for chart hovers (and taps on phones)
  const tip = document.createElement('div');
  tip.className = 'ch-tip';
  tip.hidden = true;
  document.body.appendChild(tip);
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (!el) { tip.hidden = true; return; }
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    tip.style.left = Math.min(window.innerWidth - 10, Math.max(10, r.left + r.width / 2)) + 'px';
    tip.style.top = (r.top + window.scrollY - 8) + 'px';
  });

  const actions = {
    'scan-receipt': scanReceipt,
    'manual-trip': manualTripModal,
    'view-trip': (el) => tripModal(el.dataset.id)
  };

  window.Spending = { render, actions, scanImages, ocrFiles, reviewReceipt };
})();
