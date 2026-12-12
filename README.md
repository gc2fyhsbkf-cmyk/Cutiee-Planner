# 💖 Chore Tiles

A household chore tracker with a pink, Windows 8 "Start screen" tile layout.
Add rooms, add jobs to them (change sheets, hoover, dust…), set how often each job
should happen, then hit **✓ Done**. The app shows what's overdue and resets the timer for you.

![Home screen](docs/home.png)

## Features

- **Rooms as live tiles.** Each room is a coloured tile. Pick the colour (lots of pinks, or any custom colour), an icon and a tile size (small, square, wide, tall or large). The tiles cycle through what's due next, the same way Windows 8 live tiles did. Drag a tile to reorder it.
- **Jobs per room** with a name, description and frequency (every N days, weeks or months).
- **Overdue tracking.** Each job shows `2 days overdue`, `Due today` or `Due in 5 days`, plus when it was last done and when it's next due.
- **✓ Done button.** Records the clean and sets the next due date one full cycle from that day. You can back-date it ("I did this yesterday") and **Undo** it.
- **Cleaning levels:** 🧽 Quick tidy · 🧹 Standard clean · ✨ Deep clean, recorded on every completion.
- **Log a whole-room clean.** Tick off several jobs at once and record when the room was last cleaned and how thoroughly.
- **Shared jobs across rooms.** When you add a job you can apply it to other rooms too, using one frequency for all of them or a separate frequency for each room. Each room still keeps its own timer.
- **Due list.** Every job in the house grouped by Overdue, Today, Next 7 days and Later.
- **History** of everything done, with level and notes.
- **Sidebar** for system controls: live overdue / today / this-week counts, quick add, settings, backup export and import.
- **Two themes:** 🌸 Blush (light) and 🍇 Berry (dark).
- Works on phones (the sidebar becomes a drawer), can be installed to the home screen (PWA) and works offline.
- No build step, no dependencies, no account. It's plain HTML, CSS and JS.

| Room view | Marking a job done |
|---|---|
| ![Room](docs/room.png) | ![Done](docs/done.png) |

## Run it

Easiest: **double-click `index.html`**. It runs straight from the file.

Or serve it locally:

```bash
npm start          # serves on http://localhost:5173 (needs Node)
# or
python3 -m http.server 5173
```

Click **Try a sample home** to see it filled in.

## Put it on GitHub + host it free (GitHub Pages)

```bash
git init
git add .
git commit -m "Chore Tiles"
git branch -M main
git remote add origin https://github.com/<you>/chore-tiles.git
git push -u origin main
```

Then, on GitHub, go to **Settings → Pages → Build and deployment → Source: GitHub Actions**.
The included workflow (`.github/workflows/pages.yml`) runs the tests and deploys on every push to `main`.
Your app will be at `https://<you>.github.io/chore-tiles/`. On a phone, open that link and choose
"Add to Home Screen".

## Where is the data?

Everything is saved in the browser's `localStorage`, on that device, in that browser.
That means:

- Two phones **don't sync automatically**. Use **Export backup** / **Import backup** (sidebar or Settings) to copy everything across.
- Clearing browser data wipes it, so export a backup now and then.

Shared syncing between two people is the obvious next step. See the roadmap below.

## Project structure

```
index.html              App shell: sidebar (left), top bar + main view (right)
css/styles.css          Metro/Windows 8 tile styling, pink themes, responsive layout
js/dates.js             Scheduling maths: next due, overdue labels, frequencies (tested)
js/store.js             Data model, localStorage persistence, sample data
js/app.js               Views (home tiles, room, due list, history, settings), modals, events
sw.js                   Offline support (network-first)
manifest.webmanifest    Install-to-home-screen metadata
tests/dates.test.js     Unit tests: `npm test`
.github/workflows/      CI: test + deploy to GitHub Pages
```

### Data model

```js
room = { id, name, color, icon, size, log: [{ id, at, level, note }] }   // room-level "Log a clean"
task = { id, groupId, roomId, name, description,
         frequency: { value: 1, unit: 'weeks' },                          // days | weeks | months
         startDate: '2026-12-12',                                          // first due date if never done
         history: [{ id, at, level: 'quick' | 'standard' | 'deep', note }] }
```

`nextDue = lastDone + frequency`, or `startDate` if the job has never been done.
Jobs created together for several rooms share a `groupId`. That's how the app knows they're
"linked" and can offer to edit or delete them across all those rooms.

## Roadmap ideas

- [ ] Sync between both your phones (Supabase / Firebase, with a household share code)
- [ ] "Who did it" per person + a little leaderboard
- [ ] Push notifications for overdue jobs
- [ ] Snooze / skip a cycle
- [ ] Streaks and a monthly "cleanliness" heatmap per room

## License

MIT
