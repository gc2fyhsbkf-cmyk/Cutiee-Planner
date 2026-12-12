/*
 * Turn receipt / order-email text into structured data. No AI: plain rules.
 * Works in the browser (window.ReceiptParse) and Node (tests).
 *
 *  parseReceipt(text)            -> { store, date, total, items: [{ raw, name, price, qty, skip }] }
 *  normalise(raw)                -> lowercase words with abbreviations expanded and own-brands removed
 *  matchItem(raw, items, aliases) -> { item, score, via } best guess at which remembered item a line is
 *  parseMealKit(text)            -> { provider, delivery, recipes: [names] }
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ReceiptParse = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STORES = [
    ['Aldi', /\baldi\b/i], ['Lidl', /\blidl\b/i], ['Tesco', /\btesco\b/i], ['Sainsbury\'s', /sainsbury/i],
    ['Asda', /\basda\b/i], ['Morrisons', /morrison/i], ['Co-op', /\bco-?op\b|cooperative/i], ['Waitrose', /waitrose/i],
    ['M&S', /marks\s*(&|and)\s*spencer|\bm\s?&\s?s\b/i], ['Iceland', /\biceland\b/i], ['Ocado', /\bocado\b/i],
    ['Farmfoods', /farmfoods/i], ['Home Bargains', /home\s*bargains/i], ['B&M', /\bb\s?&\s?m\b/i]
  ];

  // Supermarket own-brand names: dropped so "Cowbelle Semi Skimmed Milk" matches plain "milk".
  const OWN_BRANDS = [
    'harvest morn', 'cowbelle', 'village bakery', 'ashfield farm', 'natures pick', 'nature s pick', 'specially selected',
    'everyday essentials', 'bramwells', 'snackrite', 'moser roth', 'dairyfine', 'brooklea', 'emporium', 'the fishmonger',
    'four seasons', 'belmont', 'holly lane', 'mamia', 'lacura', 'crestwood', 'scoff', 'oaklands', 'westmill', 'cucina',
    'crownfield', 'milbona', 'snack day', 'pilos', 'deluxe', 'chef select', 'baresa', 'dulano', 'freshona', 'combino', 'alesto', 'fin carre',
    'tesco finest', 'finest', 'tesco', 'stockwell', 'growers harvest', 'hearty food co', 'creamfields', 'ms molly s', 'eastman s',
    'sainsbury s', 'sainsburys', 'by sainsbury s', 'taste the difference', 'asda', 'just essentials', 'extra special',
    'morrisons', 'savers', 'the best', 'co op', 'irresistible', 'waitrose', 'essential', 'm s', 'iceland', 'love life'
  ];

  // Supermarket "dupes" and common receipt names -> what people call them.
  const DUPES = [
    [/flak(ed|d)? corn|corn ?flakes?/, 'Cornflakes'], [/wheat ?biscuits?|\bbisks?\b|weetabix|wheat bix/, 'Weetabix'],
    [/choco(late)? (rice|crispies|pops)|choc rice/, 'Chocolate rice cereal'], [/rice (crispies|pops|snaps)|crisp(y|ed) rice/, 'Rice crispies'],
    [/honey (nut )?(corn )?(hoops|loops|cheerios)/, 'Honey hoops'], [/bran flakes?/, 'Bran flakes'], [/frosted (corn )?flakes|frosties/, 'Frosted flakes'],
    [/semi[ -]?(skimmed|skim)|ss milk|semi milk/, 'Milk'], [/whole ?milk|full cream milk/, 'Milk'], [/skimmed milk/, 'Milk'],
    [/\b(bread|loaf|batch|toastie)\b|thick sliced|medium sliced/, 'Bread'],
    [/free range eggs|large eggs|medium eggs|mixed weight eggs|\beggs\b/, 'Eggs'],
    [/mature cheddar|mild cheddar|cheddar/, 'Cheddar'], [/greek (style )?yo(g|gh)urt/, 'Greek yoghurt'],
    [/chicken breast( fillets?)?|chicken fillets?/, 'Chicken breasts'], [/beef mince|minced beef|steak mince/, 'Beef mince'],
    [/chopped tomatoes/, 'Chopped tomatoes'], [/baked beans/, 'Baked beans'], [/toilet (roll|tissue)|loo roll/, 'Toilet roll'],
    [/spaghetti/, 'Spaghetti'], [/penne|fusilli|pasta/, 'Pasta'], [/basmati|long grain|rice\b/, 'Rice'],
    [/bananas?/, 'Bananas'], [/baby spinach|spinach/, 'Spinach'], [/salted butter|unsalted butter|\bbutter\b/, 'Butter'],
    [/crisps|multipack/, 'Crisps'], [/milk chocolate|dark chocolate/, 'Chocolate'], [/orange juice|apple juice/, 'Juice']
  ];

  // Receipt abbreviations -> words.
  const ABBR = {
    ss: 'semi skimmed', skmd: 'skimmed', mlk: 'milk', brd: 'bread', wht: 'white', whtml: 'wholemeal', wmeal: 'wholemeal',
    chkn: 'chicken', chk: 'chicken', ckn: 'chicken', brst: 'breast', brsts: 'breasts', fllts: 'fillets', flt: 'fillet', bnls: 'boneless',
    mnc: 'mince', mince: 'mince', bf: 'beef', tom: 'tomato', toms: 'tomatoes', chpd: 'chopped', pots: 'potatoes',
    chs: 'cheese', ched: 'cheddar', chdr: 'cheddar', mat: 'mature', yog: 'yoghurt', yogh: 'yoghurt', ygt: 'yoghurt', yght: 'yoghurt',
    btr: 'butter', butr: 'butter', flkd: 'flaked', crn: 'corn', pcs: 'pieces', choc: 'chocolate', bisc: 'biscuits', biscs: 'biscuits',
    veg: 'vegetables', frz: 'frozen', frzn: 'frozen', org: 'organic', fr: 'free range', rng: 'range', lge: 'large', med: 'medium',
    sml: 'small', ban: 'bananas', bnna: 'bananas', strw: 'strawberries', strwb: 'strawberries', bluebs: 'blueberries', rasp: 'raspberries',
    sgr: 'sugar', flr: 'flour', pst: 'pasta', spag: 'spaghetti', ric: 'rice', jce: 'juice', oj: 'orange juice', crsps: 'crisps',
    sausg: 'sausages', saus: 'sausages', bcn: 'bacon', smkd: 'smoked', unsmkd: 'unsmoked', tp: 'toilet paper', loo: 'toilet',
    wshg: 'washing', liq: 'liquid', dw: 'dishwasher', tabs: 'tablets', grk: 'greek', nat: 'natural', grtd: 'grated', mozz: 'mozzarella',
    pepp: 'peppers', ppr: 'pepper', mush: 'mushrooms', mshrm: 'mushrooms', onio: 'onions', oni: 'onions', crrt: 'carrots', carr: 'carrots',
    brocc: 'broccoli', cucu: 'cucumber', lett: 'lettuce', avo: 'avocado', avoc: 'avocado', grps: 'grapes', appl: 'apples', aple: 'apples'
  };

  const SKIP = /\b(sub[ -]?total|total|balance|change|cash|card|visa|mastercard|debit|credit|amex|contactless|chip ?& ?pin|vat|tax|tender|auth|merchant|terminal|aid\b|pan\b|tel\b|www|thank|receipt|store no|till|cashier|operator|served by|items? sold|number of items|qty items|you saved|savings|points|reg no|transaction|ref\b|copy|retain|signature|refund|returns|open \d|opening)/i;
  const NON_FOOD = /carrier bag|bag for life|\bbags?\b|deposit/i;

  function money(s) { return Number(String(s).replace(',', '.')); }
  const titleCase = (s) => s.replace(/\b([a-z])/g, (m) => m.toUpperCase());

  function detectStore(text) {
    const head = text.split(/\n/).slice(0, 12).join('\n');
    const hit = STORES.find(([, re]) => re.test(head)) || STORES.find(([, re]) => re.test(text));
    return hit ? hit[0] : '';
  }

  function detectDate(text) {
    const m = text.match(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/);
    if (m) {
      let [, d, mo, y] = m.map(Number);
      if (y < 100) y += 2000;
      if (mo > 12 && d <= 12) [d, mo] = [mo, d];
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
    const w = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+(\d{4})/i);
    if (w) return `${w[3]}-${String(months.indexOf(w[2].toLowerCase().slice(0, 3)) + 1).padStart(2, '0')}-${String(w[1]).padStart(2, '0')}`;
    return '';
  }

  /** Main receipt parser. Tolerant of OCR noise: anything odd simply isn't picked up, and the review screen fixes the rest. */
  function parseReceipt(text) {
    const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/[|_~`]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
    const out = { store: detectStore(text || ''), date: detectDate(text || ''), total: null, items: [] };
    let pendingQty = 0;
    for (const line of lines) {
      const totalM = line.match(/^(?:total|balance due|balance to pay|amount due|to pay|total to pay)\b[^\d-]*(-?\d+[.,]\d{2})/i);
      if (totalM && out.total == null) { out.total = money(totalM[1]); break; }

      // "2 x £1.15" / "2 @ 1.15" quantity lines
      const q = line.match(/^(\d{1,2})\s*(?:x|@|×)\s*£?\s*(\d+[.,]\d{2})(?:\s+£?\s*(\d+[.,]\d{2}))?/i);
      if (q) {
        const n = Number(q[1]), unit = money(q[2]);
        const last = out.items[out.items.length - 1];
        if (last && Math.abs(last.price - n * unit) < 0.05) last.qty = n;
        else if (q[3]) { if (last && !last.price) { last.price = money(q[3]); last.qty = n; } else pendingQty = n; }
        else pendingQty = n;
        continue;
      }
      if (/\d+[.,]\d+\s*kg\s*@/i.test(line)) continue; // weighed-item detail line

      const m = line.match(/^(.*?[a-z].*?)\s+(-)?\s*£?\s*(-?\d{1,4}[.,]\d{2})\s*(-)?\s*(?:[a-z*#]{1,2})?\s*$/i);
      if (!m) continue;
      let name = m[1];
      let price = money(m[3]);
      const negative = !!(m[2] || m[4]) || price < 0;
      if (SKIP.test(name)) continue;
      // discounts ("Clubcard Price -0.50", "Price Match -0.20") come off the item above
      if (negative || /clubcard|nectar|price match|promo|discount|offer|reduced|multibuy|saving/i.test(name)) {
        const last = out.items[out.items.length - 1];
        if (last) last.price = Math.max(0, Math.round((last.price - Math.abs(price)) * 100) / 100);
        continue;
      }
      name = name.replace(/^\d{3,}\s+/, '').replace(/^[^a-z0-9]+/i, '').replace(/\s+[a-z]$/i, '').trim();
      if (name.length < 2) continue;
      const prev = out.items[out.items.length - 1];
      if (prev && prev.raw.toLowerCase() === name.toLowerCase() && Math.abs(prev.price / prev.qty - price) < 0.01) { prev.qty++; prev.price = Math.round((prev.price + price) * 100) / 100; continue; }
      out.items.push({ raw: name, name: suggestName(name), price, qty: pendingQty || 1, skip: NON_FOOD.test(name) });
      pendingQty = 0;
    }
    return out;
  }

  /** Lowercase, expand abbreviations, drop sizes and own-brand names. */
  function normalise(raw) {
    let s = ' ' + String(raw || '').toLowerCase().replace(/&/g, ' and ').replace(/\b\d+x\d+[a-z]*\b/g, ' ').replace(/[^a-z0-9 ]+/g, ' ') + ' ';
    s = s.replace(/\b\d+(\.\d+)?\s?(ml|l|ltr|litre|g|kg|pt|pint|pints|pk|pack|x|cl)\b/g, ' ').replace(/\bx\s?\d+\b/g, ' ').replace(/\b\d+\b/g, ' ');
    s = s.split(/\s+/).map((w) => (w in ABBR ? ABBR[w] : w)).join(' ');
    s = ' ' + s.replace(/\s+/g, ' ').trim() + ' ';
    OWN_BRANDS.forEach((b) => { s = s.replace(new RegExp(' ' + b + ' ', 'g'), ' '); });
    return s.replace(/\s+/g, ' ').trim();
  }

  /** A friendly name for a receipt line we've never seen before. */
  function suggestName(raw) {
    const n = normalise(raw);
    const d = DUPES.find(([re]) => re.test(n));
    if (d) return d[1];
    return titleCase(n) || titleCase(String(raw).toLowerCase());
  }

  function sizeHint(raw) {
    const m = String(raw).toLowerCase().match(/(\d+(?:\.\d+)?)\s?(ml|l|ltr|litre|g|kg|pt|pint|pints)\b/);
    if (!m) return null;
    const n = Number(m[1]);
    const u = m[2];
    if (u === 'ml') return { unit: 'ml', size: n };
    if (u === 'l' || u === 'ltr' || u === 'litre') return { unit: 'ml', size: n * 1000 };
    if (u === 'g') return { unit: 'g', size: n };
    if (u === 'kg') return { unit: 'g', size: n * 1000 };
    return { unit: 'ml', size: n * 568 };
  }

  const words = (s) => new Set(normalise(s).split(' ').filter((w) => w.length > 1));
  function similarity(a, b) {
    const A = words(a), B = words(b);
    if (!A.size || !B.size) return 0;
    let both = 0;
    A.forEach((w) => { if (B.has(w) || B.has(w.replace(/s$/, '')) || B.has(w + 's')) both++; });
    return both / Math.min(A.size, B.size) * (both / Math.max(A.size, B.size)) ** 0.25;
  }

  /** Which remembered item is this line? Learned aliases first, then dupes, then word overlap. */
  function matchItem(raw, items, aliases) {
    const key = normalise(raw);
    if (aliases && aliases[key]) {
      const it = items.find((i) => i.id === aliases[key]);
      if (it) return { item: it, score: 1, via: 'remembered' };
    }
    const dupe = DUPES.find(([re]) => re.test(key));
    if (dupe) {
      const it = items.find((i) => i.name.toLowerCase() === dupe[1].toLowerCase()) || items.find((i) => similarity(i.name, dupe[1]) >= 0.9);
      if (it) return { item: it, score: 0.9, via: 'dupe' };
    }
    let best = null, score = 0;
    items.forEach((i) => { const s = similarity(raw, i.name); if (s > score) { score = s; best = i; } });
    return score >= 0.6 ? { item: best, score, via: 'similar' } : { item: null, score, via: 'new' };
  }

  /* ---------------- meal-kit emails (Gousto, HelloFresh, …) ---------------- */
  const KITS = [['Gousto', /gousto/i], ['HelloFresh', /hello\s?fresh/i], ['Mindful Chef', /mindful\s?chef/i], ['Green Chef', /green\s?chef/i], ['Simply Cook', /simply\s?cook/i]];
  const BOILER = /order|delivery|deliver|arriv|box|subscription|account|password|unsubscribe|privacy|help|support|contact|http|www|@|£|\d{2,}|total|discount|voucher|code|payment|address|postcode|manage|skip|week|portion|serving|recipes? (in|for)|your |dear|hi |thanks|thank|view|download|app|follow|social|copyright|ltd|limited|registered|minutes?|mins?\b|kcal|calories|^\W*$/i;
  const FOODISH = /chicken|beef|pork|lamb|fish|salmon|cod|prawn|halloumi|paneer|tofu|bean|lentil|chickpea|pasta|spaghetti|linguine|penne|gnocchi|risotto|rice|noodle|curry|katsu|tikka|masala|korma|dal|biryani|stir[- ]?fry|teriyaki|burger|taco|burrito|fajita|enchilada|quesadilla|chilli|pie|stew|soup|salad|bowl|wrap|flatbread|pizza|tart|bake|traybake|roast|mash|sausage|meatball|ragu|bolognese|carbonara|pesto|thai|mexican|italian|indian|korean|bbq|harissa|mushroom|aubergine|squash|sweet potato|pork|duck|steak|kofta|gyros|souvlaki|shawarma|ramen|udon|pad thai|sriracha|cajun|jerk|tagine|shakshuka|frittata|omelette|gratin/i;

  function parseMealKit(text) {
    const t = String(text || '');
    const provider = (KITS.find(([, re]) => re.test(t)) || [''])[0];
    // delivery date: a line mentioning delivery/arriving with a date in it
    let delivery = '';
    const lines = t.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const dl = lines.find((l) => /deliver|arriv|on its way|coming/i.test(l) && (detectDate(l) || /(mon|tue|wed|thu|fri|sat|sun)[a-z]*\s+\d{1,2}/i.test(l)));
    if (dl) delivery = detectDate(dl) || weekdayDate(dl);
    if (!delivery) delivery = detectDate(t);
    const seen = new Set();
    const recipes = [];
    lines.forEach((l) => {
      const clean = l.replace(/^[\d.)\-•*·\s]+/, '').replace(/\s*[-–|]\s*(\d+\s*(portions?|servings?|people|mins?)).*$/i, '').trim();
      const wc = clean.split(' ').length;
      if (wc < 2 || wc > 14 || clean.length > 90) return;
      if (!FOODISH.test(clean)) return;
      if (BOILER.test(clean) && !/ with | & | and /i.test(clean)) return;
      if (/^(your|the|this|we|our|you|ingredients|nutrition|allergens?)\b/i.test(clean)) return;
      const k = clean.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      recipes.push(clean);
    });
    return { provider, delivery, recipes: recipes.slice(0, 12) };
  }

  function weekdayDate(line) {
    const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
    const m = line.match(/(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i) || line.match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})/i);
    if (!m) return '';
    const day = Number(/\d/.test(m[1]) ? m[1] : m[2]);
    const mon = months.indexOf((/\d/.test(m[1]) ? m[2] : m[1]).toLowerCase().slice(0, 3));
    const now = new Date();
    let y = now.getFullYear();
    if (mon < now.getMonth() - 6) y++;
    return `${y}-${String(mon + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  return { parseReceipt, parseMealKit, normalise, suggestName, matchItem, sizeHint, similarity, detectStore, detectDate };
});
