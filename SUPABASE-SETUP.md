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

You don't have to copy them neatly. In step 5 there's one box in the app you paste everything into, and it picks out what it needs and shows a green tick for each. On a computer, paste them into a message to yourself so you can copy them again on your phone.

### 3a. Project URL: the Connect box, Framework tab

1. At the very top of your project page, tap **Connect**. A panel called **Connect to your project** opens.
2. It has a row of five boxes: Framework, Server, Direct, ORM, MCP. Tap the **first** one, **Framework** (*Use a client library*). Ignore the other four.
3. Lower down there's a dark box of code text. Somewhere in it is an address ending `.supabase.co`. Copy the whole box (its copy button, or select all and copy). The app finds the address itself.

Copied from the wrong tab? It usually still works: the app can also read the project code out of the Direct and ORM text.

### 3b. Publishable key: Project Settings, API Keys

1. Close the Connect panel (**X**, top right).
2. At the **bottom** of the left-hand menu, tap the **gear icon** (**Project Settings**).
3. In the settings menu, tap **API Keys**.
4. In the **Publishable key** section (the value starts `sb_publishable_`), tap the copy icon.
5. No publishable key there? Tap **Create new API keys** first, then copy.

Don't copy anything from **Secret keys**. If one is pasted by mistake, the app ignores it and warns you.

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
3. Under **Setting it up on the first phone**, paste everything you copied in step 3 into the big box, both bits one after the other. Wait for two green ticks (**Project URL** and **Publishable key**), then tap **Connect**.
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
- **Lock-screen notifications:** see Part 2 below.

# Part 2: Phone notifications

About 10 minutes, once. Afterwards each phone can buzz when the other person adds to the shopping list or does a chore, when something runs low or out, and with a morning summary (chores due, food to use today, what's low, tonight's meal). Do Part 1 first, and upload the newest zip to GitHub (it adds `supabase/notifications.sql` and `supabase/functions/notify/index.ts`).

Each iPhone needs **iOS 16.4 or newer** (Settings, then General, then About) and must use the app from its **Home Screen icon**.

## N1. Run the notifications script

1. GitHub: **supabase**, then **notifications.sql**, then **Copy raw file**.
2. Supabase: **SQL Editor**, then **+ New query**, paste, then **Run** (if warned, **Run this query**).
3. Done when it says **Success. No rows returned**.

## N2. Add the "notify" function

1. GitHub: **supabase**, then **functions**, then **notify**, then **index.ts**, then **Copy raw file**.
2. Supabase left menu: **Edge Functions**, then **Deploy a new function**, then **Via Editor**.
3. Delete all the example code and paste the copied file instead.
4. Name the function exactly `notify` (all lowercase).
5. **Deploy function** and wait until it's deployed.

It creates its own keys, so there's nothing else to copy.

## N3. Switch off "Verify JWT" for that function

The morning summary is started by a timer, not a signed-in person, and Supabase's default check would block it. The function checks every request itself.

1. **Edge Functions**, then tap **notify**, then the **Details** tab.
2. Switch **Verify JWT** (may say *Verify JWT with legacy secret* / *Enforce JWT verification*) **off**.
3. **Save** if there's a save button.

Skipping this still lets "Sam added milk" alerts work, but not morning summaries. The app warns you in Settings if it's still on.

## N4. Turn notifications on, on each phone

1. Home Screen app, then **Settings**, then **Share between phones**.
2. **Notifications on this phone**, then **Turn on notifications**, then **Allow**.
3. **Send me a test**, then lock the phone. It should arrive within seconds.
4. Tick what you want and pick the morning summary time (UK time).

| Notification | When | Who gets it |
| --- | --- | --- |
| Shopping list | One of you adds something | The other person |
| Chores | One of you ticks off a chore | The other person |
| Running low | Using something takes it below its "low" level, or it runs out | The other person |
| Morning summary | Your chosen time, only if there's something to say | Each phone that has it ticked |

**If it isn't working**

- No "Allow" pop-up: you're in Safari. Open the app from the Home Screen icon.
- Tapped Don't Allow: iPhone **Settings**, then **Notifications**, then **Our Home**, then **Allow Notifications**, then **Turn on notifications** again.
- "The notify function isn't set up yet": redo N2, and check the name is exactly `notify`.
- Warning about morning summaries: do N3, then **Turn on notifications** again.
- Test "sent" but nothing appears: check Focus or Do Not Disturb, and lock the phone (iPhone hides them while you're in the app).
