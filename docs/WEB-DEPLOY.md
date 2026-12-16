# Backstage web edition: install and run

The web edition is one shared site for many creators. A creator opens your address, chooses **Connect with Fanvue**, approves the permissions, then picks a username and password. Later visits use the username and password. Every creator's data is kept apart (own process, own folder, own encryption key).

The desktop app (Windows tray app, `install.cmd`) is unchanged and still works. This guide is only for the web edition.

## What you need

- A server or PC that runs Docker (or Node 22+).
- A domain name with HTTPS. Fanvue requires HTTPS on every page and redirect address of a listed app. The domain is one setting (`PUBLIC_URL`), so you can start with a placeholder and change it later.
- A Fanvue app from the Fanvue Developer Area (free to create).

## 1. Create the Fanvue app

In the Fanvue Developer Area, create an app and note its **Client ID** and **Client Secret**. Then, on the app:

| Where in the Developer Area | Set to |
|---|---|
| Authentication, redirect URI | `https://YOUR-DOMAIN/api/auth/callback` (exactly, with https) |
| Authentication, scopes | Read scopes: `read:self read:creator read:chat read:fan read:media read:post read:insights read:tracking_links`. Also enable `write:chat` and `write:post`: they are requested only from creators who press "Allow sending and posting". Leave them off the app to run read-only. |
| App type / App URL | Type **External** (called `off_platform` in the API). Set **App URL** to `https://YOUR-DOMAIN`. Saving an App URL removes any embed settings. |
| Events (webhooks), optional but recommended | URL `https://YOUR-DOMAIN/webhooks/fanvue`. Copy the signing secret into `FANVUE_WEBHOOK_SECRET`. Subscribe to `app.subscription.*`, `app.payment.*`, `app.refund.*`, `app.dispute.*`. |

Menu names follow Fanvue's documentation of 2026-12-15 and may move. See `docs/FANVUE-LISTING.md` for the full list of things Fanvue checks before it lists an app.

## Publishing the image so a server can `docker pull` it

The repository is private, so use GitHub Container Registry (ghcr.io), which keeps the image private too.

**Automatic:** `.github/workflows/docker.yml` builds for amd64 and arm64 and pushes `ghcr.io/jduda204/fanvue-backstage` on every push to `main`, on every `v*` tag (for example `git tag v0.3.0 && git push --tags`), and from the Actions tab (Run workflow) for any branch. The image is named after the branch or tag; `latest` is the main branch.

**By hand, from your PC:**

```bash
echo YOUR_GITHUB_TOKEN | docker login ghcr.io -u jduda204 --password-stdin   # token with write:packages
docker build -t ghcr.io/jduda204/fanvue-backstage:0.3.0 -t ghcr.io/jduda204/fanvue-backstage:latest .
docker push ghcr.io/jduda204/fanvue-backstage:0.3.0
docker push ghcr.io/jduda204/fanvue-backstage:latest
```

**On the server** (log in once with a token that has `read:packages`), then either:

```bash
docker pull ghcr.io/jduda204/fanvue-backstage:latest
# with compose: put BACKSTAGE_IMAGE=ghcr.io/jduda204/fanvue-backstage:latest in .env, then
docker compose pull && docker compose up -d
```

Or run it without compose: `docker run -d --name backstage --env-file .env.web -e DATA_DIR=/data -v backstage-data:/data -p 8080:8080 --read-only --tmpfs /tmp --restart unless-stopped ghcr.io/jduda204/fanvue-backstage:latest`. To make the image public later, change its visibility under the package's settings on GitHub.

## Publishing the image so a server can `docker pull` it

The repository is private, so use GitHub Container Registry (ghcr.io), which keeps the image private too.

**Automatic:** `.github/workflows/docker.yml` builds for amd64 and arm64 and pushes `ghcr.io/jduda204/fanvue-backstage` on every push to `main`, on every `v*` tag (for example `git tag v0.3.0 && git push --tags`), and from the Actions tab (Run workflow) for any branch. The image is named after the branch or tag; `latest` is the main branch.

**By hand, from your PC:**

```bash
echo YOUR_GITHUB_TOKEN | docker login ghcr.io -u jduda204 --password-stdin   # token with write:packages
docker build -t ghcr.io/jduda204/fanvue-backstage:0.3.0 -t ghcr.io/jduda204/fanvue-backstage:latest .
docker push ghcr.io/jduda204/fanvue-backstage:0.3.0
docker push ghcr.io/jduda204/fanvue-backstage:latest
```

**On the server** (log in once with a token that has `read:packages`), then either:

```bash
docker pull ghcr.io/jduda204/fanvue-backstage:latest
# with compose: put BACKSTAGE_IMAGE=ghcr.io/jduda204/fanvue-backstage:latest in .env, then
docker compose pull && docker compose up -d
```

Or without compose: `docker run -d --name backstage --env-file .env.web -e DATA_DIR=/data -v backstage-data:/data -p 8080:8080 --read-only --tmpfs /tmp --restart unless-stopped ghcr.io/jduda204/fanvue-backstage:latest`. To make the image public later, change its visibility under the package's settings on GitHub.

## Using your own nginx instead of Caddy

Caddy is optional: it is only started by `docker compose --profile https up`. Run plain `docker compose up -d --build` and put any reverse proxy in front. Use `deploy/nginx.conf` as the starting point. What the app needs from the proxy:

- HTTPS in front, and `PUBLIC_URL=https://YOUR-DOMAIN` in `.env.web` (Fanvue and the secure login cookie need it).
- The original `Host` header passed through (`proxy_set_header Host $host`). A different Host gets a 421.
- `TRUST_PROXY=1`, and `X-Forwarded-For` set to the visitor address, so rate limits see real visitors. Set it only when a proxy you control is in front; otherwise visitors could fake their address.
- Port 8080 reachable only from the proxy. Set `HOST_PORT` or bind it to 127.0.0.1 if nginx runs on the same machine.
- No path prefix: serve the site at the root of its own domain or subdomain.

## Operator tools

```bash
docker compose exec backstage node scripts/admin.mjs check            # go-live checklist
docker compose exec backstage node scripts/admin.mjs users            # creators and status
docker compose exec backstage node scripts/admin.mjs backup /data/backup.tgz
```

Restore with the site stopped and an empty data folder: `node scripts/admin.mjs restore backup.tgz`. Keep `SECRET_KEY` separately from backups.

## 2. Configure

```bash
cp .env.web.example .env.web
openssl rand -hex 32          # paste the result into SECRET_KEY
```

Fill in `PUBLIC_URL`, `FANVUE_CLIENT_ID`, `FANVUE_CLIENT_SECRET`, `SECRET_KEY`, and your company and support addresses. Every setting is explained in `.env.web.example`.

**Keep a copy of `SECRET_KEY`.** It encrypts the stored Fanvue tokens, saved Fanvue data and AI keys. If it is lost, creators have to sign in with Fanvue again (their usernames and passwords still work, but their saved data cannot be read).

## 3. Run with Docker

```bash
docker compose up -d --build
```

The site listens on port 8080. Data is in the Docker volume `backstage-data` (mounted at `/data`).

For HTTPS with a certificate that renews itself, use the built-in Caddy profile. Point your domain's DNS at the server, then:

```bash
SITE_DOMAIN=app.example.com docker compose --profile https up -d --build
```

Already have a reverse proxy (nginx, Traefik, Cloudflare Tunnel)? Send it to port 8080 and keep `TRUST_PROXY=1` so the real visitor address is used for rate limits. Make sure the proxy sets `X-Forwarded-For` and does not let visitors set it themselves.

Without Docker: `npm ci && npm run build && node server/web.mjs` (reads `.env.web` or the real environment).

## 4. Check it

1. Open `https://YOUR-DOMAIN/healthz`. It answers `{"ok":true,...}`.
2. Open the site, choose **Connect with Fanvue**, approve, choose a username and password.
3. The inbox, fans and vault fill from your Fanvue account.
4. Open `/privacy` and `/terms`. Edit `legal/*.md` first (see below).

## Plans and money

All paid functionality must use **Fanvue Payments**. This site never takes payment and has no checkout of its own.

- Create your plans in the Developer Area (Store listing, Pricing). Fanvue sets and bills them, and pays you its share.
- Turn on `BILLING_REQUIRED=1` and set `FANVUE_APP_UUID`. The site then asks Fanvue (`GET /apps/{appUuid}/subscription/me`) whether the signed-in creator has an active plan, and shows a "Choose a plan on Fanvue" page if not.
- `PLAN_TIERS` maps each plan id to a name and a daily AI-draft cap. Prices live only in Fanvue; nothing in this code contains a price.
- Plan changes show up on the next visit (read every 10 minutes) or at once when the webhook arrives.

## The legal pages

`legal/privacy.md`, `terms.md`, `support.md` and `security.md` are served at `/privacy`, `/terms`, `/support`, `/security`. They are templates that match what the app really does. Fill in nothing in the code: set `COMPANY_NAME`, `SUPPORT_EMAIL`, `SECURITY_EMAIL`, then **have a lawyer review them** (governing law, liability limits and local privacy rules are yours to decide). You can also mount your own folder and set `LEGAL_DIR`.

## Operating it

- **Backups:** back up the `backstage-data` volume and `SECRET_KEY` together. `docker run --rm -v backstage-data:/data -v $PWD:/out alpine tar czf /out/backstage-data.tgz /data`.
- **Updates:** `git pull && docker compose up -d --build`. Creators' processes restart on their next visit.
- **Capacity:** each active creator is one small Node process (about 40 to 60 MB). Idle ones stop after `IDLE_MINUTES` (default 45). `MAX_CHILDREN` caps how many run at once. Timed syncs only run while a creator's process is up.
- **Closing sign-ups:** `SIGNUPS_OPEN=0`, or `MAX_USERS=100`.
- **Logs:** `docker compose logs -f backstage`. Logs hold no tokens, passwords or message text.
- **Deleting a creator:** they can do it themselves on the Account page. It removes the folder, tokens, saved data and AI key at once.

## Security notes

- Passwords: scrypt with a random salt. Sign-in is rate limited by address and by username.
- Tokens, saved Fanvue data and AI keys: AES-256-GCM, a different key per creator derived from `SECRET_KEY`.
- Sessions: random cookie (only its hash is stored), `HttpOnly`, `SameSite=Lax`, `Secure` on https.
- Changes are accepted only from your own address (Origin check), and only your own Host name is answered.
- Each creator runs in a separate process that holds only their own key and folder. The container runs as a non-root user with a read-only file system.
- AI addresses must be public https (no private network addresses), so one creator cannot make your server call your internal network. `ALLOW_PRIVATE_AI=1` switches this off for a single-owner install, which is how Ollama and LM Studio are connected to a web install: in Docker use `http://host.docker.internal:11434/v1` (Ollama) or `http://host.docker.internal:1234/v1` (LM Studio); the Settings AI tab offers both as buttons once it is on. On a shared site, a creator with a local model exposes it on a public https address and picks "Other, OpenAI-compatible".
- The app reads by default: the sign-in asks for no `write:` scope. A creator can press "Allow sending and posting" in Settings, which adds `write:chat` and `write:post` (enable both on your Fanvue app first). Even then a message or post goes out only on a button press with `confirm: true` for that one item, up to `BACKSTAGE_SEND_LIMIT` (200) per 24 hours. Nothing changes a price.

## Known limits

- Passwords can be reset only by connecting with Fanvue again (no email is sent, no email is stored).
- The account book is one JSON file. It is fine for hundreds of creators; for thousands, replace `server/web/store.mjs` with a database.
- Not yet tested against a live Fanvue account from a public domain. Use the Fanvue review's test credentials for a first run.
