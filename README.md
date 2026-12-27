# Lumi

A single-device baby care log. Serve only the `app/` directory. No build or package installation is required.

## Local preview

Run `python -m http.server 4182 --bind 127.0.0.1 --directory app` with Python 3.13 and open http://127.0.0.1:4182/. Run `node --test` with Node 22.14 or newer. Use Prettier 3.5.1 for formatting and `node --check app/main.mjs` for syntax checks.

## iPhone

Host the contents of `app/` together on HTTPS. In Safari choose Share → Add to Home Screen → Open as Web App. Launch from the icon while online before trying airplane mode. Test the installed app with sample entries first.

Tap a recent entry to correct or delete it. Leave the end time blank for an active nursing or sleep timer. Stop it from Today. To change nursing sides, stop the current session and start another.

## Data

Browser storage is local to this installation. There are no accounts, automatic backups or family sync yet. Clearing site data or removing the app may lose records. Profile exports a private CSV with UTC timestamps, bottle amounts in ml and weights in grams. CSV import is not implemented. Avoid editing in multiple tabs.

Before release, verify installation, offline reload, timer recovery after locking, input sizing and CSV download on a physical iPhone. Increment the cache version in `app/sw.js` when changing shell files.
