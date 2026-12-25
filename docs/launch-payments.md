# Going live with real payments (Phase 5)

The code is ready: one setting switches Paddle from test (sandbox) to live. These steps are done in the dashboards, in this order.

## 1. Before asking Paddle for approval

- Website pages Paddle checks are online: Plans (`/pricing`), Terms (`/terms`), Refund policy (`/refund`), Privacy (`/privacy`), a product description on the home page.
- Your legal name is set in Vercel (`NEXT_PUBLIC_LEGAL_OWNER`).
- Recommended: your own domain name (e.g. `focusnotes.app`), connected to Vercel, with Supabase's sign-in redirect URLs updated. Paddle, Google Play and parents trust it more than `vercel.app`.

## 2. Paddle live account (login.paddle.com, not sandbox)

1. **Website approval**: submit the website address.
2. **Identity verification**: ID card and a short selfie video.
3. **Payout settings**: Payoneer or a Moroccan bank account (IBAN/SWIFT). Enter these only in Paddle.
4. Two-step verification on the Paddle account.

## 3. Copy the sandbox setup to the live account

| In live Paddle | Then in Vercel (Production) |
|---|---|
| Products Premium and Pro, 4 prices (4.99 / 49.90 / 8.99 / 89.90 USD, tax included, maximum quantity 1) | `NEXT_PUBLIC_PADDLE_PRICE_*` (4 values, Config) |
| Checkout → default payment link: `<site>/pricing` | — |
| Client-side token | `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN` (Config) |
| API key (all permissions) | `PADDLE_API_KEY` (Secret) |
| Notification destination `<site>/api/payments/paddle`, the 7 `subscription.*` events | `PADDLE_WEBHOOK_SECRET` (Secret) |
| — | `NEXT_PUBLIC_PADDLE_ENV` = `production` |

Redeploy. Then buy Premium with your own card, check the plan in the app and in `/admin`, and refund yourself in Paddle.

## 4. Gemini paid tier

The privacy policy promises it before the public launch: on the paid tier, Google does not use the content to improve its products.

1. Google AI Studio → your project → **Set up billing** (a card).
2. Google Cloud → Billing → **Budgets & alerts**: a monthly budget (for example $20) with email alerts at 50%, 90% and 100%.
3. Restrict the key to the Generative Language API.
4. Watch the cost estimate in `/admin` for the first weeks and compare it with the real bill.

## 5. The parent report

A Premium and Pro feature, built: the student creates a private link in the app (Account → "Weekly report for my parents") and sends it. The page `/p/<token>` shows this week in French, Arabic or English. Run `supabase/migrations/20261227000000_parent_links.sql`. It needs `SUPABASE_SECRET_KEY` in Vercel (already there for payments). The report stops on its own if the student's plan no longer includes it.
