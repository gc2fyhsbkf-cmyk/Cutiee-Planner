# Our Home: two-phone setup guide

About 15 minutes, once. Afterwards both phones share one home: anything either of you adds, ticks off or changes shows up on the other phone within a second or two. Free.

## Before you start

- **Upload the newest version of the app to GitHub first** (replace all the old files). It includes a `supabase` folder with `setup.sql` in it.
- **Both of you: put the app on your Home Screen.** In Safari, open the app's link, tap **Share** (square with an arrow), then **Add to Home Screen**.
- **Always use the app from the Home Screen icon, not Safari.** iPhone keeps the two completely separate. If you set up sharing in Safari, the Home Screen app won't know about it.
- Steps 1–4 are easiest on a computer (copying and pasting). Steps 5–6 happen on the phones.
- Have your Passwords app handy: you'll make one Supabase password and one app password each.

## Step 1: Make a free Supabase account and project

1. Go to **supabase.com** and tap **Start your project**.
2. Choose **Continue with GitHub** (quickest, as you already have GitHub); an email sign-up works too.
3. If asked to make an **organisation**: any name (e.g. *Home*), **Personal**, **Free** plan.
4. Tap **New project**:
   - **Name:** `our-home`
   - **Database password:** tap **Generate a password** and save it in your Passwords app (the app never asks for it).
   - **Region:** London (or nearest to you).
   - Leave every other option as it is.
5. Tap **Create new project** and wait 1–2 minutes.

Done when you see your project's home page with a menu down the left.

## Step 2: Run the setup script

1. In a new tab, open your app's repository on **GitHub**, then the **supabase** folder, then **setup.sql**.
2. Top right of the file: tap **Copy raw file** (two overlapping squares).
3. In Supabase, tap **SQL Editor** in the left menu (the `>_` icon).
4. Tap **+ New query**.
5. Paste into the empty box. The last line should say *Done! You should see "Success. No rows returned"*. If not, copy again.
6. Tap **Run** (or Ctrl+Enter / Cmd+Enter).
7. If a warning mentions a *destructive operation*, tap **Run this query**. The script just tidies up after itself and deletes none of your data.

Done when the bottom says **Success. No rows returned**. Running it twice is fine.

## Step 3: Copy the Project URL and the Publishable key

Paste both into a note for step 5.

| What | Looks like | Where |
| --- | --- | --- |
| **Project URL** | `https://abcdefghijklmnop.supabase.co` | Tap **Connect** at the top of the project. Or **Project Settings** (gear, bottom-left), then **Data API**. |
| **Publishable key** | `sb_publishable_…` | Same **Connect** box. Or **Project Settings**, then **API Keys**, then **Publishable key**, then copy (tap **Create new API keys** first if there isn't one). |

- **Only ever copy the Publishable key.** Never copy anything called **secret** (`sb_secret_…`) or **service_role**. The app refuses those anyway.
- The publishable key is meant to live inside apps. It's safe because the step 2 script locks the data down to members only.
- Can't find the URL? Your browser's address bar in Supabase shows `/project/abcdefghijklmnop`. The URL is `https://` + that code + `.supabase.co`. The app also accepts just the code.

## Step 4: Turn off "Confirm email"

On the free plan Supabase only emails people on your Supabase team, so your partner's confirmation email would never arrive. You'll both use email + password instead, and no emails are sent.

1. Left menu: **Authentication**.
2. **Sign In / Providers** (older screens: **Providers**).
3. Tap **Email**.
4. **Enable Email provider**: **on**.
5. **Confirm email**: **off**.
6. **Save**.

That's everything in Supabase.

## Step 5: Your phone (the one with your data)

Whatever is on this phone becomes the shared home.

1. Open the app **from the Home Screen icon**.
2. **☰**, then **Settings**, then scroll to **Share between phones**.
3. Under **Setting it up on the first phone**, paste the **Project URL** and **Publishable key**. Tap **Connect**.
4. Type **your name** (shown on the other phone, e.g. *"Sam added milk"*), your **email**, and a **new password** of 6+ characters (save it).
5. **Create account**.
6. **Start our shared home**, and wait a few seconds while it uploads.
7. The top of the app shows **Shared · live**.
8. Tap **Copy setup code for the other phone** and send it to your partner by WhatsApp or text. It's one long line starting `OURHOME-`; send all of it.

Only send the setup code to your partner.

## Step 6: Your partner's phone

Anything already on this phone is replaced by the shared home.

1. Add the app to the Home Screen and open it **from the icon**.
2. In the message, press and hold the setup code, then **Copy**.
3. **☰**, then **Settings**, then **Share between phones**.
4. **I've been sent a setup code**, paste it, then **Continue**.
5. Her **name**, **email**, and **her own password** (6+ characters). **Create account**.
6. **Join home …** (if asked *Join the shared home?*, tap **Join**).
7. Everything appears, and the top shows **Shared · live**.

## Check it works

Add *Milk* to the shopping list on one phone. It appears on the other within seconds, with *"Sam added Milk to the list"*. Tick off a chore and the other phone says *"Ellie did …"*.

Everything is shared: rooms, jobs and history, storage and stock, the shopping list, receipts and spending, meals and recipes, and colours and emojis. The **Heads up** strip on Home is the same on both phones.

| Label at the top | Means |
| --- | --- |
| Shared · live | All good. |
| Syncing… | Catching up, a second or two. |
| Offline: will catch up | No internet or the app was asleep. Keep using it; changes are sent when it can. |
| Not signed in | Settings, then Share between phones, then sign in. |

If you both change the same thing while one phone is offline, the last change to arrive wins. Different things never clash.

## If something goes wrong

| The app says | What to do |
| --- | --- |
| *The Project URL should look like…* | Copy it again (step 3): `https://` … `.supabase.co`, no spaces. |
| *That isn't the publishable key* | Copy the one starting `sb_publishable_`. |
| *The key doesn't look right* | Copy the Publishable key again, all of it. |
| *Couldn't reach Supabase* | Check internet, then the URL. Paused project? See below. |
| *The database isn't set up yet* | Redo step 2 and look for **Success**. |
| *Supabase wants the email confirmed first* | Do step 4, then tap **Sign in**. |
| *That email already has an account* | Tap **Sign in** instead. |
| *That email and password don't match* | Check for typos, or **Create account** if new. |
| *No home found with that code* | The setup code was cut off. Copy the whole line again. |
| Set up in Safari, Home Screen app doesn't know | Redo step 5/6 inside the Home Screen app. |
| Changes stopped appearing | Open the app on both phones, or Settings, then **Sync now**. |

**Stop sharing on this phone** (in Settings) disconnects safely and keeps this phone's copy, so you can always start over.

## Good to know

- **Pausing:** if nobody uses the app for about a week, the free project pauses (with a warning email first). Just using the app prevents it. If it does pause, sign in at supabase.com and **Restore** it; your data is kept.
- **Backups:** no automatic backups on the free plan. Do **Settings**, then **Export backup** monthly.
- **Extra lock (optional, after you've both joined):** Supabase, then **Authentication**, then **Sign In / Providers**, then switch off **Allow new users to sign up**.
- **New phone later:** Home Screen, then Settings, then Share between phones, then paste a fresh setup code and **Sign in** with your existing email and password.
- **Lock-screen notifications** aren't switched on yet. They need one more small Supabase piece and can be added later.
