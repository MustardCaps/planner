# CLAUDE.md

This repo is **Planner**, a self-scheduling team project planner. The full spec is
`docs/BUILD_SPEC.md`. Read it before doing anything, and treat it as the source of truth.

## How to work
- Build **one phase at a time**, in order. Only do the phase I ask for.
- At the end of each phase: run `npm run lint`, `npm run typecheck`, `npm test` and (from Phase 1)
  `npm run e2e`; fix failures; then STOP and tell me what changed and exactly how to test it.
- **Never commit, push, deploy, or create GitHub repos without asking me first.**
- If the spec is unclear or two parts conflict, ask me. Don't guess on anything that's hard to undo.
- Keep `docs/BUILD_SPEC.md` up to date when we agree on a change.

## Hard rules (from the spec)
- **Clean-room build.** Write all code fresh from the spec. Don't look for, import or reproduce
  code from the internal tool that inspired this, or from any private repository.
- **Nothing company-specific in the core**: no employer names, internal URLs, tenant IDs, real
  people's names or secrets — in code, tests, seed data, docs or commit messages. Company specifics
  only go under `deploy/<company>/`, and only in a company's copy of the repo.
- No telemetry or third-party analytics.
- Secrets come from environment variables or the host's secret store. Never commit `.env`,
  `planner.config.json` or `data/`.

## Code conventions
- npm workspaces monorepo: `apps/web` (Vite + React + TypeScript), `apps/api` (plain Node + TS),
  `apps/mcp`, `packages/scheduler`, `packages/schema`, `packages/permissions`, `packages/adapters`.
- TypeScript strict everywhere. Zod schemas in `packages/schema` are the single source of types.
- Frontend data: **Axios** (one client in `apps/web/src/api/client.ts`, typed functions per
  endpoint) + **TanStack Query** for all server state. Components never call Axios directly.
  **Zustand** for UI-only state. **TanStack Table** for grids. Gantt is custom SVG.
- React: small files. One component per file, about 150 lines; ESLint fails a component file over
  200 lines. Feature folders (`features/<name>/`), with pages only assembling pieces. Logic lives
  in hooks (`use<Thing>.ts`), forms use React Hook Form + Zod, server data only through TanStack
  Query hooks (never `useEffect` to fetch), derive values during render instead of storing them,
  and prefer Radix primitives for dialogs and menus. Other source files stay under ~400 lines.
- The full list is "React conventions" in `docs/BUILD_SPEC.md`.
- In `apps/web`, import project files through the `@/` alias (`@/features/...`), never `../`.
- `packages/scheduler` is pure: no I/O, no clock reads inside (pass `today` in).
- Dates use **Temporal**, imported only from `packages/schema/src/temporal.ts` (native if present,
  else `temporal-polyfill`). `Temporal.PlainDate` in code, `YYYY-MM-DD` strings in storage and the
  API. No legacy `Date` and no `date-fns`.
- No cloud SDK imports outside `packages/adapters/`; nothing imports from `deploy/`.
- Every adapter passes its contract test suite.
- ESLint + Prettier clean. Small, focused modules; tests next to the code.
