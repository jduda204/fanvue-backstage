# Backstage — Fanvue creator console

A local console for one Fanvue creator account. It talks to the Fanvue API only.
No password is shared: the app uses OAuth 2.0 and keeps the tokens on this computer.

## Web edition (one site for many creators)

Backstage also runs as a website that you host, with Fanvue sign-up and a username and password for later visits. It is the version to list in the Fanvue App Store as an **External** app.

```bash
cp .env.web.example .env.web      # fill in the Fanvue client, SECRET_KEY, PUBLIC_URL
docker compose up -d --build      # or: npm run build && npm run web
```

- Creators connect with Fanvue once, then choose a username and password. Forgot it? Connect with Fanvue again.
- Each creator runs in a separate process with their own data folder and encryption key. Tokens, saved Fanvue data and AI keys are encrypted at rest.
- Reads by default. Sending an approved reply and posting or scheduling are opt-in per creator (`write:chat`, `write:post`), one press and one confirmation per item, never automatic, never prices. All paid access goes through Fanvue Payments; the site only checks the creator's plan.
- Try it with made-up data and no Fanvue account: `node scripts/demo.mjs`, then open http://127.0.0.1:5950.

Read next: [`docs/WEB-DEPLOY.md`](docs/WEB-DEPLOY.md) (install and run), [`docs/FANVUE-LISTING.md`](docs/FANVUE-LISTING.md) (what Fanvue checks before listing), [`docs/USER-GUIDE.md`](docs/USER-GUIDE.md) (for creators), [`marketing/`](marketing/) (listing copy, screenshots, launch posts).

## Install (desktop app, Windows)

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
| Links | This app's own link page, with a click count for each link; Fanvue tracking links (read only, needs `read:tracking_links`) |
| Overview, Posting, Campaigns, Offers, Persona, Analytics, Playground | Sample data from `src/data.ts`; the top bar says "Sample figures" |
| Coverage | The v1 feature sheet |

The rail and the top bar take the account name and handle from the Fanvue
connection. No screen uses a sample account name.

Sending is not wired on purpose. No click in this console can put words into a real
creator's chats, change a price or publish a post.

## The link system

**Links** holds one page for the creator: a title, one line, and up to 25 links.
The server serves it at `/l/<address>` on this machine and counts each tap:

- `GET /l/<address>` shows the page and counts one visit.
- `GET /l/<address>/<id>` counts one tap and sends the fan to the link's address.
- The page, the links and the counts are saved in `.backstage-settings.json`.
- Fanvue's own tracking links show next to it. They need the `read:tracking_links`
  scope, and this console never creates or deletes one.

The page lives on this machine only. To share it with fans, the app must run on a
public address.

The server answers data requests only when they are addressed to `127.0.0.1` or
`localhost`. A tunnel that forwards a public host name reaches the link page
(`/l/...`) and nothing else. A tunnel set to rewrite the host name to `localhost`
removes that guard, so leave host rewriting off. There is no password on this app.

## AI drafts

Settings, on the AI tab, takes one OpenAI-compatible address, a model name and a key.
It works with OpenAI, Anthropic, Google, xAI, DeepSeek, OpenRouter, Mistral, Groq, Together and Fireworks addresses, and with a
local model through Ollama or LM Studio. In the Inbox, **AI draft** writes a reply for the
open chat. Edit it, then **Approve and copy** and send it yourself on Fanvue. If you pressed
**Allow sending and posting** in Settings, a **Send to fan** button appears; it asks twice and
sends that one message. Nothing is sent automatically. The same switch enables **Post to Fanvue**
(Posting screen), which posts now or hands Fanvue a publish time.

- A draft sends the last 30 messages of that chat, your persona and your rules to the address
  you set. With a local model they stay on your computer. Check the provider's terms first.
- The key is kept in `.backstage-ai.json` next to the server, in plain text, readable by your
  Windows user. It is gitignored and never sent back to the browser.
- The model is told to hold some chats for you instead of drafting (a possible minor, "are you
  a bot?", self-harm, meeting up, moving off Fanvue). This is an instruction to a model, not a
  guarantee: read every draft.
- Waiting drafts are kept in the browser.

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

`npm test` runs the desktop server tests and the web edition's end-to-end tests (a fake Fanvue, the gateway and real per-creator processes). `python scripts/shots.py` retakes the marketing screenshots from the demo.


```
npm install
npm run dev      # app on http://127.0.0.1:5183
npm run api      # API on http://127.0.0.1:5184
npm run dev:all  # both
npm run build    # typecheck and build
npm test         # server tests against a stand-in for Fanvue; no network
```
