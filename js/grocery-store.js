/*
 * Groceries data. Three ideas keep it simple:
 *  1. ITEMS are the app's memory ("Milk: comes in a 568 ml pint, I use 200 ml at a time, keeps ~7 days").
 *     They stay forever, even when you have none, so the shopping list always knows them.
 *  2. STOCK is what's in the house right now: batches of an item in a storage place,
 *     each with an amount and an optional expiry date.
 *  3. The LIST is the shopping list. Ticking items and "putting them away" turns them into stock.
 *
 * Shape (state.grocery):
 *  places: [{ id, name, color, icon, size, kind: 'fridge'|'freezer'|'cupboard' }]
 *  items:  [{ id, name, emoji, unit: 'pcs'|'ml'|'g', packSize, packName, portion, lowAt,
 *             shelfLife (days|null), placeId, purchases: [iso], lastStockedAt, snoozeUntil, noSuggest }]
 *  stock:  [{ id, itemId, placeId, qty, addedAt, expiry: 'YYYY-MM-DD'|'' }]
 *  list:   [{ id, itemId, name, qty, note, checked }]
 */
(function (root) {
  'use strict';
  const S = root.ChoreStore;
  const D = root.ChoreDates;
  const F = root.FoodGuess;
  const UNITS = ['pcs', 'ml', 'g'];
  const KINDS = ['fridge', 'freezer', 'cupboard'];
  const HEX = /^#[0-9a-f]{6}$/i;
  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  const clean = (s, max) => String(s == null ? '' : s).trim().slice(0, max);
  const arr = (a) => (Array.isArray(a) ? a : []);
  const num = (v, min, def) => { const n = Number(v); return Number.isFinite(n) && n >= min ? n : def; };
  const validDate = (s) => (D.fromInput(s) ? s : '');
  const round = (n) => Math.round(n * 100) / 100;

  function normItem(i) {
    const g = F.guess(i.name);
    const unit = UNITS.includes(i.unit) ? i.unit : g.unit;
    const packSize = num(i.packSize, 0.01, g.pack);
    return {
      id: String(i.id), name: clean(i.name, 50) || 'Item', emoji: clean(i.emoji, 8) || g.emoji,
      unit, packSize, packName: i.packName === undefined ? g.packName : clean(i.packName, 20), portion: num(i.portion, 0.01, g.portion),
      lowAt: num(i.lowAt, 0, defaultLow(unit, packSize)),
      shelfLife: i.shelfLife === undefined ? g.days : i.shelfLife === null || i.shelfLife === '' ? null : Math.max(0, Math.round(num(i.shelfLife, 0, 0))),
      placeId: i.placeId ? String(i.placeId) : '',
      purchases: arr(i.purchases).filter((d) => !isNaN(Date.parse(d))).slice(-30),
      lastStockedAt: i.lastStockedAt || '', snoozeUntil: validDate(i.snoozeUntil), noSuggest: !!i.noSuggest
    };
  }
  function defaultLow(unit, packSize) {
    return unit === 'pcs' ? (packSize > 2 ? Math.max(1, Math.floor(packSize * 0.25)) : 0) : Math.round(packSize * 0.25);
  }

  function normalise(g) {
    g = g && typeof g === 'object' ? g : {};
    const places = arr(g.places).filter((p) => p && p.id).map((p) => ({
      id: String(p.id), name: clean(p.name, 40) || 'Storage', color: HEX.test(p.color) ? p.color : '#b3e2da',
      icon: clean(p.icon, 8), size: S.SIZES.includes(p.size) ? p.size : 'medium', kind: KINDS.includes(p.kind) ? p.kind : 'cupboard'
    }));
    const placeIds = new Set(places.map((p) => p.id));
    const items = arr(g.items).filter((i) => i && i.id).map(normItem);
    items.forEach((i) => { if (i.placeId && !placeIds.has(i.placeId)) i.placeId = ''; });
    const itemIds = new Set(items.map((i) => i.id));
    const stock = arr(g.stock).filter((s) => s && s.id && itemIds.has(String(s.itemId)) && placeIds.has(String(s.placeId))).map((s) => ({
      id: String(s.id), itemId: String(s.itemId), placeId: String(s.placeId), qty: round(num(s.qty, 0, 0)),
      addedAt: s.addedAt || new Date().toISOString(), expiry: validDate(s.expiry)
    })).filter((s) => s.qty > 0);
    const list = arr(g.list).filter((l) => l && l.id).map((l) => ({
      id: String(l.id), itemId: itemIds.has(String(l.itemId)) ? String(l.itemId) : '', name: clean(l.name, 50),
      qty: num(l.qty, 0.01, 1), note: clean(l.note, 80), checked: !!l.checked
    }));
    return { places, items, stock, list };
  }

  S.addNormaliser(normalise);
  const g = () => S.state.grocery;
  const save = () => S.save();

  const G = {
    UNITS, KINDS,
    get data() { return g(); },

    /* ---------- lookups ---------- */
    getPlace: (id) => g().places.find((p) => p.id === id),
    getItem: (id) => g().items.find((i) => i.id === id),
    findItem: (name) => { const n = clean(name, 50).toLowerCase(); return g().items.find((i) => i.name.toLowerCase() === n); },
    batches: (itemId, placeId) => g().stock.filter((s) => s.itemId === itemId && (!placeId || s.placeId === placeId)),
    total: (itemId, placeId) => round(G.batches(itemId, placeId).reduce((a, s) => a + s.qty, 0)),

    /** Items in a place, aggregated, with their soonest expiry. */
    inPlace(placeId) {
      const map = new Map();
      g().stock.filter((s) => s.placeId === placeId).forEach((s) => {
        const it = G.getItem(s.itemId);
        if (!it) return;
        const row = map.get(it.id) || { item: it, qty: 0, batches: [], expiry: '' };
        row.qty = round(row.qty + s.qty);
        row.batches.push(s);
        if (s.expiry && (!row.expiry || s.expiry < row.expiry)) row.expiry = s.expiry;
        map.set(it.id, row);
      });
      return Array.from(map.values()).sort((a, b) => (a.expiry || '9999') .localeCompare(b.expiry || '9999') || a.item.name.localeCompare(b.item.name));
    },
    /** Items that normally live here but have run out (the "memory" side of a place). */
    usedUp(placeId) {
      return g().items.filter((i) => i.placeId === placeId && i.lastStockedAt && G.total(i.id) === 0)
        .sort((a, b) => (a.lastStockedAt < b.lastStockedAt ? 1 : -1));
    },

    /* ---------- expiry ---------- */
    /** Gentle wording: nothing for items without a date, and "check it" rather than alarm bells. */
    expiryInfo(expiry) {
      const d = D.fromInput(expiry);
      if (!d) return null;
      const days = D.daysBetween(new Date(), d);
      if (days < 0) return { state: 'past', days, label: 'Past its date · give it a check' };
      if (days === 0) return { state: 'soon', days, label: 'Use today' };
      if (days === 1) return { state: 'soon', days, label: 'Use by tomorrow' };
      if (days <= 3) return { state: 'soon', days, label: `Use within ${days} days` };
      return { state: 'ok', days, label: `Good till ${D.fmtDate(d)}` };
    },
    /** A rough expiry from the item's shelf life. Freezer stuff keeps ~3 months. Blank if unknown. */
    autoExpiry(item, place, from) {
      let days = item ? item.shelfLife : null;
      if (place && place.kind === 'freezer') days = Math.max(days || 0, 90);
      if (days === null || days === undefined) return '';
      return D.toInput(D.addInterval(from || new Date(), days, 'days'));
    },
    useSoon() {
      return g().stock.filter((s) => { const e = G.expiryInfo(s.expiry); return e && e.state !== 'ok'; });
    },

    /* ---------- places ---------- */
    addPlace(data) {
      const p = normalise({ places: [Object.assign({ id: uid() }, data)] }).places[0];
      g().places.push(p); save(); return p;
    },
    updatePlace(id, patch) {
      const p = G.getPlace(id);
      if (!p) return;
      if (patch.name) p.name = clean(patch.name, 40);
      if (HEX.test(patch.color)) p.color = patch.color;
      if (patch.icon != null) p.icon = clean(patch.icon, 8);
      if (S.SIZES.includes(patch.size)) p.size = patch.size;
      if (KINDS.includes(patch.kind)) p.kind = patch.kind;
      save();
    },
    deletePlace(id) {
      const d = g();
      d.places = d.places.filter((p) => p.id !== id);
      d.stock = d.stock.filter((s) => s.placeId !== id);
      d.items.forEach((i) => { if (i.placeId === id) i.placeId = ''; });
      save();
    },
    movePlace(fromId, toId) {
      const ps = g().places;
      const a = ps.findIndex((p) => p.id === fromId), b = ps.findIndex((p) => p.id === toId);
      if (a < 0 || b < 0 || a === b) return;
      ps.splice(b, 0, ps.splice(a, 1)[0]); save();
    },

    /* ---------- items (memory) ---------- */
    /** Find an item by name or create it, filling blanks with sensible guesses. */
    upsertItem(fields, noSave) {
      let it = fields.id ? G.getItem(fields.id) : G.findItem(fields.name);
      if (!it) {
        const guess = F.guess(fields.name);
        const placeOfKind = guess.where && g().places.find((p) => p.kind === guess.where);
        it = normItem({
          id: uid(), name: fields.name, emoji: guess.emoji, unit: guess.unit, packSize: guess.pack,
          packName: guess.packName, portion: guess.portion, shelfLife: guess.days, placeId: placeOfKind ? placeOfKind.id : ''
        });
        g().items.push(it);
      }
      G._apply(it, fields);
      if (!noSave) save();
      return it;
    },
    _apply(it, f) {
      if (f.name) it.name = clean(f.name, 50);
      if (f.emoji != null && f.emoji !== '') it.emoji = clean(f.emoji, 8);
      if (UNITS.includes(f.unit)) it.unit = f.unit;
      if (f.packSize != null && Number(f.packSize) > 0) it.packSize = Number(f.packSize);
      if (f.packName != null) it.packName = clean(f.packName, 20);
      if (f.portion != null && Number(f.portion) > 0) it.portion = Number(f.portion);
      if (f.lowAt != null && f.lowAt !== '' && Number(f.lowAt) >= 0) it.lowAt = Number(f.lowAt);
      if (f.shelfLife !== undefined) it.shelfLife = f.shelfLife === '' || f.shelfLife === null ? null : Math.max(0, Math.round(Number(f.shelfLife) || 0));
      if (f.placeId !== undefined && (f.placeId === '' || G.getPlace(f.placeId))) it.placeId = f.placeId;
      if (f.noSuggest !== undefined) it.noSuggest = !!f.noSuggest;
    },
    updateItem(id, f) { const it = G.getItem(id); if (it) { G._apply(it, f); save(); } },
    deleteItem(id) {
      const d = g();
      d.items = d.items.filter((i) => i.id !== id);
      d.stock = d.stock.filter((s) => s.itemId !== id);
      d.list = d.list.filter((l) => l.itemId !== id);
      save();
    },

    /* ---------- stock ---------- */
    /** Put something away. packs × packSize goes in as one batch. `expiry` undefined = auto guess. */
    addStock({ itemId, placeId, packs, qty, expiry, learn }, noSave) {
      const it = G.getItem(itemId), place = G.getPlace(placeId);
      if (!it || !place) return null;
      const amount = round(qty != null ? Number(qty) : (Number(packs) || 1) * it.packSize);
      if (!(amount > 0)) return null;
      const now = new Date();
      const exp = expiry === undefined ? G.autoExpiry(it, place, now) : validDate(expiry);
      // Learn: if they typed their own date for a fridge/cupboard item, remember that shelf life next time.
      if (learn && exp && place.kind !== 'freezer') it.shelfLife = Math.max(0, D.daysBetween(now, D.fromInput(exp)));
      const b = { id: uid(), itemId, placeId, qty: amount, addedAt: now.toISOString(), expiry: exp };
      g().stock.push(b);
      it.purchases.push(now.toISOString());
      if (it.purchases.length > 30) it.purchases.shift();
      it.lastStockedAt = now.toISOString();
      it.snoozeUntil = '';
      if (!it.placeId) it.placeId = placeId;
      if (!noSave) save();
      return b;
    },
    /** Use up some of an item in a place, soonest-expiring first. Returns an undo function. */
    use(itemId, placeId, amount) {
      const d = g();
      const before = G.batches(itemId, placeId).map((b) => Object.assign({}, b));
      let left = amount === Infinity ? Infinity : Number(amount) || 0;
      const sorted = G.batches(itemId, placeId).sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999'));
      for (const b of sorted) {
        if (left <= 0) break;
        const take = Math.min(b.qty, left);
        b.qty = round(b.qty - take);
        left -= take;
      }
      d.stock = d.stock.filter((s) => s.qty > 0);
      save();
      return () => {
        const ids = new Set(before.map((b) => b.id));
        d.stock = d.stock.filter((s) => !ids.has(s.id)).concat(before);
        save();
      };
    },
    setBatch(id, patch) {
      const b = g().stock.find((s) => s.id === id);
      if (!b) return;
      if (patch.qty != null) b.qty = round(Math.max(0, Number(patch.qty) || 0));
      if (patch.expiry !== undefined) b.expiry = validDate(patch.expiry);
      if (patch.placeId && G.getPlace(patch.placeId)) b.placeId = patch.placeId;
      g().stock = g().stock.filter((s) => s.qty > 0);
    },

    /* ---------- shopping list ---------- */
    addToList({ itemId, name, qty, note }) {
      const d = g();
      const it = itemId ? G.getItem(itemId) : G.findItem(name);
      const existing = d.list.find((l) => (it && l.itemId === it.id) || (!it && l.name.toLowerCase() === clean(name, 50).toLowerCase()));
      if (existing) { existing.qty = round(existing.qty + (Number(qty) || 1)); existing.checked = false; }
      else d.list.push({ id: uid(), itemId: it ? it.id : '', name: it ? it.name : clean(name, 50), qty: Number(qty) || 1, note: clean(note, 80), checked: false });
      if (it) it.snoozeUntil = '';
      save();
    },
    listName: (l) => { const it = l.itemId && G.getItem(l.itemId); return it ? it.name : l.name; },
    updateListItem(id, patch) { const l = g().list.find((x) => x.id === id); if (l) { Object.assign(l, patch); save(); } },
    removeFromList(id) { g().list = g().list.filter((l) => l.id !== id); save(); },
    clearList(onlyChecked) { g().list = onlyChecked ? g().list.filter((l) => !l.checked) : []; save(); },
    /** List grouped by where things live, for display and the exported image. */
    listGroups() {
      const groups = new Map();
      g().list.forEach((l) => {
        const it = l.itemId && G.getItem(l.itemId);
        const p = it && it.placeId && G.getPlace(it.placeId);
        const key = p ? p.id : '_other';
        if (!groups.has(key)) groups.set(key, { place: p || null, name: p ? p.name : 'Other', color: p ? p.color : '#d8cea3', rows: [] });
        groups.get(key).rows.push({ l, item: it || null });
      });
      const order = g().places.map((p) => p.id).concat('_other');
      return Array.from(groups.entries()).sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map((e) => e[1]);
    },
    /** Ticked items go into stock (their usual place, auto expiry) and off the list. */
    putAwayChecked() {
      const d = g();
      let moved = 0;
      const missing = [];
      d.list.filter((l) => l.checked).forEach((l) => {
        let it = l.itemId && G.getItem(l.itemId);
        if (!it) it = G.upsertItem({ name: l.name }, true);
        const placeId = it.placeId || (d.places[0] && d.places[0].id);
        if (!placeId) { missing.push(l.name); return; }
        G.addStock({ itemId: it.id, placeId, packs: l.qty }, true);
        l._done = true;
        moved++;
      });
      d.list = d.list.filter((l) => !l._done);
      save();
      return { moved, missing };
    },

    /* ---------- suggestions ---------- */
    /** Average days between purchases (needs 2+), or null. */
    buyEvery(it) {
      const days = Array.from(new Set(it.purchases.map((p) => D.toInput(p)))).sort();
      if (days.length < 2) return null;
      const gaps = [];
      for (let i = 1; i < days.length; i++) gaps.push(D.daysBetween(D.fromInput(days[i - 1]), D.fromInput(days[i])));
      return Math.max(1, Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length));
    },
    suggestions() {
      const d = g();
      const today = D.toInput(new Date());
      const onList = new Set(d.list.map((l) => l.itemId).filter(Boolean));
      const out = [];
      d.items.forEach((it) => {
        if (it.noSuggest || onList.has(it.id) || (it.snoozeUntil && it.snoozeUntil > today) || !it.lastStockedAt) return;
        const total = G.total(it.id);
        const every = G.buyEvery(it);
        const last = it.purchases.length ? new Date(it.purchases[it.purchases.length - 1]) : null;
        const since = last ? D.daysBetween(last, new Date()) : 0;
        if (total === 0) out.push({ item: it, rank: 0, reason: 'Run out' + (every ? ` · you usually buy every ~${every} days` : '') });
        else if (total <= it.lowAt) out.push({ item: it, rank: 1, reason: `Running low · ${G.fmtQty(it, total)} left` });
        else if (every && since >= every && total < it.packSize) out.push({ item: it, rank: 2, reason: `Usually bought every ~${every} days · last ${since} days ago` });
      });
      return out.sort((a, b) => a.rank - b.rank || a.item.name.localeCompare(b.item.name));
    },
    snooze(itemId, days) {
      const it = G.getItem(itemId);
      if (it) { it.snoozeUntil = D.toInput(D.addInterval(new Date(), days, 'days')); save(); }
    },

    /* ---------- formatting ---------- */
    fmtAmount(unit, n) {
      n = round(n);
      if (unit === 'ml') return n >= 1000 ? `${round(n / 1000)} L` : `${n} ml`;
      if (unit === 'g') return n >= 1000 ? `${round(n / 1000)} kg` : `${n} g`;
      return String(n);
    },
    /** "900 ml (1.6 pints)" or "4 of 6 eggs" style. */
    fmtQty(it, n) {
      const amt = G.fmtAmount(it.unit, n);
      if (it.unit === 'pcs') return it.packSize > 1 ? `${amt} left` : amt;
      if (!it.packName) return amt;
      const packs = round(Math.round((n / it.packSize) * 10) / 10);
      return `${amt} (${packs} ${it.packName}${packs === 1 ? '' : 's'})`;
    },
    packLabel(it) {
      if (!it) return '';
      const size = G.fmtAmount(it.unit, it.packSize);
      if (it.unit === 'pcs') return it.packSize > 1 ? `${it.packName || 'pack'} of ${size}` : it.packName || 'each';
      return `${size} ${it.packName || 'pack'}`;
    },

    /* ---------- sample ---------- */
    loadSample() {
      const ago = (n) => { const x = new Date(); x.setDate(x.getDate() - n); return x; };
      const iso = (n) => ago(n).toISOString();
      const exp = (n) => D.toInput(D.addInterval(new Date(), n, 'days'));
      const places = [
        { id: 'fridge', name: 'Fridge', color: '#b3e2da', icon: '🧊', size: 'large', kind: 'fridge' },
        { id: 'freezer', name: 'Freezer', color: '#bcdbef', icon: '❄️', size: 'medium', kind: 'freezer' },
        { id: 'pantry', name: 'Pantry', color: '#d8cea3', icon: '🥫', size: 'wide', kind: 'cupboard' },
        { id: 'snacks', name: 'Snacks', color: '#f2b2c2', icon: '🍫', size: 'medium', kind: 'cupboard' },
        { id: 'bathroom-cupboard', name: 'Bathroom bits', color: '#e3c6b4', icon: '🧻', size: 'medium', kind: 'cupboard' }
      ];
      const I = (id, name, placeId, buys, extra) => normItem(Object.assign({ id, name, placeId, purchases: buys.map(iso), lastStockedAt: iso(Math.min.apply(null, buys)) }, extra || {}));
      const items = [
        I('milk', 'Milk', 'fridge', [16, 9, 2]), I('eggs', 'Eggs', 'fridge', [12]), I('cheddar', 'Cheddar', 'fridge', [20]),
        I('spinach', 'Spinach', 'fridge', [5]), I('yoghurt', 'Greek yoghurt', 'fridge', [8, 1]), I('chicken', 'Chicken breasts', 'fridge', [2]),
        I('butter', 'Butter', 'fridge', [30]), I('peas', 'Frozen peas', 'freezer', [40]), I('icecream', 'Ice cream', 'freezer', [10]),
        I('pasta', 'Pasta', 'pantry', [25]), I('rice', 'Rice', 'pantry', [60]), I('tomatoes', 'Chopped tomatoes', 'pantry', [25]),
        I('bread', 'Bread', 'pantry', [17, 10, 3]), I('crisps', 'Crisps', 'snacks', [6]), I('choc', 'Chocolate', 'snacks', [4]),
        I('loo', 'Toilet roll', 'bathroom-cupboard', [21])
      ];
      const B = (itemId, placeId, qty, expiry, added) => ({ id: uid(), itemId, placeId, qty, expiry: expiry || '', addedAt: iso(added || 0) });
      const stock = [
        B('milk', 'fridge', 332, exp(5), 2), B('eggs', 'fridge', 2, exp(9), 12), B('cheddar', 'fridge', 260, exp(1), 20),
        B('spinach', 'fridge', 60, exp(-1), 5), B('yoghurt', 'fridge', 500, exp(9), 1), B('chicken', 'fridge', 500, exp(0), 2),
        B('butter', 'fridge', 120, exp(0), 30), B('peas', 'freezer', 600, exp(140), 40), B('icecream', 'freezer', 300, exp(50), 10),
        B('pasta', 'pantry', 350, '', 25), B('rice', 'pantry', 700, '', 60), B('tomatoes', 'pantry', 3, '', 25),
        B('crisps', 'snacks', 2, exp(50), 6), B('choc', 'snacks', 20, exp(80), 4), B('loo', 'bathroom-cupboard', 2, '', 21)
      ];
      const list = [{ id: uid(), itemId: 'loo', name: '', qty: 1, note: '', checked: false }, { id: uid(), itemId: '', name: 'Birthday candles', qty: 1, note: 'for Saturday', checked: false }];
      S.state.grocery = normalise({ places, items, stock, list });
      save();
    }
  };

  root.Grocery = G;
})(window);
