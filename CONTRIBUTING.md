# Contributing to TV Info

Thank you for helping improve the TV Info frontend. Contributions should solve real user problems and respect the project's software license and [asset and data scope](LICENSE-SCOPE.md).

## Setup

Use Node.js 22 (see `.nvmrc`) and npm. Fork this repository and create a focused branch from `develop`.

```bash
npm ci
npm test
npm run lint
npm run typecheck
npm run build
```

To run the interface, copy `.env.example` to an ignored `.env.local` only when you have an authorized local or demo backend, then use `npm run dev`. Catalog and account features require the separate backend; a fully independent demo is not currently provided. Never use production tokens, credentials, or real user data in your fork or tests.

## Contribution workflow

1. Search existing issues and PRs to avoid duplicated work.
2. Reproduce the problem or describe the user-facing improvement; confirm scope with a maintainer for large changes.
3. Keep changes focused. Add regression tests where practical and verify the actual behavior in a local or mock environment.
4. Open a pull request targeting `develop`. Include the problem, implementation, tests run or skipped, and relevant before/after evidence. Disclose material AI assistance and be prepared to explain your work.
5. Address review feedback before merging.

Potential areas include accessible search and watchlist interactions, resilient UI loading states, testing, and local-development improvements.

Report security vulnerabilities privately instead of posting sensitive details, exploit information, credentials or user data in public issues.
