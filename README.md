# Lumi on Windows

Lumi is a baby care log for one household. This setup runs Lumi on your Windows PC. You open it in a browser on the same PC. No hosting account, package installation or build step is needed once Node.js is installed.

## Quick start with an existing .env

In File Explorer, open the project folder, type `cmd` in the address bar and press **Enter**. In Command Prompt, run this command.

```cmd
npm run dev
```

Open [http://127.0.0.1:4183/](http://127.0.0.1:4183/). In PowerShell, use `npm.cmd run dev` if Windows blocks `npm.ps1`.

## First-time setup

### 1. Open PowerShell in the project folder

1. In File Explorer, open the `babymonitor` folder that contains `server.mjs` and `package.json`.
2. Click the address bar, type `powershell` and press **Enter**.
3. Check your Node.js version.

```powershell
node --version
```

You need **Node.js 22.14 or newer**. If the command is missing or the version is older, install [Node.js for Windows](https://nodejs.org/en/download), reopen PowerShell in the same folder and check again.

### 2. Create your owner key once

Copy this command into PowerShell and press **Enter**. It creates a private key in a file named `.env` in the project folder.

```powershell
node -e "require('node:fs').writeFileSync('.env', 'LUMI_KEY=' + require('node:crypto').randomBytes(32).toString('hex') + '\n', {flag:'wx', mode:0o600})"
```

If you see `EEXIST`, the file already exists and the command left it unchanged. Open the file in Notepad.

```powershell
notepad.exe .env
```

Copy the 64 characters after `LUMI_KEY=` and save them in your password manager. Keep the key private. You will need it when connecting your browser.

### 3. Start Lumi

Run `npm run dev` or `npm start` from the project folder. Both load `.env` when present and keep settings already supplied by the environment. In Windows PowerShell, use the `.cmd` form below to avoid script execution policy errors.

```powershell
npm.cmd run dev
```

Leave PowerShell open. The server may show only a SQLite warning or no message at all. Open **[http://127.0.0.1:4183/](http://127.0.0.1:4183/)** in your browser. Use this exact address each time so your browser finds the same records.

### 4. Save records on your PC

1. In Lumi, open **Profile** and find **Family**.
2. Paste the owner key, choose **Connect and share entries** and confirm. This copies existing entries from your browser to the local server.
3. Add a sample entry under **Today**. Wait for **Synced**, refresh the page and check **History**.

Until you connect, entries stay in the browser. After syncing, Lumi also stores them in `lumi.sqlite` in the project folder.

## Stop and restart

To stop Lumi, wait for **Synced**, then press **Ctrl+C** in PowerShell.

Next time, open PowerShell in the project folder and run just this command.

```powershell
npm.cmd run dev
```

Open [Lumi on this PC](http://127.0.0.1:4183/). Keep the same `.env` and `lumi.sqlite` files. If your session expires, use **Profile** and **Renew session** with the same owner key.

## Run in the background with PM2

On the Windows server, open PowerShell in the project folder. Use a separate server `.env` with its own owner key, or supply `LUMI_KEY` through the server environment. If you already started Lumi in the foreground on this machine, press **Ctrl+C** first.

If [PM2](https://pm2.keymetrics.io/docs/usage/quick-start/) is missing, install it once with `npm.cmd install --global pm2`. Start one background instance named `lumi` with this command.

```powershell
npm.cmd run pm2
```

Check the service with `pm2.cmd status` and open [Lumi](http://127.0.0.1:4183/) on the server. You can close PowerShell after startup. Use `pm2.cmd restart lumi` after editing `.env`, `pm2.cmd logs lumi` to see errors and `pm2.cmd stop lumi` to stop it.

PM2 keeps Lumi running in the background. Access from another device still requires an HTTPS reverse proxy to `127.0.0.1:4183` and `LUMI_ORIGIN` set to the exact public URL without a trailing slash. This command does not configure automatic startup after a Windows reboot.

## Back up your records

In **Profile**, choose **Download backup**. Save the JSON file in a private location outside the project folder. To recover it, use **Restore JSON backup** in an empty, disconnected log before connecting to the server.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| PowerShell cannot find `server.mjs` or `.env` | Reopen PowerShell in the folder from step 1. If you have never created the key, complete step 2. |
| `Set LUMI_KEY to 32 random bytes in hex` | Open `.env` in Notepad. Check that the line starts with `LUMI_KEY=` followed by exactly 64 lowercase hexadecimal characters. |
| `EADDRINUSE` | Check whether Lumi is already running in another window. If another program uses port 4183, add `PORT=4184` on a new line in `.env`, restart and open [http://127.0.0.1:4184/](http://127.0.0.1:4184/). Connect again because the browser treats a different port as a separate site. |
| The page opens but sync fails | Check that Lumi is running in PowerShell or PM2 and the browser address uses `127.0.0.1` with the correct port. |

## Optional checks on Windows

To run the automated tests, open a second PowerShell window in the project folder and run the following command.

```powershell
node --test
```

<details>
<summary>Run browser checks with Playwright</summary>

These checks require internet access for the initial downloads. They use sample entries and an in-memory database.

```powershell
npm.cmd install --no-save --package-lock=false playwright
npx.cmd --no-install playwright install chromium webkit
npm.cmd run check:browser
```

Look in `browser-results` for screenshots at 320 and 390 CSS pixels. The checks cover logging, reminders, search, growth, reports and offline reload in Chromium.

</details>
