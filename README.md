# 🏡 Our Home (Chore Tiles)

A household app with a Windows 8 "Start screen" tile layout, in sage green and pastels.
It has two parts, picked from the top menu:

- **🧹 Chores**: rooms, jobs, how often they're due, and what's overdue.
- **🧺 Groceries**: what's in the fridge and cupboards, what's running low or needs using up, and a shopping list you can share as an image.

![Home](docs/hub.png)

The top of every screen is the same:
1. **Greeting** (Good morning / afternoon / evening ♡ + date).
2. **Menu row:** big 🏠 Home · Chores · Groceries buttons. It stays stuck to the top as you scroll.

<img src="docs/mobile.png" width="300" alt="On a phone">

## 📝 Notepad

The third section in the top menu. Make a **topic** (e.g. *Movies to watch*, *Gift ideas*, *Places to go*) and either of you adds notes to it.
- **Adding notes:** Enter adds a note. Pasting a list with blank lines between items adds them all at once.
- **Ticking off:** tick notes off as you go (ticked ones fold away), or switch tick boxes off for plain notes.
- **Who and when:** each note shows who added it and when. Tap a note to edit it.
- **Notifications:** when sharing is set up, the other phone gets *"📝 Sam added "Dune: Part Two""* (it can be switched off in notification settings).
- **Tiles:** topics are tiles like rooms, with their own colours, icons and sizes, and you can drag them into any order.

## Make it yours: colours, emojis & text

**Settings → Text** changes the writing in three groups (headings & titles, everyday text, text on tiles), each with its own font (12 to pick from, including rounded, handwritten, elegant and typewriter styles), size, **bold**, *italic*, underline and colour.

**Each room, storage space and notepad topic can have its own text style too.** Open its settings and expand *Text on this tile*, then tick *Give this one its own font, size and colour*. It shows on its tile and at the top of its page, e.g. a big green Bedroom and a small blue Bathroom. Untick it to go back to the app-wide style.

**Settings → Colours** lets you change every colour in the app: background, cards, side menu, buttons, Home / Chores / Groceries, and the hub tiles.
Text colours adjust themselves so everything stays readable.

- **Quick themes:** Sage & cream, Blush, Aqua & sky, Khaki & olive, Nude & rouge, Olive night (dark).
- **Colour picker:** her 12-colour palette, a full **colour chart** (drag to pick any colour), a row of lighter/darker **shades**, a hex box, and recently used colours. It's also used for room and storage tile colours (🎨 swatch).
- **Menu emojis:** pick the emoji for Home, Chores, Groceries, Settings, Rooms, Due list, History, Storage, Shopping list and Item memory, from a grid or by typing any emoji. Room and storage tiles get the same picker (＋ button).

![Colour picker](docs/colours.png)

## Chores

- **Rooms as live tiles.** Each room is a coloured tile with its own icon and size, and it cycles through what's due next. Drag a tile to reorder it.
- **Jobs** (change sheets, hoover, dust…) with a description and frequency (every N days, weeks or months).
- Each job shows `2 days overdue`, `Due today` or `Due in 5 days`, when it was last done and when it's next due.
- **✓ Done** records the clean with a level (🧽 Quick, 🧹 Standard, ✨ Deep) and sets the next due date one full cycle away. You can back-date it and undo it.
- **Log a clean** ticks off several jobs at once and records when the room was last cleaned.
- **Shared jobs:** apply a job to several rooms, with the same frequency or a different one per room.
- **Due list** for the whole house, plus a **History** of everything done.

| Room view | Marking a job done |
|---|---|
| ![Room](docs/room.png) | ![Done](docs/done.png) |

## Groceries

![Groceries](docs/groceries.png)

How the stock tracking works:

1. **Storage spaces** (Fridge, Freezer, Pantry, Snacks…) are tiles, like rooms. Each is a fridge, freezer or cupboard, which helps guess how long things keep.
2. **Item memory.** Every item you add is remembered for good: how it's sold (a 568 ml *pint*), the portion you usually use (200 ml), how long it keeps, where it lives, and how often you buy it. When milk runs out it isn't forgotten. It moves to "Used up" and the shopping list still knows it, even if you don't need it again for weeks.
3. **Stock** is what's actually in the house: amounts plus an *optional* use-by date.

Using it:

- **− 200 ml** takes off one portion. **＋ pint** adds another pack. Tap an item to use a custom amount, mark it "used it all", or fix amounts and dates. Everything can be undone.
- **Expiry dates are gentle.** About 60 common foods get a rough auto date (milk ~7 days, chicken ~2, freezer ~3 months). Unknown items get no date, and a blank date never nags. If you type your own date, the app learns that shelf life for next time. Past-date items say *"give it a check"* rather than shouting.
- Items that are **low** (below a level you can set) or **past/near their date** are flagged on the storage tile and in the sidebar.

![Fridge](docs/fridge.png)

### Shopping list

- **Add items by typing.** Remembered items autocomplete.
- **Suggestions** from your stock: *"Run out"*, *"Running low · 150 ml left"*, *"Usually bought every ~7 days"*. You can **＋ Add** it, choose **Not this week** (it's asked about again in 7 days), or **✕** never suggest it.
- **Grouping.** The list is grouped by where things live (Fridge, Pantry…).
- **📤 Share as image.** On a phone this opens the share sheet (Messages, WhatsApp…). On a computer it downloads a PNG. **Copy as text** is there too.
- **🧺 Put ticked away.** After shopping, tick what you bought and press this. It goes into stock in its usual place with an auto use-by date.

![Shopping list](docs/list.png)

### 🧾 Scan receipts (free, on your phone)

**Groceries → Scan a receipt.** Take a photo of a paper receipt, or choose a screenshot of an online order. Free on-device text reading (Tesseract.js) picks out the shop, date, total and each line.
Nothing is uploaded: the text reader downloads once (about 10 MB) the first time you scan.

- **Receipt abbreviations** are expanded ("CHKN BRST FLLTS" → Chicken breasts).
- **Own-brand names are recognised.** Aldi and Lidl brands are stripped, so *"Cowbelle SS Milk"* → Milk and *"Flaked Corn Pieces"* → **Cornflakes**.
- **Clubcard and Nectar prices** are taken off the line above, and repeated lines are merged.
- **Review screen.** Before anything is saved you can untick lines, fix names (pick from the list to link to a known item), and choose a storage place. Fridge or cupboard is suggested; carrier bags start unticked.
- **Your fixes are remembered**, so the same receipt line is matched automatically next time, at any shop.
- **Saving** adds everything to stock with auto use-by dates and logs the prices.

![Receipt review](docs/receipt.png)

### 💷 Spending

- This week, this month vs last month, and your typical week.
- Bar charts for the last 8 weeks and the last 6 months, plus spend by shop.
- **Price changes:** items costing more (or less) in the last 30 days than before.
- **Cheaper at…:** the same item at different shops, e.g. *Cornflakes: Aldi £1.15 · Tesco £2.40, save £1.25 at Aldi*.
- Every receipt can be opened or deleted. **Add a shop without a receipt** if you just want to log the total.

![Spending](docs/spending.png)

### 🍝 Meals

- **Week planner:** tap a day to set dinner, from recipes, meal-kit recipes, ideas from your stock, or anything you type ("Leftovers", "Takeaway night"). Tonight's meal shows on the home screen.
- **What can we cook?** 28 built-in everyday recipes plus your own, ranked by how much you already have, with recipes that use up food going off first. **Add missing** puts what you need on the shopping list. **Plan it** puts it on a day.
- **Meal kits (Gousto, HelloFresh…):** screenshot the order email or paste its text. The app picks out the recipes and delivery day, you check them, and they're planned across the week. The delivery shows on the planner and home screen.
- **Your own recipes:** ingredients (one per line, `?` for optional), method and a link. You can also *make your own version* of any built-in recipe.

![Meals](docs/meals.png)

## Run it

Easiest: **double-click `index.html`**. Or serve it with `npm start` (http://localhost:5173) or `python3 -m http.server`.
**Settings → Load sample home / Load sample kitchen** fills it with example data.

## Put it on GitHub + host it free (GitHub Pages)

1. Create a **public** repo on github.com (don't add a README).
2. **Upload files:** drag in everything *inside* this folder so `index.html` is at the top level, then commit.
3. **Settings → Pages → Source: Deploy from a branch → `main` / `(root)` → Save.**
4. Wait about a minute. The link is `https://<you>.github.io/<repo>/`.
5. On the repo's front page, use **⚙ next to About → tick "Use your GitHub Pages website"** to show the link there.

On a phone, open the link and choose **Add to Home Screen**. It installs with the little green house-and-hearts icon.

(Alternatively, set the Pages source to **GitHub Actions**. Then `.github/workflows/pages.yml` runs the tests and deploys on every push.)

## Where is the data? Sharing between two phones

On its own, everything is saved on the phone (`localStorage`). To share one home live between two phones, follow **[SUPABASE-SETUP.md](SUPABASE-SETUP.md)** (free, about 15 minutes). Both phones then see each other's changes within seconds (*"Sam added Milk to the list"*), work offline and catch up, and share the same Heads-up alerts. The database script is `supabase/setup.sql`.

## Project structure

```
index.html             App shell: sidebar, top menu (Home · Chores · Groceries), main view
css/styles.css         Metro tiles, colour variables, pickers, responsive / phone layout
js/dates.js            Scheduling maths (tested)
js/foods.js            Typical pack sizes / portions / shelf life for common foods (tested)
js/store.js            Core data + chores model, persistence, backups
js/grocery-store.js    Groceries model: places, item memory, stock, list, suggestions
js/ui.js               Shared helpers: modals, toasts, tile forms, routing
js/customise.js        Colours, presets, colour-chart picker, emoji picker
icons/                 App icon (house + hearts) in all sizes
js/chores.js           Chores screens
js/groceries.js        Groceries screens + shopping-list image export
js/receipt-parse.js    Receipt & meal-kit email reading rules: own-brand dupes, abbreviations (tested)
js/spending.js         Receipt scanning (Tesseract.js OCR) + Spending screen
js/meals-data.js       Built-in recipes
js/meals.js            Week planner, meal kits, 'what can we cook?'
js/notes.js            Notepad: shared topics and notes
js/sync.js             Two-phone sharing via Supabase (optional)
supabase/setup.sql     Database script for Supabase (paste into SQL Editor)
supabase/notifications.sql        Notifications add-on script
supabase/functions/notify/index.ts  Edge Function that sends notifications (Web Push, morning summary)
js/app.js              Hub, sidebar, settings, events
sw.js / manifest       Offline + install to home screen
tests/                 `npm test`
```

## Roadmap ideas

- [x] Sync between both phones (Supabase)
- [x] Lock-screen notifications (Part 2 of SUPABASE-SETUP.md)
- [ ] Barcode scanning to add groceries
- [ ] "Who did it" per person
- [ ] Meal ideas from what's about to go off
- [ ] Notifications for overdue chores / use-today food

## License

MIT
