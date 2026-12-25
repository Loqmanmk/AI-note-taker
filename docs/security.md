# Security

What protects FocusNotes, and what was checked in the review of 25 December 2026. Re-run this list before each launch step.

## How it is protected

| Area | Protection | Where |
|---|---|---|
| Sign-in | Google only. Every API call carries the student's token; its signature and expiry are checked; a token without a user is refused. | `lib/server/auth.ts`, `lib/server/requestAuth.ts` |
| Data | Row Level Security on every table: each student reaches only their own rows. The server acts as the student, so the same rules apply to it. Tested with two students on real Postgres. | `supabase/migrations/`, `tests/rls.test.ts` |
| Files | Recordings and board photos sit in private buckets, one folder per student. The server only reads a recording path in the student's own folder, and reads it as the student. | `lib/recordings.ts`, storage policies |
| Secret keys | Only on the server (`server-only` imports); a build with canary values showed none reach browsers; never committed. The app holds only public values. | `lib/server/` |
| Payments | Paddle notifications are accepted only with a valid signature and a recent timestamp; the plan comes from the price paid, not from the browser; a student can only manage or change their own subscription; payment routes are rate-limited; only `https://*.paddle.com` pages are opened. | `lib/server/payments/`, `app/api/payments/` |
| Admin | Server-side check: confirmed email, read from Supabase, must be in `ADMIN_EMAILS`. Every action is recorded. | `lib/server/admin/adminAuth.ts` |
| AI cost | Monthly class limit and daily AI request limit per plan, stored in rows students can add to but never delete; per-client rate limits for bursts. | `lib/server/http.ts`, `lib/server/semester/` |
| AI content | Prompts treat notes, papers and transcripts as data and ignore instructions inside them; answers are validated against a schema before use. | `lib/server/prompt.ts`, `lib/server/semester/service.ts` |
| Sharing | Random 32-character links; a link shows only title, subject, date and summary; saving makes a copy through a locked-down database function; the owner can close the link. | `supabase/migrations/20261226000000_photos_and_sharing.sql` |
| Website | Strict security headers (CSP, no framing, HSTS, nosniff); no raw HTML; no open redirect. | `next.config.ts` |
| Libraries | `npm audit` reports 0 vulnerabilities in the website and the app; CI fails on any new high or critical one. | `.github/workflows/ci.yml` |
| Errors | Students only see safe messages; details go to the server logs and Sentry, which receives an anonymous id, never names, emails, recordings or notes. | `lib/server/http.ts`, `mobile/src/lib/errorTracking.ts` |

## Settings to keep in the dashboards (not in the code)

- **Supabase → Authentication → Sign In / Providers → Email: off.** The app signs in with Google only; turning email off removes a whole way in. (The admin console also requires a confirmed email.)
- **Two-step verification** on every account that controls the app: GitHub, Vercel, Supabase, Paddle, Expo, Google (Gemini), Groq, Sentry, Payoneer.
- **Google Cloud → the Gemini key → API restrictions:** Generative Language API only.
- **Supabase → Advisors → Security Advisor:** no warnings.
- Secrets only as Sensitive/Secret values in Vercel; nothing secret in EAS.

## Known limits

- The burst rate limits live in each server instance's memory, so a determined client can spread requests across instances. The real caps (plan limits) are in the database and hold.
- AI answers can be wrong; the app says so and cites its sources.
