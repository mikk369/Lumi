# Lumi

Lumi is a baby care log for one household. Use Today to record care, History to edit it, Growth to check measurements and Stats to print a seven or thirty day report. Profile contains sharing, reminders, CSV export and backup recovery.

## Run locally

Use Node.js 22.14 or newer. No package install or build step is needed. From Git Bash run the following in the project directory.

```bash
node --test
export LUMI_KEY="$(node -p "require('node:crypto').randomBytes(32).toString('hex')")"
node server.mjs
```

Open http://127.0.0.1:4183/ using that exact hostname. Keep the same key across restarts. Store it privately in your password manager. In a separate terminal the variable will be unavailable unless you set it again. The server requires 64 lowercase hex characters. SQLite may print an experimental feature warning on Node 22.

For a local-only preview without keys, run `python -m http.server 4182 --bind 127.0.0.1 --directory app` and open http://127.0.0.1:4182/. Sharing requires the Node service. Each origin has its own browser data.

## Connect iPhones

1. Deploy one instance of the server following [Deployment](DEPLOYMENT.md). Use one installation per household.
2. On each iPhone, open the HTTPS address in Safari. Choose Share → Add to Home Screen → Open as Web App. Open Lumi from its icon while online.
3. On the first phone enter the owner key under Profile. Connecting shares local records with the household. Select Invite caregiver and send the code privately.
4. On the second phone enter the single-use invitation within 15 minutes. Keep both apps open and allow five seconds for each sync cycle. Wait for Synced before handing over a timer.
5. Under Profile use Renew session after 30 days. Partners need a fresh invitation. Revoking partner sessions stops server access but cannot erase offline copies.

## Daily use

Leave End blank for a live sleep or nursing timer. Switch side ends one nursing segment and starts another. More activities includes solids, pumping and health notes. Medication entries are a journal only. Today reminders are foreground-only. A connected device can separately enable background delivery in Profile if the server is configured. On iPhone, open the Home Screen installation and tap Enable background reminder to request permission. Renewing a session requires enabling delivery again. The server sees only synced feeds. Check actual entries before acting on any notification.

Changes and their last shared baseline stay together in IndexedDB when offline. Lumi migrates the original browser log after the first successful transaction. Close old tabs before upgrading. An offline change is retried when the app connects again. Use one tab per device. On conflicting edits compare both versions under Profile and choose one for the displayed records. Unrelated changes still sync. Review any remaining conflicts in turn. Download private JSON backups regularly. Restore into an empty disconnected log. CSV is for analysis and timestamps are UTC.

## Development

The app uses browser modules, CSS and Node's built-in HTTP and SQLite APIs. See [the plan](PLAN.md) for the original design and [the changelog](CHANGELOG.md) for implemented milestones. There is no hosted deployment included. Real iPhone testing is still required.

## Mobile browser checks

On a development machine with internet access, run the following from the repository root. This is separate from the production server.

```bash
npm install --no-save --package-lock=false playwright
npx --no-install playwright install chromium webkit
npm run check:browser
```

This runs a local test service using memory-only storage. Browser sessions are isolated and use synthetic entries. Check the screenshots under browser-results/ at 320 and 390 CSS pixels. The script tests logging, reminder persistence, search, reports, layout width and Chromium offline reload. Run the iPhone checks in DEPLOYMENT.md separately.

## Publishing a bundled release

When a verified Lumi.bundle accompanies a working directory on master, check `git remote -v` and run `node publish.mjs` as the repository owner. The helper verifies the bundle, checks that the current branch can fast-forward and compares the release files with the working directory. It pushes the exact commits to origin/master without force. After a successful push, it advances the local branch and index while preserving working files. It stops on staged changes, divergent history or mismatched release files. Normal development clones can use `git push origin master` directly.
