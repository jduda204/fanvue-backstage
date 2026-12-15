# Listing Backstage in the Fanvue App Store

Notes from Fanvue's developer documentation (read 2026-12-15): app types, listing requirements, publishing, payments. Re-check them before you submit; Fanvue can change them.

## Which app type

| Type | Use |
|---|---|
| `api_only` | OAuth only. Cannot be listed and has no billing. This is the desktop app. |
| `off_platform` ("External") | Creators open your own site. Needs an **App URL**. Can be listed and billed through Fanvue. **This is the web edition.** |
| `embedded` | Runs inside Fanvue. Not used here. |

## Status against Fanvue's requirements

| Requirement | Status |
|---|---|
| Own domain, HTTPS everywhere, valid TLS on redirect URIs | **You:** set `PUBLIC_URL`, run behind HTTPS (the Caddy profile does it). |
| Homepage links back to the Fanvue App Store | Done: every page footer links to `FANVUE_APP_URL`. Set it to your listing's address. |
| Public Privacy Policy and Terms of Service | Templates at `/privacy` and `/terms`. **You:** fill the company name, then have a lawyer review. |
| GDPR, collect only what is needed, honour deletion | Account page: data export and delete-everything button. |
| Never ask for the Fanvue password | Done: Fanvue's own OAuth sign-in only. |
| Minimal scopes | Done: read scopes only; no `write:`. |
| Secrets server-side, no tokens or personal data in logs | Done: tokens encrypted at rest, never sent to the browser, never logged. |
| All paid functionality through Fanvue Payments | Done: no checkout here. Plans are made in Fanvue; the site checks them with `subscription/me`. |
| Support contact, onboarding docs, security contact | `/support`, `/security`, `docs/USER-GUIDE.md`. **You:** set the two email addresses. |
| Reviewer test access | See below. |
| Listing images: 1 to 8, at least two of the product in use, no login or splash screens, SFW | `marketing/listing/` holds 8 safe-for-work screenshots of a made-up creator. |
| Do not encourage creators or fans to leave Fanvue | **Decide:** the link page lets a creator share any link. Set `LINK_PAGES=0` for the listing if you want to be safe. |
| Builder SDK session recording (needed by 8 Jan 2027) | Applies to **embedded** (on-platform) apps. Not needed for an External app. |

## Submitting

1. In the Developer Area complete the App details checklist: logo, name (3 to 100 characters), tagline (10 to 100), App URL, description, at least one preview image, redirect URI.
2. Copy from `marketing/listing-copy.md`. Upload the images in `marketing/listing/`.
3. Create the pricing plans (Store listing, Pricing). A plan name is up to 20 characters, a paid price is $3.99 to $500.00, billed monthly. Once a plan is active its price, currency and interval are locked. Plans become purchasable when the app is approved. See `marketing/pricing-and-plans.md`.
4. Give the reviewer access: a working Fanvue sign-in plus test credentials and setup steps. The simplest way is a test Fanvue creator account that the reviewer can connect with. Write the steps in the submission notes.
5. Submit for review. The app must stay compliant after approval.

## Reviewer notes (paste into the submission)

> Open https://YOUR-DOMAIN and choose "Connect with Fanvue" (OAuth 2.0 with PKCE). Approve the permissions (reading only, unless you also press Allow sending and posting in Settings), then choose a username and password. The console shows the creator's inbox, fans, vault and posts, read only by default. AI drafting needs an AI provider key from the creator (Settings, AI); drafts are sent only when the creator presses Send on one reply and confirms. Write scopes are requested only after the creator presses Allow sending and posting. The app has no checkout; plans are billed by Fanvue. Data export and account deletion are on the Account page. Support: SUPPORT_EMAIL. Security: SECURITY_EMAIL.

## Things to watch

- Screenshots must stay SFW (no nudity, lingerie or swimwear, no sexualised AI imagery). The set in this repo uses a made-up creator and abstract images.
- Do not call the app "official" or "approved by Fanvue" before it is.
- The listing name must be unique and free of typos.
