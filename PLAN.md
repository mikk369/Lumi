# Lumi — Baby tracker implementation plan

## Product decision

Build Lumi as a private, installable web app for one baby and two caregivers using iPhones. The first screen should answer “When did the baby last eat, how much, and who logged it?” without opening a report. Use a custom Home Screen icon labeled **Lumi**, standalone display, large controls and a dim night theme.

Revisit native iOS development if Lock Screen timers, widgets or Apple Watch logging become essential. Keep the shared database independent of the interface.

## First release

- **Today** shows the last feed and elapsed time, last diaper, current sleep status and daily totals. Put Feed, Diaper and Sleep within thumb reach. Show the last successful sync when offline.
- **Feed** offers bottle amount in ml and milk type, or a nursing timer with left/right switching. Remember the last side. Default to now and allow earlier timestamps. Report bottle volume separately from nursing duration.
- **Diaper** records wet, dirty or both with one tap and offers Undo.
- **Sleep** starts or ends a shared timer. Calculate elapsed time from saved timestamps so locking the phone does not lose time.
- **History** lists entries by day with caregiver, time and notes. Allow corrections and deletion. Split sleep across midnight for daily totals.
- **Growth** records dated weights in kg, stores whole grams and shows a line chart plus change since the previous measurement. Allow birth weight as the first entry.

## Build sequence and acceptance checks

1. **Prototype the daily routine.** Use React, TypeScript and Vite with sample data. Add a web manifest, Apple touch icon and HTTPS preview. Install on both phones using [Apple’s instructions](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/27/ios/27). Verify a diaper takes one tap and a bottle entry needs no keyboard when repeating the last amount.
2. **Connect both caregivers.** Use Supabase Auth, Postgres and Realtime. Give each parent a separate login and join the same household by expiring invitation. Store household membership, baby profile, events and measurements. Enforce membership through row-level security. Verify a third account cannot access records. Check that a feed appears on the other open phone without refreshing.
3. **Make logging resilient.** Cache the interface with a service worker. Queue offline entries in IndexedDB with unique IDs. Retry on reopening or reconnecting. Flag conflicting edits for review. Test airplane mode, duplicate retries, simultaneous timer starts and finishing a timer from the second phone. Clear private local data on sign-out after resolving pending changes.
4. **Validate before daily use.** Test weight conversion, time zones and midnight totals with Vitest. Add CSV export and verify backup recovery with sample records. Run a two-phone trial for several days and review missed or duplicated entries before relying on the app.

## Later additions

Prioritize based on the trial. Candidates include pumping, solids, height, head circumference, optional reminders and a printable appointment summary. Keep predictions and medical recommendations outside the first release.

## Design references

Use [Nara](https://play.google.com/store/apps/details?id=com.naraorganics.nara) for feeding controls and [Baby Daybook](https://apps.apple.com/us/app/baby-daybook-newborn-tracker/id1446283219) for caregiver handoffs and growth history.
