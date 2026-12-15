# Pricing and plans

Prices are **only a setting**. They live in the Fanvue Developer Area, never in this code. All paid access goes through Fanvue Payments; do not link to any other checkout.

## What Fanvue allows

- Up to 10 active plans. Name up to 20 characters. Paid price from $3.99 to $500.00. Billed monthly.
- Once a plan is active its price, currency and interval are locked. Name and description stay editable.
- Fanvue pays you 80% of each charge (check the revenue share page for the current rate).
- A plan can be free.

## A starting structure (change freely)

| Plan | Idea | In `PLAN_TIERS` |
|---|---|---|
| Free | Read-only console, a few AI drafts a day, to get creators in | no entry; `FREE_DRAFTS_PER_DAY=10` |
| Starter | Daily AI drafts capped | `{"name":"Starter","draftsPerDay":50}` |
| Pro | No cap on drafts | `{"name":"Pro","draftsPerDay":0}` |

Set `BILLING_REQUIRED=1` if every creator must hold a plan (a free plan counts). Leave it at 0 while testing.

Because creators bring their own AI key, your running cost per creator is small: one idle-stopped process and some storage. A cap on drafts is a product choice, not a cost need.

## Before you set prices

Decide the price after the first ten real creators use it. The feature gates already work: change `PLAN_TIERS` and restart; nothing else needs a code change.
