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

This is the **frontend-only phase**. All data flows through `src/lib/data`
(the only module pages may import data from), currently backed by JSON
fixtures generated from the TVmaze API. In the backend phase the same
interface is reimplemented over MongoDB — no page or component changes.

- `src/lib/data/types.ts` — domain types (the future API contract)
- `src/lib/data/index.ts` — data interface with `use cache` + `cacheTag`
  (the caching contract `revalidateTag` will use once the backend lands)
- `src/lib/data/mock/fixtures/` — generated fixture data
- `src/hooks/use-watchlist.ts` — watchlist state (localStorage now, API later)

## Regenerating fixtures

```bash
node scripts/generate-fixtures.mjs
```

Pulls current data for the curated show list from the TVmaze API
(CC BY-SA — attributed in the site footer). Edit `SHOW_IDS` in the script to
add series.

## Deferred to the backend phase

MongoDB + Atlas, Better Auth (real sign-in), RBAC admin panel, TMDB sync,
Atlas Search, on-demand cache revalidation, account-synced watchlist. All land
behind the interfaces above.
