# 🌿 Chore Tiles

A household app with a Windows 8 "Start screen" tile layout, in sage green and pastels.
It has two parts, picked from the top menu:

- **🧹 Chores**: rooms, jobs, how often they're due, and what's overdue.
- **🧺 Groceries**: what's in the fridge and cupboards, what's running low or needs using up, and a shopping list you can share as an image.

![Home](docs/hub.png)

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

## Run it

Easiest: **double-click `index.html`**. Or serve it with `npm start` (http://localhost:5173) or `python3 -m http.server`.
**Settings → Load sample home / Load sample kitchen** fills it with example data.

## Put it on GitHub + host it free (GitHub Pages)

1. Create a **public** repo on github.com (don't add a README).
2. **Upload files:** drag in everything *inside* this folder so `index.html` is at the top level, then commit.
3. **Settings → Pages → Source: Deploy from a branch → `main` / `(root)` → Save.**
4. Wait about a minute. The link is `https://<you>.github.io/<repo>/`.
5. On the repo's front page, use **⚙ next to About → tick "Use your GitHub Pages website"** to show the link there.

On a phone, open the link and choose **Add to Home Screen**.

(Alternatively, set the Pages source to **GitHub Actions**. Then `.github/workflows/pages.yml` runs the tests and deploys on every push.)

## Where is the data?

Everything is saved in the browser (`localStorage`) on that device. Two phones **don't sync automatically**, so use **Export backup / Import backup** to copy data across. Shared syncing (for example Supabase with a household code) is the natural next step.

## Project structure

```
index.html             App shell: sidebar, top menu (Home · Chores · Groceries), main view
css/styles.css         Metro tiles, sage/pastel themes (light + dark), responsive layout
js/dates.js            Scheduling maths (tested)
js/foods.js            Typical pack sizes / portions / shelf life for common foods (tested)
js/store.js            Core data + chores model, persistence, backups
js/grocery-store.js    Groceries model: places, item memory, stock, list, suggestions
js/ui.js               Shared helpers: modals, toasts, tile forms, routing
js/chores.js           Chores screens
js/groceries.js        Groceries screens + shopping-list image export
js/app.js              Hub, sidebar, settings, events
sw.js / manifest       Offline + install to home screen
tests/                 `npm test`
```

## Roadmap ideas

- [ ] Sync between both phones
- [ ] Barcode scanning to add groceries
- [ ] "Who did it" per person
- [ ] Meal ideas from what's about to go off
- [ ] Notifications for overdue chores / use-today food

## License

MIT
