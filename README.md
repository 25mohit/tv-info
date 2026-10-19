# tvinfo.space

The TV series encyclopedia — every show, season, episode, and the people who
made them, all properly connected.

**Stack:** Next.js 15 App Router · TypeScript · Tailwind CSS v4 · shadcn/ui · MongoDB Atlas · AWS Amplify/Lambda/SES

## Getting started

```bash
npm install
npm run dev
```

## Architecture: the data seam

All catalog data flows through `src/lib/data` (the only module pages may import
data from). It uses MongoDB when `MONGODB_URI` is configured and falls back to
the bundled TVmaze fixtures for zero-setup local development.

- `src/lib/data/types.ts` — domain types (the future API contract)
- `src/lib/data/index.ts` — framework-independent catalog data interface
- `src/lib/data/mock/fixtures/` — generated fixture data
- `src/hooks/use-watchlist.ts` — optimistic local watchlist with account sync
- `src/lib/db.ts` — pooled MongoDB connection and indexes
- `src/lib/auth.ts` — Better Auth with email/password, Google, and admin roles
- `src/app/api/watchlist` — authenticated, account-synced watchlist mutations
- `src/app/admin` — protected management plus read-only automation and email logs
- `src/lib/ingestion` — MongoDB audit models and admin reporting
- `lambda/tmdb-sync` — bounded, idempotent daily TMDB processor
- `template.yaml` — Lambda and EventBridge Scheduler infrastructure
- `amplify.yml` — Amplify SSR build configuration

## Backend setup

1. Copy `.env.example` to `.env.local` and set `MONGODB_URI`,
   `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL`.
2. Start the app and create an account at `/register`.
3. Add that user's Better Auth id to `ADMIN_USER_IDS` and restart the app.
4. Start the application with `npm run dev`. Redis and a second worker process
   are not required.
5. Deploy the daily processor with AWS SAM by following
   [`docs/AWS_DEPLOYMENT.md`](docs/AWS_DEPLOYMENT.md).
6. Open `/admin` to observe service health, scheduled runs, per-record events,
   TMDB requests, and email delivery events. Admin does not start processing.

Every batch has a run record, per-job item records, request-level TMDB logs,
daily usage totals, counters, timings, failures, and retry state. Request logs
expire after 90 days; daily totals remain available for charts. The scheduled
incremental sync is bounded by `TMDB_DAILY_MAX_ITEMS`, rate limited by
`TMDB_REQUESTS_PER_SECOND`, protected by a daily lock, and limited to one
concurrent Lambda. It refreshes changed series and movies; expensive full-
history season, episode, people, and credit crawling is deliberately excluded
from the daily free-tier job.

Google OAuth is optional. Without MongoDB configuration, catalog browsing and
guest watchlists continue to work, while account endpoints return a clear
503/401.

## Regenerating fixtures

```bash
node scripts/generate-fixtures.mjs
```

Pulls current data for the curated show list from the TVmaze API
(CC BY-SA — attributed in the site footer). Edit `SHOW_IDS` in the script to
add series.

## Backend capabilities

MongoDB catalog reads, Better Auth sessions, email/password and optional Google
sign-in, admin RBAC, bounded TMDB incremental sync, request/run auditing, SES
event tracking, and account-synced watchlists are included. Search uses indexed
MongoDB queries and can be upgraded to Atlas Search without changing pages.

Transactional authentication email uses Amazon SES when `EMAIL_FROM` and
`SES_REGION` are configured. The admin Email tab records send attempts and SES
delivery events without storing message bodies or security tokens. For provider
events, configure an SES configuration set with an SNS HTTPS destination:

The authentication lifecycle sends verification, welcome, password-reset,
password-changed, and successful sign-in notices. Security notices include the
available UTC time, authentication method, IP address, and browser/device string.
Admin email/password sign-in requires a short-lived email OTP before Better
Auth creates the authenticated session. Administrator Google OAuth is disabled
so it cannot bypass the second factor; normal accounts may still use Google.

```text
https://YOUR_DOMAIN/api/webhooks/ses?token=SES_EVENT_WEBHOOK_SECRET
```

The SNS destination should publish send, delivery, delivery-delay, bounce,
complaint, reject, rendering-failure, open, and click events. Keep the webhook
secret private and at least 24 characters long.
