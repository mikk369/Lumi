# Private deployment

For Zone hosting, follow the [Zone PM2 panel instructions](README.md#deploy-with-the-zone-pm2-panel) to configure the assigned loopback IP and automatic startup.

Use a persistent host with Node.js 22.14 or newer and HTTPS. A static GitHub Pages site cannot run the family service. A serverless filesystem that resets between requests would lose the shared log.

## Service

Copy account.mjs, server.mjs, push.mjs, package.json and app/ into an application directory. On Linux, create a dedicated unprivileged service account named lumi and a writable private directory /var/lib/lumi. Put the following variables in /etc/lumi.env with access limited to the administrator. Replace the sample domain. Keep credentials and databases out of Git and logs.

```ini
LUMI_ORIGIN=https://lumi.example.com
LUMI_DB=/var/lib/lumi/family.sqlite
PORT=4183
```

Before first launch, set the owner password in the service database by running `sudo -u lumi env LUMI_DB=/var/lib/lumi/family.sqlite node account.mjs keida` from the application folder. Enter the password twice. Repeat only to replace the owner login and invalidate old sessions.

Set the origin exactly as the browser sends it, with no trailing slash. An example systemd unit follows. Adjust the Node path and working directory to match the host.

```ini
[Unit]
Description=Lumi family log
After=network.target

[Service]
User=lumi
WorkingDirectory=/opt/lumi
EnvironmentFile=/etc/lumi.env
ExecStart=/usr/bin/node server.mjs
Restart=on-failure
UMask=0077
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=/var/lib/lumi

[Install]
WantedBy=multi-user.target
```

Point DNS at your host and proxy the whole origin to the loopback listener. For example, with Caddy use the following configuration.

```
lumi.example.com {
  reverse_proxy 127.0.0.1:4183
}
```

Keep request bodies out of access logs. Limit login attempts at your ingress. Do not serve the working directory or the database as static files. Check that a private window shows only the sign-in page, the manifest and worker return 200 and anonymous POST requests to /read with the correct origin and JSON body return 401.

## Operations

Run automated encrypted backups on your hosting provider. For a consistent SQLite snapshot use the SQLite CLI from an account with database access and a private destination.

```bash
sqlite3 /var/lib/lumi/family.sqlite ".backup '/private/backups/lumi.sqlite'"
sqlite3 /private/backups/lumi.sqlite 'PRAGMA integrity_check;'
```

Use dated backup files for retention. Test recovery on an isolated instance. Stop the service before restoring a database, retain the previous file and delete restored sessions with `DELETE FROM access;` on the restored copy. Set a fresh password and sign in from clean clients to avoid uploading stale changes.

## Acceptance checks before family use

- Use synthetic entries. Confirm two phones see the same bottle and can start and stop the same timer across a screen lock.
- Put one device in airplane mode, reload from its icon, log a diaper and reconnect. Verify a single new entry.
- Edit the same record offline on both phones. Check conflict review and JSON backup before choosing a copy.
- Check dark mode, keyboard layout, CSV, PDF printing and recovery on the target iOS versions.
- Repeat over several days before relying on the log. Browser storage limits and whole-log synchronization constrain history size. The server rejects request bodies above four million characters.

## Optional background reminders

Copy push.mjs and package.json next to server.mjs. With Node and npm on the deployment host run `npm install --include=optional` and check `npm ls web-push`. Generate the VAPID pair once with `npx --no-install web-push generate-vapid-keys`. Set VAPID_CONTACT to a monitored mailto address, VAPID_PUBLIC_KEY to the generated public key and VAPID_PRIVATE_KEY to its private counterpart in the service environment file. Keep those stable across restarts. Leaving all three unset disables the delivery service.

The service checks the newest synchronized feed every 30 seconds. Delivery requires a valid session and an enabled subscription. Reminders use a generic notification with no care details in the payload. Offline feeds may arrive late or replace a previously scheduled reminder. The scheduler skips overdue reminders after five minutes. Revocation and logout remove the linked subscription from SQLite. Keep subscription URLs out of logs.
