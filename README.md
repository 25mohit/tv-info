# tvinfo.space

The TV series encyclopedia — every show, season, episode, and the people who
made them, all properly connected.

**Stack:** Next.js 16 (App Router, Cache Components/PPR) · TypeScript · Tailwind CSS v4 · shadcn/ui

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
- `src/lib/data/index.ts` — data interface with `use cache` + `cacheTag`
  (the caching contract `revalidateTag` will use once the backend lands)
- `src/lib/data/mock/fixtures/` — generated fixture data
- `src/hooks/use-watchlist.ts` — optimistic local watchlist with account sync
- `src/lib/db.ts` — pooled MongoDB connection and indexes
- `src/lib/auth.ts` — Better Auth with email/password, Google, and admin roles
- `src/app/api/watchlist` — authenticated, account-synced watchlist mutations
- `src/app/admin` — protected catalog management, TMDB runs, queue health, and usage history
- `src/lib/ingestion` — idempotent discovery, refresh, audit, and entity-mapping pipeline
- `scripts/ingestion-worker.ts` — BullMQ worker for long-running imports

## Backend setup

1. Copy `.env.example` to `.env.local` and set `MONGODB_URI`,
   `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL`.
2. Start the app and create an account at `/register`.
3. Add that user's Better Auth id to `ADMIN_USER_IDS` and restart the app.
4. Configure `REDIS_URL` and either `TMDB_API_TOKEN` or `TMDB_API_KEY`.
5. Start the web app with `npm run dev` and the independent ingestion worker
   with `npm run worker:ingestion`.
6. Open `/admin` to import one TMDB id, start a bounded historical batch,
   run incremental changes, or manage the daily schedule.

The historical importer streams TMDB's daily id exports and retains only the
requested highest-popularity candidates in memory. Imports are keyed by TMDB id
and protected by unique indexes plus synchronization state, so repeated
discovery does not fetch or create an already-current record. A forced manual
import intentionally refreshes it.

Series imports create the parent series, every season (including specials),
episodes, aggregate cast/crew credits, and linked people. Movie imports create
the movie, role-level cast/crew credits, and linked people. Credits live in their
own collection rather than being embedded, allowing one person to map to many
series and movies without duplicating either entity.

Every batch has a run record, per-job item records, request-level TMDB logs,
daily usage totals, counters, timings, failures, and retry state. Request logs
expire after 90 days; daily totals remain available for charts. The scheduled
incremental sync is bounded by `TMDB_DAILY_MAX_ITEMS` and rate limited by
`TMDB_REQUESTS_PER_SECOND`.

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
sign-in, admin RBAC, Redis/BullMQ ingestion, TMDB historical and incremental
sync, request/run auditing, tagged cache revalidation, and account-synced
watchlists are included. Search uses indexed MongoDB queries and can be upgraded
to Atlas Search without changing pages.

Transactional authentication email uses Amazon SES when `EMAIL_FROM` and
`AWS_REGION` are configured. The admin Email tab records send attempts and SES
delivery events without storing message bodies or security tokens. For provider
events, configure an SES configuration set with an SNS HTTPS destination:

```text
https://YOUR_DOMAIN/api/webhooks/ses?token=SES_EVENT_WEBHOOK_SECRET
```

The SNS destination should publish send, delivery, delivery-delay, bounce,
complaint, reject, rendering-failure, open, and click events. Keep the webhook
secret private and at least 24 characters long.
