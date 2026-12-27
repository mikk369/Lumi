# Changelog

## Milestone 1 — Offline item inspection

- Log bottles, nursing, sleep, diapers and weight on one device.
- Review entries, correct timestamps, add notes and filter history.
- Track daily totals and weight changes, switch themes and export CSV.
- Add a standalone Lumi icon and cache the app shell for offline use.

## Milestone 2 — Family synchronization

- Connect a household with an owner key and one-use invitations.
- Merge offline entries every five seconds while open and flag conflicting edits.
- Store shared records in SQLite and revoke partner sessions.

## Milestone 3 — Daily care and measurements

- Switch nursing sides and show sleep and diaper recency.
- Record pumping, solids, temperature, medication notes and milestones.
- Include height and head circumference in growth history and export units.

## Milestone 4 — Care reports and reminders

- Inspect seven or thirty days of recorded care with local midnight splits.
- Print an appointment summary with growth and health records.
- Set an optional foreground reminder based on the last feeding time.

## Milestone 5 — Backup recovery and session renewal

- Download and validate a local JSON backup before restoring to an empty log.
- Review conflicting server entries and renew expired sessions from Profile.
- Refresh the offline application cache and retire earlier shell versions.

## Milestone 6 — Deployment and persistence checks

- Add private hosting, backup and iPhone acceptance instructions.
- Exercise the HTTP server with a temporary SQLite file, restart it and verify sign-out.
- Check every offline shell asset, module type and cross-origin rejection.

## Milestone 7 — One-tap care logging

- Log wet, dirty and mixed diapers directly from Today.
- Repeat the last bottle amount and milk type with one tap.
- Undo a shortcut entry while preserving any subsequent edits.
- Keep newer local changes when an earlier upload completes.

## Milestone 8 — Offline handoff verification

- Test offline logging, reconnect, timer handoff and revoked access through the live local API.
- Skip unchanged history downloads and refresh when returning to the foreground.
- Export the latest records even when Profile stays open across sync cycles.

## Milestone 9 — Caregiver conflict review

- Compare both versions of a changed entry, name or overlapping timer in Profile.
- Resolve just the displayed conflict and keep independent changes from both devices.

## Milestone 10 — Durable offline storage

- Save the device log and its last sync baseline together in IndexedDB.
- Migrate the original log after a successful transaction and guard stale tabs.
- Check failed migration, reload and sign-out clearing in storage tests.

## Milestone 11 — Background reminder scheduling

- Schedule optional push reminders from the latest synchronized feed per device session.
- Suppress duplicate deliveries, retry temporary failures and remove expired subscriptions.
- Keep the service usable without push credentials or the optional delivery library.

## Milestone 12 — Home Screen reminder controls

- Let each connected device opt in to background reminders or disable them separately.
- Request permission on a tap and clean up newly created subscriptions on registration failure.
- Display a generic notification and reopen Lumi from the notification.

## Milestone 13 — Baby and caregiver profiles

- Share an optional birth date and calculate age from local calendar dates.
- Label new entries with the caregiver’s preferred name and preserve authorship on edits.
- Include birth date in recovery files and handle profile conflicts independently.

## Milestone 14 — Searchable history and growth trends

- Combine day, activity, notes and caregiver filters. Load long histories in groups of fifty.
- Switch between weight, height and head circumference charts with labeled ranges and dates.

## Milestone 15 — Reminder form reliability

- Finish rendering Profile before attaching controls so the backup section cannot disconnect the reminder button.
- Test saving reminder minutes after the interface replaces its controls.

## Milestone 16 — Mobile browser acceptance checks

- Add an optional WebKit and Chromium test runner for narrow mobile screens.
- Exercise logging, search, reminder persistence, growth and reports with synthetic data.
- Include a Chromium offline reload check and retain screenshots outside version control.

## Milestone 17 — Verified master publishing

- Add a one-command Git bundle publisher for an existing master checkout.
- Verify the working files and fast-forward history before a non-forced push.
- Preserve the working tree when advancing the branch after a successful push.

## Milestone 18 — Remove the publishing helper

- Remove the publishing script and its README instructions.

## Milestone 19 - Owner sign-in and device access

- Require a username and password before opening the care log. Replace owner keys and invitations with a single owner account and no public registration.
- Add `npm run set-password -- USERNAME` to set or change the login. Store a salted scrypt hash in SQLite and end existing sessions when the password changes.
- Limit failed sign-ins, protect application modules and let the owner sign out other devices. Allow previously signed-in devices to reopen the log offline until their session expires.
- Allow the owner to restore a JSON backup into an empty, synced log. Keep reminder confirmations visible during sync.
- Cover password sign-in, session revocation, offline access and sign-out in the automated and mobile browser checks.

## Milestone 20 - PM2 startup and Zone hosting

- Document local startup, Windows PM2 recovery after a reboot and deployment through the Zone hosting panel.
- Add `ecosystem.config.js` to start one Lumi process from the upload folder, load `.env` and restart after a crash.
- Support Zone's assigned loopback IP and a `LUMI_HOST` override while keeping the local default of `127.0.0.1`.
