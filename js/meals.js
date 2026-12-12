/* Meals: week planner, meal-kit deliveries, "what can we cook?" from stock, recipes. Exposes window.Meals. */
(function () {
  'use strict';
  const D = window.ChoreDates;
  const G = window.Grocery;
  const RP = window.ReceiptParse;
  const UI = window.UI;
  const { $, $$, esc, plural, openModal, confirmModal, toast } = UI;
  const g = () => G.data;
  let weekOffset = 0;
  let showAll = false;

  const todayIso = () => D.toInput(new Date());
  function weekStart(off) { const x = D.startOfDay(new Date()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7) + 7 * off); return x; }
  const dayName = (iso, len) => D.fromInput(iso).toLocaleDateString(undefined, { weekday: len || 'short' });
  const dayLabel = (iso) => D.fromInput(iso).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });

  /* ---------------- recipes + matching against stock ---------------- */
  function allRecipes() { return window.MealsData.RECIPES.concat(g().recipes); }
  const getRecipe = (id) => allRecipes().find((r) => r.id === id);
  const findRecipeByName = (name) => { const n = String(name || '').trim().toLowerCase(); return allRecipes().find((r) => r.name.toLowerCase() === n); };

  const sing = (w) => w.replace(/(oes|ies)$/, (m) => (m === 'ies' ? 'y' : 'o')).replace(/([^s])s$/, '$1');
  const wordset = (s) => new Set(RP.normalise(s).split(' ').filter(Boolean).map(sing));

  /** What's in the house right now, with "use soon" flags. */
  function stockList() {
    const rows = [];
    g().items.forEach((it) => {
      const bs = G.batches(it.id);
      const qty = bs.reduce((a, b) => a + b.qty, 0);
      if (!qty) return;
      const soonest = bs.map((b) => b.expiry).filter(Boolean).sort()[0] || '';
      const e = G.expiryInfo(soonest);
      rows.push({ it, words: wordset(it.name), soon: !!(e && e.state !== 'ok'), exp: e });
    });
    return rows;
  }
  function have(alt, stock) {
    const want = wordset(alt);
    if (!want.size) return null;
    return stock.find((s) => Array.from(want).every((w) => s.words.has(w))) || null;
  }
  /** Score one recipe: how much of it is already in the house, and does it use up food that's going off? */
  function score(r, stock) {
    const res = { r, core: 0, got: 0, missing: [], usesSoon: [], optHave: 0, rows: [] };
    r.ingredients.forEach((raw) => {
      const optional = raw.startsWith('?'), staple = raw.startsWith('~');
      const text = raw.replace(/^[?~]/, '');
      const alts = text.split('|');
      let hit = null;
      for (const a of alts) { hit = have(a, stock); if (hit) break; }
      res.rows.push({ text: alts.join(' or '), optional, staple, hit });
      if (staple) return;
      if (hit && hit.soon && !res.usesSoon.includes(hit)) res.usesSoon.push(hit);
      if (optional) { if (hit) res.optHave++; return; }
      res.core++;
      if (hit) res.got++; else res.missing.push(alts[0]);
    });
    res.pct = res.core ? res.got / res.core : 0;
    return res;
  }
  function ideas() {
    const stock = stockList();
    return allRecipes().map((r) => score(r, stock)).sort((a, b) => b.pct - a.pct || b.usesSoon.length - a.usesSoon.length || b.optHave - a.optHave || a.r.name.localeCompare(b.r.name));
  }

  /* ---------------- render ---------------- */
  function render(view, ctx) {
    ctx.title('Meals', 'Plan the week, and cook from what you have', false);
    const ws = weekStart(weekOffset);
    const days = Array.from({ length: 7 }, (_, i) => D.toInput(D.addInterval(ws, i, 'days')));
    const kits = g().kits.filter((k) => !k.delivery || k.delivery >= D.toInput(D.addInterval(new Date(), -7, 'days'))).sort((a, b) => (a.delivery || '').localeCompare(b.delivery || ''));
    const list = ideas();
    const shown = showAll ? list : list.slice(0, 9);
    const weekTitle = weekOffset === 0 ? 'This week' : weekOffset === 1 ? 'Next week' : weekOffset === -1 ? 'Last week' : `Week of ${D.fmtDate(ws)}`;
    view.innerHTML = `
      <section class="panel plan-panel">
        <div class="plan-head">
          <button class="icon-btn big" data-action="week-nav" data-d="-1" aria-label="Previous week">‹</button>
          <h3>${weekTitle}</h3>
          <button class="icon-btn big" data-action="week-nav" data-d="1" aria-label="Next week">›</button>
        </div>
        <div class="week">${days.map((d) => {
          const m = G.mealOn(d);
          const kitDay = kits.find((k) => k.delivery === d);
          const kit = m && m.kitId && g().kits.find((k) => k.id === m.kitId);
          const rec = m && m.recipeId && getRecipe(m.recipeId);
          return `
            <button class="day ${d === todayIso() ? 'today' : ''} ${m ? 'has' : ''}" data-action="plan-day" data-day="${d}">
              <span class="day-name">${esc(dayName(d))} <small>${D.fromInput(d).getDate()}</small></span>
              ${m ? `<span class="day-meal">${rec ? esc(rec.emoji) + ' ' : kit ? '📦 ' : ''}${esc(m.name)}</span>` : '<span class="day-add">＋ Plan</span>'}
              ${kitDay ? `<span class="day-kit">📦 ${esc(kitDay.provider)} arrives</span>` : ''}
            </button>`;
        }).join('')}</div>
      </section>

      ${kits.length ? `<section class="kits">${kits.map((k) => `
        <div class="kit"><span class="kit-ic">📦</span>
          <div><b>${esc(k.provider)}</b> ${k.delivery ? `· ${k.delivery >= todayIso() ? 'arriving' : 'arrived'} ${esc(dayLabel(k.delivery))}` : ''}
          <small>${k.recipes.map(esc).join(' · ') || 'No recipes listed'}</small></div>
          <button class="icon-btn" data-action="del-kit" data-id="${esc(k.id)}" aria-label="Remove">✕</button></div>`).join('')}</section>` : ''}

      <div class="row">
        <button class="btn" data-action="add-kit">📦 Add a meal-kit order</button>
        <button class="btn" data-action="new-recipe">＋ Add our own recipe</button>
      </div>

      <h3 class="group-title">What can we cook? <span>ranked by what's in stock, using up food that's going off first</span></h3>
      ${g().stock.length ? '' : '<p class="muted">Add some groceries to storage and the ideas will match what you have.</p>'}
      <div class="ideas">${shown.map(ideaCard).join('')}</div>
      ${list.length > 9 ? `<button class="btn mt" data-action="toggle-all">${showAll ? 'Show fewer' : `Show all ${list.length} recipes`}</button>` : ''}`;
  }

  function ideaCard(x) {
    const full = x.core && x.got === x.core;
    return `
      <article class="idea ${full ? 'full' : ''}">
        <button class="idea-main" data-action="view-recipe" data-id="${esc(x.r.id)}">
          <span class="idea-emoji">${esc(x.r.emoji)}</span>
          <span><b>${esc(x.r.name)}</b><small>${x.r.time ? esc(x.r.time) + ' · ' : ''}${full ? '✓ You have everything' : `You have ${x.got} of ${x.core}`}${x.r.custom ? ' · ours' : ''}</small></span>
        </button>
        <div class="meter"><i style="width:${Math.round(x.pct * 100)}%"></i></div>
        ${x.missing.length ? `<p class="idea-miss">Need: ${x.missing.map(esc).join(', ')}</p>` : ''}
        ${x.usesSoon.length ? `<p class="idea-soon">Uses up ${x.usesSoon.map((s) => esc(s.it.name.toLowerCase())).join(', ')}</p>` : ''}
        <div class="idea-actions">
          <button class="qbtn use" data-action="plan-recipe" data-id="${esc(x.r.id)}">📅 Plan it</button>
          ${x.missing.length ? `<button class="qbtn" data-action="missing-to-list" data-id="${esc(x.r.id)}">🛒 Add missing</button>` : ''}
        </div>
      </article>`;
  }

  /* ---------------- modals ---------------- */
  function planDayModal(day) {
    const cur = G.mealOn(day);
    const top = ideas().slice(0, 6);
    const kitRecipes = [];
    g().kits.forEach((k) => k.recipes.forEach((r) => kitRecipes.push({ name: r, kit: k })));
    openModal({
      title: dayLabel(day), submit: 'Save',
      body: `
        <label class="field"><span>What's for dinner?</span><input name="name" list="recipe-names" maxlength="90" value="${esc(cur ? cur.name : '')}" placeholder="e.g. Spaghetti bolognese"></label>
        <datalist id="recipe-names">${allRecipes().map((r) => `<option value="${esc(r.name)}">`).concat(kitRecipes.map((k) => `<option value="${esc(k.name)}">`)).join('')}</datalist>
        ${kitRecipes.length ? `<div class="field"><span>From meal kits</span><div class="chips">${kitRecipes.map((k) => `<button type="button" class="chip-btn" data-pick="${esc(k.name)}" data-kit="${esc(k.kit.id)}">📦 ${esc(k.name)}</button>`).join('')}</div></div>` : ''}
        <div class="field"><span>Ideas from what you have</span><div class="chips">${top.map((x) => `<button type="button" class="chip-btn" data-pick="${esc(x.r.name)}" data-recipe="${esc(x.r.id)}">${esc(x.r.emoji)} ${esc(x.r.name)} <small>${x.got}/${x.core}</small></button>`).join('')}</div></div>
        <div class="chips"><button type="button" class="chip-btn" data-pick="Leftovers">🍱 Leftovers</button><button type="button" class="chip-btn" data-pick="Takeaway night">🥡 Takeaway night</button><button type="button" class="chip-btn" data-pick="Eating out">🍽️ Eating out</button></div>
        <label class="field mt"><span>Note <i>(optional)</i></span><input name="note" maxlength="120" value="${esc(cur ? cur.note : '')}" placeholder="e.g. defrost mince in the morning"></label>
        <input type="hidden" name="kitId" value="${esc(cur ? cur.kitId : '')}">`,
      extra: cur ? '<button type="button" class="btn danger ghost" data-clear>Clear day</button>' : '',
      onMount(form, close) {
        form.addEventListener('click', (e) => {
          const b = e.target.closest('[data-pick]');
          if (!b) return;
          form.elements.namedItem('name').value = b.dataset.pick;
          form.elements.namedItem('kitId').value = b.dataset.kit || '';
          $$('.chip-btn', form).forEach((x) => x.classList.toggle('on', x === b));
        });
        const c = $('[data-clear]', form);
        if (c) c.onclick = () => { G.setMeal(day, null); close(); toast('Cleared'); };
      },
      onSubmit(form) {
        const F = (n) => form.elements.namedItem(n).value.trim();
        const rec = findRecipeByName(F('name'));
        G.setMeal(day, F('name') ? { name: F('name'), recipeId: rec ? rec.id : '', kitId: F('kitId'), note: F('note') } : null);
        toast(F('name') ? `${dayName(day, 'long')}: ${F('name')}` : 'Cleared');
      }
    });
  }

  function pickDayModal(recipe) {
    const days = Array.from({ length: 10 }, (_, i) => D.toInput(D.addInterval(new Date(), i, 'days')));
    openModal({
      title: `Plan ${recipe.name}`, noSubmit: true, noFocus: true,
      body: `<p class="muted">Which day?</p><div class="day-pick">${days.map((d, i) => { const m = G.mealOn(d); return `<button type="button" class="day-opt" data-day="${d}"><b>${i === 0 ? 'Tonight' : i === 1 ? 'Tomorrow' : esc(dayName(d, 'long'))}</b><small>${esc(D.fmtDate(D.fromInput(d)))}${m ? ` · replaces ${esc(m.name)}` : ''}</small></button>`; }).join('')}</div>`,
      onMount(form, close) {
        form.addEventListener('click', (e) => {
          const b = e.target.closest('[data-day]');
          if (!b) return;
          G.setMeal(b.dataset.day, { name: recipe.name, recipeId: recipe.id });
          close();
          toast(`${recipe.emoji} ${recipe.name} planned for ${dayName(b.dataset.day, 'long')}`);
        });
      }
    });
  }

  function missingToList(recipe) {
    const s = score(recipe, stockList());
    s.missing.forEach((m) => G.addToList({ name: m.replace(/\b\w/, (c) => c.toUpperCase()), note: 'for ' + recipe.name.toLowerCase() }));
    toast(`${plural(s.missing.length, 'item')} added to the shopping list`);
  }

  function recipeModal(id) {
    const r = getRecipe(id);
    if (!r) return;
    const s = score(r, stockList());
    openModal({
      title: `${r.emoji} ${r.name}`, submit: '📅 Plan it', wide: true, cancel: 'Close',
      body: `
        ${r.time ? `<p class="muted">${esc(r.time)}${r.custom ? ' · our recipe' : ''}</p>` : ''}
        <div class="recipe">
          <div><h4>Ingredients</h4><ul class="ings">${s.rows.map((x) => `<li class="${x.hit ? 'got' : x.staple ? 'staple' : x.optional ? 'opt' : 'need'}">
            <span>${x.hit ? '✓' : x.staple ? '·' : x.optional ? '○' : '✗'}</span> ${esc(x.text)}${x.optional ? ' <small>(optional)</small>' : ''}${x.staple ? ' <small>(cupboard staple)</small>' : ''}${x.hit && x.hit.soon ? ` <small class="soon">${esc(x.hit.exp.label.toLowerCase())}</small>` : ''}</li>`).join('')}</ul></div>
          <div><h4>Method</h4>${r.steps.length ? `<ol class="steps">${r.steps.map((st) => `<li>${esc(st)}</li>`).join('')}</ol>` : '<p class="muted">No steps added.</p>'}
          ${r.link ? `<p><a href="${esc(r.link)}" target="_blank" rel="noopener">Open the full recipe ↗</a></p>` : ''}</div>
        </div>`,
      extra: `${s.missing.length ? '<button type="button" class="btn" data-missing>🛒 Add missing</button>' : ''}<button type="button" class="btn" data-edit>${r.custom ? '✎ Edit' : '✎ Make our own version'}</button>`,
      onMount(form, close) {
        const m = $('[data-missing]', form);
        if (m) m.onclick = () => { close(); missingToList(r); };
        $('[data-edit]', form).onclick = () => { close(); recipeEditor(r.custom ? r : Object.assign({}, r, { id: '', name: r.name + ' (ours)' })); };
      },
      onSubmit(form, close) { close(); setTimeout(() => pickDayModal(r), 0); return false; }
    });
  }

  function recipeEditor(r) {
    r = r || { name: '', emoji: '🍽️', ingredients: [], steps: [], link: '', time: '' };
    openModal({
      title: r.id ? 'Edit recipe' : 'Add our own recipe', submit: 'Save recipe', wide: true,
      body: `
        <div class="grid3">
          <label class="field"><span>Name</span><input name="name" maxlength="80" value="${esc(r.name)}" required></label>
          <div class="field"><span>Emoji</span><button type="button" class="emoji-btn" data-emoji>${esc(r.emoji)}</button><input type="hidden" name="emoji" value="${esc(r.emoji)}"></div>
          <label class="field"><span>Time</span><input name="time" maxlength="20" value="${esc(r.time)}" placeholder="e.g. 30 min"></label>
        </div>
        <div class="grid2">
          <label class="field"><span>Ingredients, one per line <i>(start with ? if optional)</i></span><textarea name="ingredients" rows="9" placeholder="chicken\nrice\nonion\n?spinach">${esc(r.ingredients.join('\n'))}</textarea></label>
          <label class="field"><span>Method, one step per line</span><textarea name="steps" rows="9">${esc(r.steps.join('\n'))}</textarea></label>
        </div>
        <label class="field"><span>Link <i>(optional, e.g. the Gousto or BBC Good Food page)</i></span><input name="link" maxlength="300" value="${esc(r.link)}" placeholder="https://…"></label>`,
      extra: r.id && r.custom ? '<button type="button" class="btn danger ghost" data-del>Delete recipe</button>' : '',
      onMount(form, close) {
        $('[data-emoji]', form).onclick = () => UI.pickEmoji(form.elements.namedItem('emoji').value, (e) => { form.elements.namedItem('emoji').value = e || '🍽️'; $('[data-emoji]', form).textContent = e || '🍽️'; }, { title: 'Recipe emoji', allowNone: false });
        const d = $('[data-del]', form);
        if (d) d.onclick = () => { close(); confirmModal(`Delete ${r.name}?`, 'Planned days keep their name.', 'Delete', () => { G.deleteRecipe(r.id); toast('Recipe deleted'); }); };
      },
      onSubmit(form) {
        const F = (n) => form.elements.namedItem(n).value;
        if (!F('name').trim()) return 'Give it a name.';
        const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);
        const link = F('link').trim();
        if (link && !/^https?:\/\//i.test(link)) return 'Links need to start with https://';
        G.saveRecipe({ id: r.id || undefined, name: F('name'), emoji: F('emoji'), time: F('time'), ingredients: lines(F('ingredients')), steps: lines(F('steps')), link });
        toast('Recipe saved');
      }
    });
  }

  /* ---------------- meal-kit orders ---------------- */
  function addKit() {
    window.Spending.scanImages({
      title: '📦 Add a meal-kit order',
      intro: 'Screenshot the order confirmation email (Gousto, HelloFresh…) and choose it here, or paste the email text. The app picks out the recipes and delivery day, then you check them.',
      pasteLabel: 'Paste the email text instead',
      onText: (text) => reviewKit(RP.parseMealKit(text))
    });
  }

  function reviewKit(parsed) {
    const start = parsed.delivery || todayIso();
    const dayOpts = (sel) => `<option value="">Not planned</option>${Array.from({ length: 8 }, (_, i) => D.toInput(D.addInterval(D.fromInput(start), i, 'days'))).map((d) => `<option value="${d}" ${d === sel ? 'selected' : ''}>${esc(dayLabel(d))}</option>`).join('')}`;
    const recipes = parsed.recipes.length ? parsed.recipes : ['', '', ''];
    const row = (name, i) => `<div class="kit-row"><input data-r value="${esc(name)}" placeholder="Recipe name" aria-label="Recipe"><select data-day aria-label="Day">${dayOpts(name ? D.toInput(D.addInterval(D.fromInput(start), i, 'days')) : '')}</select></div>`;
    openModal({
      title: '📦 Check the order', submit: 'Save & plan', wide: true, noFocus: true,
      body: `
        <div class="grid2">
          <label class="field"><span>Who's it from?</span><input name="provider" list="kit-list" value="${esc(parsed.provider)}" placeholder="e.g. Gousto"></label>
          <label class="field"><span>Delivery day</span><input type="date" name="delivery" value="${esc(parsed.delivery)}"></label>
        </div>
        <datalist id="kit-list"><option value="Gousto"><option value="HelloFresh"><option value="Mindful Chef"><option value="Green Chef"><option value="Simply Cook"></datalist>
        <p class="muted">${parsed.recipes.length ? `Found ${plural(parsed.recipes.length, 'recipe')}. Fix anything that's wrong, and pick a day for each.` : 'Couldn\'t spot the recipes, so type them in.'}</p>
        <div class="kit-rows">${recipes.map(row).join('')}</div>
        <button type="button" class="qbtn" data-more>＋ Another recipe</button>`,
      onMount(form) { $('[data-more]', form).onclick = () => $('.kit-rows', form).insertAdjacentHTML('beforeend', row('', 99)); },
      onSubmit(form) {
        const F = (n) => form.elements.namedItem(n).value;
        const rows = $$('.kit-row', form).map((r) => ({ name: $('[data-r]', r).value.trim(), day: $('[data-day]', r).value })).filter((r) => r.name);
        if (!rows.length) return 'Add at least one recipe.';
        const kit = G.addKit({ provider: F('provider'), delivery: F('delivery'), recipes: rows.map((r) => r.name) });
        rows.forEach((r) => { if (r.day) G.setMeal(r.day, { name: r.name, kitId: kit.id }); });
        toast(`${kit.provider} order saved${kit.delivery ? ` · arriving ${dayName(kit.delivery, 'long')}` : ''}`);
      }
    });
  }

  /** For the home screen. */
  function tonight() { return G.mealOn(todayIso()); }
  function nextKit() { return g().kits.filter((k) => k.delivery && k.delivery >= todayIso()).sort((a, b) => a.delivery.localeCompare(b.delivery))[0] || null; }

  const actions = {
    'week-nav': (el) => { weekOffset += Number(el.dataset.d); window.dispatchEvent(new Event('hashchange')); },
    'plan-day': (el) => planDayModal(el.dataset.day),
    'plan-recipe': (el) => pickDayModal(getRecipe(el.dataset.id)),
    'view-recipe': (el) => recipeModal(el.dataset.id),
    'missing-to-list': (el) => missingToList(getRecipe(el.dataset.id)),
    'new-recipe': () => recipeEditor(),
    'add-kit': addKit,
    'del-kit': (el) => confirmModal('Remove this order?', 'Days planned from it are cleared too.', 'Remove', () => G.deleteKit(el.dataset.id)),
    'toggle-all': () => { showAll = !showAll; window.dispatchEvent(new Event('hashchange')); }
  };

  window.Meals = { render, actions, ideas, tonight, nextKit, score, stockList, allRecipes };
})();
