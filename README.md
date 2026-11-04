# tvinfo.space frontend

The Amplify-hosted Next.js frontend for TV Info. Database access,
authentication logic, SES, TMDB synchronization, analytics persistence, and
admin mutations live in the sibling `tv-info-backend` project.

## Runtime architecture

- Pages and server components call `src/lib/data/index.ts`, which uses the
  backend's protected `/api/data` contract.
- Browser requests continue to use same-origin `/api/*` URLs.
- `src/app/api/[...path]/route.ts` is a transport-only reverse proxy to the
  Tailnet Funnel backend. It contains no application or persistence logic.
- Keeping this proxy makes Better Auth cookies first-party on `tvinfo.space`,
  so password login, Google OAuth, password recovery, admin OTP, and SSR session
  checks do not depend on third-party-cookie support.

## Environment

Copy `.env.example` to `.env.local` for local development. Amplify only needs:

```text
BACKEND_API_URL=https://your-tailnet-node.ts.net/tv-info
BACKEND_PROXY_SECRET=<same value as backend>
BACKEND_REQUEST_TIMEOUT_MS=6000
BACKEND_PROXY_TIMEOUT_MS=12000
NEXT_PUBLIC_SITE_URL=https://tvinfo.space
```

The timeout values are optional; these are the built-in defaults. Public
catalogue reads may make one bounded retry, while browser proxy mutations are
never retried.

Do not put MongoDB, Better Auth server, Google, AWS, SES, or TMDB secrets in
Amplify. `amplify.yml` persists only the three frontend variables above for the
Next.js SSR runtime.

## Development and verification

```bash
npm install
npm run dev
npm run lint
npm run typecheck
npm run build
```

The backend must be reachable at `BACKEND_API_URL` for live catalog pages and
account functionality. Production routes are request-rendered so catalog
updates become visible without rebuilding Amplify.
