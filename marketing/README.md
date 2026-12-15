# Marketing kit

Everything here is written to match what the product really does. Before you publish anything, check each claim against `docs/USER-GUIDE.md`.

| File | Use |
|---|---|
| `listing-copy.md` | The Fanvue App Store fields: name, tagline, description, highlights |
| `landing-page-copy.md` | Copy for a public site or the sign-in page |
| `launch-posts.md` | Posts and a short email for the launch |
| `pricing-and-plans.md` | How to think about plans (prices are only a setting) |
| `faq.md` | Questions creators will ask, and honest answers |
| `listing/` | Eight safe-for-work screenshots for the Fanvue listing |
| `screenshots/` | The sign-in and first-login pages (for your own site, not for the listing) |
| `screenshots/not-for-listing/` | Screens that use sample figures. Do not present them as real results. |

## Rules that keep the listing approved

- Screenshots must be safe for work. These show a made-up creator ("Luna Vale"), made-up fans and abstract gradient images, nothing else. Take new ones with `node scripts/demo.mjs` and `python scripts/shots.py`; never from a real account.
- Do not tell creators or fans to leave Fanvue.
- Do not describe features that do not exist: there is **no auto-sending** and no auto-pricing. AI writes drafts; the creator sends them.
- Do not say "official" or "approved by Fanvue" until Fanvue has approved the app.
- All paid access goes through Fanvue Payments. Never link to your own checkout.

## Screenshot captions

| File | Caption |
|---|---|
| `listing/01-inbox.png` | Every chat in one inbox, with each fan's plan and spend beside it |
| `listing/02-ai-draft-for-approval.png` | AI writes a draft. You read it, edit it and send it yourself |
| `listing/03-fans-and-plans.png` | See who is subscribed, who is online and who is waiting for a reply |
| `listing/04-vault.png` | Your vault, searchable by name, tag and folder |
| `listing/05-storefront.png` | Your paid posts, the way a fan sees them |
| `listing/06-link-page.png` | One link page with its own tap counts, next to your Fanvue tracking links |
| `listing/07-approvals.png` | Nothing goes out without you: drafts wait here, with clear rules for when the AI must hold |
| `listing/08-settings-and-privacy.png` | Your login, your connected account, your own AI key |
