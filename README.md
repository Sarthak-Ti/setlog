# Setlog

A mobile-first workout notebook at https://sarthak-ti.github.io/setlog/. React, TypeScript, Tailwind, Lucide, Supabase, IndexedDB, and a scoped offline service worker. No bodyweight tracking.

## One-time account setup

In Supabase project molwpkgekfvykaorgfyx, open Authentication → URL Configuration. Set Site URL to https://sarthak-ti.github.io/setlog/ and add that exact URL to Redirect URLs. The integration does not expose Auth configuration, so this dashboard step must be completed by the project owner.

Open Setlog, choose Create an account, use the email associated with your Supabase organization, and confirm the email. Supabase’s default mail service only sends to organization-member addresses; other recipients require a custom SMTP provider. Then sign in and add the app to your phone’s home screen. Your Setlog password is yours; do not share it with an assistant.

## Storage and sync

Every change saves to account-scoped IndexedDB first, with localStorage fallback. The cloud stores a private JSON notebook behind Supabase Auth and row-level security. Only a public publishable key is in the repository. No database password or service-role key belongs in the frontend.

Sync runs after edits, on reconnect, on returning to the app, and once a minute while open. Revision-checked writes prevent overwriting another device’s changes. Independent history/library/settings edits can merge. Conflicting active-workout or queue edits require an explicit choice; the other copy downloads first. The device-only notebook remains separate from signed-in accounts. JSON export/import transfers a notebook; CSV is a history export.

The service worker and manifest are scoped to /setlog/. They do not control the existing academic website. Open online once and wait for Settings to say the offline app is ready. The timer catches up after locking your phone, but background chime/vibration is browser-dependent.

## Earlier versions

**Settings → Earlier versions** lists copies of the notebook. The first change of each day keeps the notebook as that day started, for the last 30 days used. Another 10 copies come from moments just before something large: restoring a backup, merging exercises, deleting a session, choosing a side in a sync conflict, or going back a version. Opening a copy shows which sessions would go and which would return. Restoring one offers Undo, keeps the present notebook first, and syncs to other devices like any other change.

Copies stay on the device that made them, in their own IndexedDB database (`setlog-versions`), and clearing the browser's data removes them. They are not a replacement for an exported backup. Failing to keep a copy never blocks saving. If the saved notebook can't be opened, the same list and **Restore backup** are offered instead, and the unreadable record is set aside under `<account>:damaged`.

## Workout logging

Checking off a strength set carries its weight to the next unfinished set of that exercise, including over a previous-workout suggestion. A weight you explicitly edited in the current session is preserved. Reps and completed sets stay unchanged; unchecking a set does not carry its weight forward.

Before finishing a strength workout, use **Add cardio** below the exercises. Its fields save with the unfinished workout across reloads. **Finish workout** saves strength and cardio together. Cardio days and additional cardio share the same choices: Run, Elliptical, or **Other** for any type you name. Types you have logged stay in the list, and the last one used is selected first. Each supports duration, optional distance in your selected unit, and optional average heart rate. Older “Zone 2 Elliptical” entries are read as Elliptical. Extra cardio is a linked history session and syncs, exports, and contributes to daily totals without advancing the queue again.

Tap an exercise's name to open its page with its chart, history, note and settings; the back arrow returns to the same place in the workout.

Use **⋯ → Open last workout** on Today, any History row, or an exercise's session list to edit saved sets, notes, or cardio. You can correct the date or delete the session. Changes leave a workout in progress and the queue in place; an untouched next workout refreshes its suggestions. If another device changes the same session while the editor is open, reopen it before saving.

The **Exercises** tab lists all saved exercises, their completed sets, and charts for heaviest set, volume, and reps. Tap or drag on a chart to read each session's value and sets. **Weight is** switches an exercise between total and per hand, in past sessions as well; the logged numbers do not change. Exercises can be renamed, which also updates logged workouts, or deleted when nothing uses them. Volume uses logged weight × reps without doubling per-hand weights. Duplicate entries with the same weight convention can be merged after downloading a backup. Original session names and values are preserved; aliases combine their histories and keep older offline records usable.

**Queue → Plans** lists your plans. One is in use and feeds the queue; the rest are kept for later. A new plan starts empty or as a copy, and its days can use existing workouts or ones you create there. **Switch to this plan** starts it at the day you choose, replacing the unfinished workout and remaining queue. History and the other plans stay, and Undo reverses it.

Open a plan and choose **Edit days**, then expand any day to edit its exercises, set counts, optional exercises, or workout type, and open its previous session. Days can be added, removed, or reordered. Each occurrence can have its own exercises, even when the same routine repeats. Saving preserves the current queue order and workouts in progress; future sessions use the saved day settings. **Queue → Restart** starts a new cycle from Day 1 or any day you choose, and **Restart queue from day N** in a day’s ⋯ menu does the same from the plan editor, replacing the unfinished workout and remaining queue while retaining completed history. Both offer Undo. After the last day, the full plan repeats from Day 1.

The version 1 notebook format accepts existing backups. Optional `weightEdited` set metadata preserves manual weight choices, `extraCardio` keeps unfinished additional cardio, `afterWorkoutId` links completed cardio, `planDays`/`planDayId` identify plan occurrences, and `mergedInto` retains exercise aliases. All new screens are precached for offline use. An open app checks for new versions and offers an Update button. Versions before 2.1 must be closed and reopened online once. A device still on an older version cannot read cardio types it does not know; it stops syncing, without overwriting anything, until it updates.

**⋯ → Add a note** on an exercise keeps a note with the exercise itself, such as a seat height or a cue. It appears on Today, in the workout preview, and on the exercise's page.

**History → Weekly sets by muscle** counts completed sets: 1 for a main mover and ½ for a muscle that helps. This is the “fractional” method, which had the strongest support in Pelland et al., Sports Medicine 2026 (doi 10.1007/s40279-025-02344-w). The ½ is a convention, not a measured value. The marker at 4 sets is that paper's minimum effective dose for growth. **Planned** estimates the rate if you do one plan day per calendar day, without optional exercises. Muscles are guessed from the exercise name in `lib/muscles.ts`; change them under **Exercises → Muscles worked**.

Notes, muscle choices and extra plans need version 2.3 on each device. Older versions keep syncing but do not show these fields and drop them when they save; an updated device that already has them puts them back.

## Interface

Today shows the queue as a row of chips: tap one to preview that workout, then **Do this today**. Exercise and workout actions are in ⋯ menus. On Queue, tap a workout for its options, drag the handle to reorder, or swipe left to remove. Cobalt marks strength, orange cardio, and teal rest.

**Settings → Appearance** follows the device or stays light or dark. The choice is stored per device in localStorage, not in the notebook. Colors are variables at the top of `app/globals.css`. Every popup is a `Sheet` from `components/kit.tsx`, which also holds the lists, selects, toggles, and menus.

## Daily compilation

A ChatGPT automation runs each morning around 8 a.m. America/New_York through the connected Supabase integration. It invokes public.compile_daily_workout_summary for the prior 14 calendar days, upserting one compact row per day to include late offline sync. Yesterday’s compilation appears in History and can be reported by the task. The automation requires the ChatGPT schedule and Supabase connection to remain enabled. Summaries are not full backups and do not guarantee that Supabase will never pause a free project or change its free plan.

The SQL schema is in supabase/001_notebooks.sql. It has already been applied. supabase/verify.sql checks owner isolation, anonymous denial, compare-and-swap rejection, summary permissions, New York day boundaries, and idempotent totals in a rolled-back transaction. It creates no lasting test accounts.

## Development and deployment

Use Node 24 and the pinned pnpm version. Run `pnpm install --frozen-lockfile`, then `pnpm dev`.

- `pnpm test` checks the notebook logic in `lib/`.
- `pnpm build`, then `pnpm test:browser`, drives the built app in Chromium and in WebKit, the iPhone's engine. Sync is tested with several devices sharing a stand-in for Supabase (`tests/browser/cloud.ts`), so nothing reaches the real one. Locally, Chromium tests use the installed Microsoft Edge; WebKit needs `pnpm exec playwright install webkit` once.
- `pnpm format` applies Prettier.

Pushing main runs all of these and deploys through GitHub Pages only if they pass. The version shown in Settings comes from `package.json`.

`lib/notebook/` holds the notebook's rules by topic, all exported from `lib/workouts.ts`. `hooks/` holds the open notebook, the rest timer and the actions; `components/workout-app.tsx` puts the screens together.

Production configuration is public/cloud-config.json; it accepts only a Supabase public URL and publishable key. The separate repository leaves Sarthak-Ti.github.io unchanged.
