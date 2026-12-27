# Lumi

Lumi is a baby care log for one household. This setup runs Lumi on your Windows PC. You open it in a browser on the same PC. No hosting account, package installation or build step is needed once Node.js is installed.

For hosting, see [Zone PM2 panel](#deploy-with-the-zone-pm2-panel) or [Windows server with PM2](#deploy-on-a-windows-server-with-pm2).

## Quick start with an existing account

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

### 2. Set the owner password once

Skip this step if your local account is already set up. On a new installation, run the following command and enter your password twice. The prompt hides your typing.

```powershell
npm.cmd run set-password -- keida
```

The account is stored in the project's `lumi.sqlite` (or the file set by `LUMI_DB`). The password is stored as a salted scrypt hash. There is no public registration or default password. Use a long, unique password for a public website.

Running this command again replaces the single owner's login, ends all sessions and clears their reminder subscriptions. It preserves care records. Devices must sign in again and re-enable background reminders. The previous `LUMI_KEY` and invitation codes no longer grant access.

### 3. Start Lumi

Run `npm run dev` or `npm start` from the project folder. Both load `.env` when present and keep settings already supplied by the environment. In Windows PowerShell, use the `.cmd` form below to avoid script execution policy errors.

```powershell
npm.cmd run dev
```

Leave PowerShell open. The server may show only a SQLite warning or no message at all. Open **[http://127.0.0.1:4183/](http://127.0.0.1:4183/)** in your browser. Use this exact address each time so your browser finds the same records.

### 4. Sign in

Enter your username and password and select **Sign in**. Signing in syncs any existing entries in this browser to the household. Add a sample entry under **Today**, wait for **Synced**, then refresh and check **History**.

Sessions last 30 days. Closing a tab keeps you signed in. On a shared computer, wait for **Synced** and use **Profile** and **Sign out and clear device** before leaving. Use **Sign out other devices** to keep just your current session.

Previously signed-in devices can reopen their saved log offline while their session is valid. Signing out other devices blocks server access but cannot erase offline copies. Lumi checks access again when a device reconnects.

## Stop and restart

To stop Lumi, wait for **Synced**, then press **Ctrl+C** in PowerShell.

Next time, open PowerShell in the project folder and run just this command.

```powershell
npm.cmd run dev
```

Open [Lumi on this PC](http://127.0.0.1:4183/). Keep the same `.env` and `lumi.sqlite` files. If your session expires, sign in again.

## Deploy with the Zone PM2 panel

Use the [Zone hosting panel](https://www.zone.ee/help/en/kb/installing-a-nodejs-application-on-a-zone-web-server/) to start Lumi automatically after a reboot. Zone manages PM2 for this setup. Skip the Windows task and avoid running a second copy with `npm run pm2`.

1. Extract `Lumi-server.zip` into a persistent folder outside the public web root. The folder should contain `ecosystem.config.js`, `package.json`, `account.mjs`, `server.mjs`, `push.mjs` and `app/`. On an upgrade, keep the server's existing `.env` and database. Stop any previous Lumi process using the same port before starting the panel app.
2. In that folder, create or update `.env`. Replace the example with the exact public HTTPS address, without a trailing slash. Keep any existing `LUMI_DB` and push settings.

   ```ini
   LUMI_ORIGIN=https://lumi.example.com
   PORT=4183
   ```

   Lumi reads Zone's assigned loopback IP with [`vs-loopback-ip -4`](https://www.zone.ee/help/en/kb/secure-websocket-wss-2/). If the command is unavailable to PM2, add `LUMI_HOST=` followed by the **Loopback IP** from **Webhosting > System information** in My Zone.
3. In the server terminal, open that folder and run `node --version` and `npm i`. Use Node.js 22.14 or newer. If this database has no owner password yet, run `npm run set-password -- keida` once and enter your password twice.
4. Set the domain or subdomain's **mod_proxy backend port** to `4183` or the port in your `.env`. Open **PM2 and Node.js** and add the application.

   | Panel field | Value |
   | --- | --- |
   | Rakenduse nimi | `Lumi` |
   | Skript või PM2 .JSON | The path to `ecosystem.config.js` relative to the prefix already shown in the panel |
   | Maksimaalne mälukasutus | `128 MiB` |

   For example, if the upload folder is `domeenid/www.example.com/lumi/`, enter `domeenid/www.example.com/lumi/ecosystem.config.js`. The configuration resolves the folder automatically.
5. Click **Salvesta**, confirm the process is active and open your HTTPS address in a private window. Allow about five minutes for Zone to apply the change. Sign in and check for **Synced**. On later updates, replace the application files and restart **Lumi** from the panel.

## Deploy on a Windows server with PM2

Upload `app/`, `account.mjs`, `server.mjs`, `push.mjs` and `package.json` to a persistent folder on the server. Leave your PC's `.env`, `lumi.sqlite` and `node_modules` behind. Open **Command Prompt** in the uploaded folder. In PowerShell, use `npm.cmd` and `pm2.cmd` if Windows blocks scripts.

### 1. Install dependencies

Check for **Node.js 22.14 or newer**, then install the packages. **Skip `npm run build`**. Lumi serves the application files directly.

```cmd
node --version
npm i
```

### 2. Install PM2 once

Skip this command if [PM2](https://pm2.keymetrics.io/docs/usage/quick-start/) is already installed.

```cmd
npm install -g pm2
```

### 3. Configure the server and set the login

Create or edit `.env` next to `package.json`. Replace the domain with your actual public HTTPS address without a trailing slash. Keep any existing database and push settings.

```ini
LUMI_ORIGIN=https://lumi.example.com
PORT=4183
```

On first setup or when upgrading from key-based sign-in, run the following **on the server** and enter the new password twice. Use the same folder and `LUMI_DB` as the running server. The upload package contains no credentials.

```cmd
npm run set-password -- keida
```

Skip this command on routine updates. If upgrading an existing PM2 installation, stop Lumi with `pm2 stop lumi` before replacing files and use `pm2 restart lumi` afterward.

Proxy the entire HTTPS site to `127.0.0.1:4183` on the server. Disable proxy caching for Lumi and limit requests to `/login` at the proxy. Never publish the project directory as static files. Keep the server's `.env` and `lumi.sqlite` private and preserve both files when uploading updates.

### 4. Start Lumi

Stop any foreground copy on the server with **Ctrl+C** first. This command starts one PM2 process named `lumi` and loads the server's `.env`.

```cmd
npm run pm2
```

### 5. Verify and save

```cmd
pm2 status
```

Check that `lumi` shows **online**. Open the public HTTPS address in a private window. Confirm that only the sign-in screen appears, then sign in with your username and password and confirm a sample entry reaches **Synced**. Then save the current PM2 process list.

```cmd
pm2 save
```

You can close Command Prompt. To restore Lumi automatically after a reboot, complete step 6 once.

### 6. Start Lumi automatically after a Windows server reboot

[PM2 saves the process list](https://pm2.keymetrics.io/docs/usage/startup/) with `pm2 save`. [Windows Task Scheduler](https://learn.microsoft.com/en-us/powershell/module/scheduledtasks/new-scheduledtasktrigger) runs `pm2 resurrect` at boot, even before anyone signs in. This restores **all apps saved by that Windows account**. If the server already restores this PM2 list at boot, just run `pm2 save` with Lumi online.

On the server, open **Windows PowerShell as Administrator** using the same Windows account that runs PM2. Change to the Lumi folder with `Set-Location 'C:\path\to\Lumi'`, replacing the example path. These commands assume the default PM2 home directory.

```powershell
pm2.cmd status
```

If `lumi` is missing, run `npm.cmd run pm2` once. If it is stopped, run `pm2.cmd restart lumi`. Once it shows **online**, run the block below. At the prompt, enter the **Windows account password** for the prefilled user. Your Lumi password and Windows Hello PIN do not work here.

```powershell
pm2.cmd save
$node = (Get-Command node.exe -ErrorAction Stop).Source
$pm2 = Join-Path (npm.cmd root -g) 'pm2\bin\pm2'
if (!(Test-Path -LiteralPath $pm2)) { throw 'Install PM2 globally first.' }
$action = New-ScheduledTaskAction -Execute $node -Argument ('"{0}" resurrect' -f $pm2) -WorkingDirectory (Get-Location).Path
$trigger = New-ScheduledTaskTrigger -AtStartup
$account = Get-Credential -UserName (whoami.exe) -Message 'Enter your Windows account password'
Register-ScheduledTask -TaskName 'Lumi PM2' -Action $action -Trigger $trigger -User $account.UserName -Password ($account.GetNetworkCredential().Password) -RunLevel Limited
Remove-Variable account
```

After the next planned reboot, open the public HTTPS address from another device before signing in to Windows. Confirm the Lumi sign-in page loads. On the server, check the task result and app status from PowerShell.

```powershell
Get-ScheduledTaskInfo -TaskName 'Lumi PM2' | Select-Object LastRunTime, LastTaskResult
pm2.cmd status
curl.exe -fsS http://127.0.0.1:4183/ -o NUL
```

Expect a recent run time, task result `0`, `lumi` **online** and a silent curl check. Adjust the port if needed. If local access works but the public site is down, check that your HTTPS reverse proxy also starts at boot.

Run `pm2.cmd save` again after changing the process list. If the Windows password or Node or PM2 path changes, update **Lumi PM2** in Task Scheduler. To disable automatic startup without stopping the current app, run `Disable-ScheduledTask -TaskName 'Lumi PM2'`.

### PM2 commands in Command Prompt

| Command | Use |
| --- | --- |
| `pm2 restart lumi` | Restart after updating files or editing `.env` |
| `pm2 stop lumi` | Stop Lumi |
| `pm2 logs lumi` | View logs and startup errors |
| `pm2 status` | Check whether Lumi is running |

## Back up your records

In **Profile**, choose **Download backup**. Save the JSON file in a private location outside the project folder. To recover it, sign in as the owner of an empty family log, wait for **Synced**, then use **Restore JSON backup** under **Profile**.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| PowerShell cannot find `server.mjs` | Reopen PowerShell in the folder from step 1. |
| `Set up the owner` | Complete step 2 in the same folder with the same database settings. |
| Too many attempts | Wait one minute and retry. Five failed attempts in a minute temporarily pause logins for the household. |
| `EADDRINUSE` | Check whether Lumi is already running in another window. If another program uses port 4183, add `PORT=4184` on a new line in `.env`, restart and open [http://127.0.0.1:4184/](http://127.0.0.1:4184/). Connect again because the browser treats a different port as a separate site. |
| The page opens but sync fails | Check that Lumi is running. On your PC use `127.0.0.1` with the correct port. On the server, check that the public address matches `LUMI_ORIGIN` exactly. |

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

Look in `browser-results` for screenshots at 320 and 390 CSS pixels. The checks cover password sign-in, session revocation, sign-out, logging, reminders, search, growth, reports and offline reload in Chromium.

</details>
