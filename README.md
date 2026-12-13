# Backstage — Fanvue creator console

A local console for one Fanvue creator account. It talks to the Fanvue API only.
No password is shared: the app uses OAuth 2.0 and keeps the tokens on this computer.

## Install

1. Install [Node.js](https://nodejs.org) (LTS version).
2. Download this folder.
3. Double-click `install.cmd`.

Setup builds the app, copies it to `%LOCALAPPDATA%\Backstage`, makes the icon, and
adds a shortcut to the Desktop and the Start Menu. It then starts Backstage.

Windows does not let a script pin a program to the taskbar. Do it once by hand:
right-click the Backstage entry in the Start Menu, then **Pin to taskbar**.

## For the taskbar and close rules

- Closing the app window does **not** stop Backstage. It keeps running in the
  notification area (the tray, next to the clock).
- Click the tray icon to open the window again.
- Right-click the tray icon, then **Exit Backstage**. It asks for a yes before it stops.

## Fanvue setup

In the Fanvue Developer Area, add this redirect URI to your app:

```
http://127.0.0.1:5183/api/auth/callback
```

Put your client ID and client secret in `.env` (setup asks for them if the file is
missing). Enable the scopes the app asks for, then open **Settings → Connect Fanvue**.

## What is live and what is sample data

| Screen | Data |
| --- | --- |
| Inbox | Live Fanvue chats and messages (read only) |
| Fans | Live Fanvue chats as fan rows (read only) |
| Vault | Live media and folders |
| Storefront | Live posts with a price |
| Settings | Live OAuth status, account name and the stored data file |
| Overview, Posting, Campaigns, Offers, Persona, Analytics, Playground | Sample data from `src/data.ts`; the top bar says "Sample figures" |
| Coverage | The v1 feature sheet |

The rail and the top bar take the account name and handle from the Fanvue
connection. No screen uses a sample account name.

Sending is not wired on purpose. No click in this console can put words into a real
creator's chats, change a price or publish a post.

## Keep the connection

The session is saved to `.fanvue-session.json` (gitignored) and renewed in the
background before the hour is up. A restart of the app keeps you connected.

## Stored data

Everything the app reads is written to `.backstage-data.json` (gitignored),
under the name and handle of the connected account. **Settings → Stored data**
shows the file, the account and the counts, and can clear it. Disconnect also
clears it. A new install starts without this file, so a distributed copy has no
account data until it connects once.

## Develop

```
npm install
npm run dev      # app on http://127.0.0.1:5183
npm run api      # API on http://127.0.0.1:5184
npm run dev:all  # both
npm run build    # typecheck and build
```
