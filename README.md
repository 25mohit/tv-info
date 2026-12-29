# tvinfo.space frontend

The Next.js frontend for TV Info. Database access, authentication logic, SES,
TMDB synchronization, analytics persistence, and admin mutations live in the
separate `tv-info-backend` project.

## Contributing

First-time and experienced contributors are welcome. Start with the [open issues](https://github.com/25mohit/tv-info/issues) and [open pull requests](https://github.com/25mohit/tv-info/pulls) to avoid duplicating work. Issues marked **good first issue** or **help wanted** are useful starting points when available.

**Where to help:** Accessible keyboard and search interactions; watchlist and loading behavior; automated frontend tests and independent local-development fixtures.

1. Read [CONTRIBUTING.md](CONTRIBUTING.md) and fork the repository from `develop`.
2. Reproduce the issue locally, or explain your proposed improvement and how to test it. For larger changes, discuss the scope first.
3. Open a focused PR targeting `develop`, with relevant tests and concise verification evidence. Note any limitations and disclose material AI assistance.

If you would like to collaborate on a task, describe the part you can contribute in the relevant issue. Agree on the scope with your collaborator, credit actual shared work using GitHub's [co-author guidance](https://docs.github.com/en/pull-requests/how-tos/commit-changes/creating-a-commit-with-multiple-authors), and keep reviews constructive. Use local or authorized demo data and do not access production accounts or credentials.

### Contributor setup and checks

Use Node.js 22 and npm. Run `npm ci`, then `npm test`, `npm run lint`, `npm run typecheck` and `npm run build` as appropriate. Copy `.env.example` to an ignored `.env.local` only with an authorized local or demo backend. Catalog and account paths depend on the separate backend; a fully independent mock backend is not yet provided. Never use production credentials or real user data.

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup and review guidance.

## Contributors

Thank you to the contributors whose pull requests have been merged into this project. Select a card to visit their GitHub profile.

<table>
  <tr>
    <td align="center"><a href="https://github.com/Mahdere2"><img src="https://avatars.githubusercontent.com/u/120842516?v=4&s=160" width="80" height="80" alt="Mahdere2"/><br/><strong>@Mahdere2</strong></a><br/><a href="https://github.com/25mohit/tv-info/pull/3">PR #3</a></td>
    <td align="center"><a href="https://github.com/Shubham-Mohite7"><img src="https://avatars.githubusercontent.com/u/194464598?v=4&s=160" width="80" height="80" alt="Shubham-Mohite7"/><br/><strong>@Shubham-Mohite7</strong></a><br/><a href="https://github.com/25mohit/tv-info/pull/5">PR #5</a></td>
    <td align="center"><a href="https://github.com/daichunghy"><img src="https://avatars.githubusercontent.com/u/112932824?v=4&s=160" width="80" height="80" alt="daichunghy"/><br/><strong>@daichunghy</strong></a><br/><a href="https://github.com/25mohit/tv-info/pull/7">PR #7</a></td>
    <td align="center"><a href="https://github.com/sahilansari0002"><img src="https://avatars.githubusercontent.com/u/121565259?v=4&s=160" width="80" height="80" alt="sahilansari0002"/><br/><strong>@sahilansari0002</strong></a><br/><a href="https://github.com/25mohit/tv-info/pull/9">PR #9</a></td>
  </tr>
</table>

Want to contribute? See [open issues](https://github.com/25mohit/tv-info/issues) and [CONTRIBUTING.md](CONTRIBUTING.md).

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

## Self-hosted Docker deployment

The frontend can run as a production Docker container beside the backend. The
Compose file expects the backend Compose project to already be running and
connects to its Docker network so `http://api:5001` resolves internally.

On the server, copy `.env.docker.example` to `.env.docker`, set the same
`BACKEND_PROXY_SECRET` used by the backend, and verify the backend network name.
Then run:

```bash
docker compose --env-file .env.docker build
docker compose --env-file .env.docker up -d
docker compose --env-file .env.docker ps
curl http://127.0.0.1:3000
```

The frontend binds only to `127.0.0.1:3000`. A Cloudflare Tunnel or another
reverse proxy should publish that local origin as `https://tvinfo.space`.
Do not expose port 3000 directly to the internet.

Start the backend first from the sibling `tv-info-backend` directory:

```bash
docker compose up -d
docker compose ps
curl http://127.0.0.1:5001/api/health
```

If the backend was started with a custom Compose project name, find its network
with `docker network ls` and set `BACKEND_DOCKER_NETWORK` in `.env.docker`.


## License

Original frontend software and documentation are licensed under [MIT](LICENSE); see [LICENSE-SCOPE.md](LICENSE-SCOPE.md) for branding, third-party catalogue/media, assets, backend and other exclusions.
