# Build Spec: Planner — a self-scheduling project planner (portable, open core)

## What we're building

A shared web app a team uses to plan and track projects. You never type task dates. You enter
effort, owners, capacity and dependencies, and the planner works out every start and finish date
from each person's real availability (working days, capacity share, PTO, holidays). When someone's
time off changes, every schedule they're on updates by itself.

Features: projects list with health, Work Plan grid + Gantt, Milestones, Baselines, Resources,
RAID log, Weekly Status, History, Settings, a shared Team & Calendar, and Admin. After the web app
works: an MCP server so plans can be read and updated from AI tools, and a chatbot on top of it.

It's a project **planning and tracking** tool that sits above ticket trackers (Jira, GitHub
Issues): it answers "when will this ship, what's at risk, and who's overloaded?"

**It is built to be portable.** The core lives in my personal GitHub and contains nothing
company-specific. Any organization I work at gets its own copy plus a small deployment folder
for its hosting, storage, sign-in and settings.

## Hard rules

- **Clean-room build.** The idea came from a walkthrough video of a tool a friend built, shared
  with their permission. Build only from the behaviour described in this spec; write all code
  fresh; do not look for, import or reproduce code from that tool or any private repository.
- **The core repo is generic.** No employer names, logos, internal URLs, tenant IDs, holiday
  calendars specific to one company, real people's names, or secrets — in code, config, tests,
  seed data, docs or commit messages. Company specifics live only in a deployment folder inside
  that company's copy (see "Two-repo model").
- **No telemetry or third-party analytics**, ever.
- **Secrets** come from environment variables or the platform's secret store, never the repo or
  the stored documents. `.env` and `data/` are git-ignored.
- **License: MIT** (`LICENSE` at the root, my name and year).
- Work in phases. At the end of each phase: run the app, run the tests, summarize what changed, and
  STOP for me to test before moving on.
- Don't commit or push without asking me first.

## Two-repo model

```
github.com/<me>/planner                  (personal, MIT — the "core")
  everything generic: app, scheduler, local server, adapters, deploy templates, docs
            │
            │  fork / clone, keep "upstream" remote
            ▼
<company GitHub>/planner                 (one per company, private)
  = core, unchanged
  + deploy/<company>/   config, chosen adapters' settings, CI pipeline, infra files,
                        any company-only adapter or plugin
```

Rules that keep this working:
1. **Core never imports from `deploy/`.** A lint rule enforces it. A company copy should be able
   to pull every core update without merge conflicts, because it only adds files under
   `deploy/<company>/` (plus at most `planner.config.json` pointing there).
2. **Company-only code stays in the company copy.** If something written there turns out to be
   generally useful, it is not copied back; I re-implement it in the core myself if I want it.
   Changes flow one way: core → company.
3. **Extension points instead of edits.** Anything a company might need to change is a named
   plug-in chosen in config (see "Extension points"). If a company needs something the plug-ins
   can't do, add a new extension point to the core rather than editing core files in the copy.
4. **Releases**: the core uses semantic versioning with git tags and a `CHANGELOG.md`. Company
   copies upgrade by merging a tag. Stored documents carry `schemaVersion` and are upgraded on read,
   so upgrades never need manual data fixes.

## Architecture (lightweight and platform-agnostic)

A static single-page app, one small API, and one JSON document per project. No database server.
The frontend builds to plain static files, so any host can serve it.

```
Browser: React SPA (Vite build → static files in apps/web/dist)
   │  Axios + TanStack Query, bearer token (dev stub locally, OIDC when deployed)
   ▼
API core: plain Node request handlers (CRUD + permissions + scheduling + validation)
   │                      ▲ wrapped by ONE host adapter (from config):
   │                      │ local │ container │ azure-functions │ aws-lambda │ (company plug-in)
   ▼
Storage interface ──► ONE storage adapter (from config):
   │                  fs │ azure-blob │ sharepoint │ s3 │ (company plug-in)
   ▼
Documents:  projects/<id>.json   projects/index.json   team/calendar.json   team/people.json
            admin/settings.json  history/<id>/<yyyy-mm>.jsonl   trash/<id>.json
            computed/<id>.json (scheduler output, a cache)   previews/<id>.json (Phase 10)
   ▲
   │  same API core
MCP server ──► chatbot (Phases 9–10)
```

- **API core** (`apps/api/src/core/`): framework-free handlers of the form
  `handle({ method, path, user, body, headers }) → { status, body, headers }`. Routes:
  - Projects: `GET/POST /projects`, `GET/PUT/DELETE /projects/:id`,
    `PUT /projects/:id/sharing`, `GET /projects/:id/history`.
  - Baselines: `POST /projects/:id/baselines`, `POST /projects/:id/baselines/:bid/activate`,
    `DELETE /projects/:id/baselines/:bid`.
  - Team: `GET /calendar`, `POST /calendar/time-off`, `PUT/DELETE /calendar/time-off/:id`,
    `PUT /calendar/holidays`, `PUT /calendar/blocked-windows`, `GET/POST /people`,
    `PUT/DELETE /people/:alias`, `GET /people/search?q=` (the `directory` plug-in).
    (No whole-document `PUT /calendar`: `GET /calendar` hides other people's notes, so a
    whole-document write would erase them.) `PUT /calendar/holidays` and `PUT
    /calendar/blocked-windows` replace the whole list, which is safe because only admins call them
    and admins see everything.
  - Admin: `GET/PUT /settings`, `POST /admin/reindex`.
  - Mutations and previews (Phase 9): `POST /mutations` (make one change in the shared mutation format) and
    `POST /previews` (work out what it would do and store it). Phase 10 adds `POST /previews/:id/apply` and
    `POST /chat`.
  - `GET /config/public` (branding, feature flags and the scheduling `today`).

  The core does authorization (see "Permissions"), validation (Zod) and scheduling on save and
  on stale reads (see "Saving, consistency and history"). It never imports a cloud SDK.
  Built with `tsup` to a single ESM file (`apps/api/dist/`) that any host adapter can wrap.
- **Shared packages**: `packages/scheduler` (scheduler + calendar), `packages/schema` (Zod schemas
  and the TypeScript types inferred from them), `packages/permissions`. Pure TypeScript, no I/O,
  imported by both the browser (instant re-scheduling while editing) and the API (authoritative
  on save).
- **Concurrency and consistency**: each project document is the source of truth.
  `projects/index.json` (one summary entry per project with the card details, so the list
  doesn't re-run the scheduler)
  and History are derived from the project documents and can be rebuilt. Saves send the ETag they
  loaded; a mismatch returns 409 and the UI offers to reload. Full rules in "Saving, consistency
  and history".
- Dates: all scheduling math uses **dates without times**, never timestamps. In code they are
  `Temporal.PlainDate`; in stored documents and API bodies they are `YYYY-MM-DD` strings. See
  "Dates and time (Temporal)".
- **The scheduling day** (`today`) is the current date in `calendar.timeZone` from config, worked
  out by the API. The browser never uses its own clock for scheduling. It takes `today` from
  `GET /config/public` and fetches it again when the tab regains focus, so an edit preview and the
  saved result use the same date.

## Stack and tooling

**Frontend (`apps/web`)**
- **Vite + React + TypeScript** (strict mode). Builds to static files in `apps/web/dist/`.
- **React Router** for routes (`/projects`, `/projects/:id/:tab`, `/team`, `/admin`).
- **Axios** for all HTTP: one shared instance in `apps/web/src/api/client.ts` with `baseURL`
  `/api`, an auth interceptor that attaches the bearer token, and a response interceptor that
  turns 401 into a sign-in redirect and 409 into a typed `ConflictError`. Every endpoint gets a
  typed function in `apps/web/src/api/` (e.g. `getProject(id)`, `saveProject(id, doc, etag)`),
  validated with the Zod schemas from `packages/schema`. Components never call Axios directly.
- **TanStack Query** for all server state: query-key factory in `apps/web/src/api/keys.ts`;
  `useQuery` hooks per resource; `useMutation` for saves with the ETag in `If-Match`, optimistic
  updates for small edits, rollback plus a "someone else changed this — reload?" dialog on 409,
  and invalidation of `projects` index and calendar-dependent queries after saves. React Query
  Devtools in development only.
- **Zustand** for UI-only state (selected task, open side panel, grid grouping/filters, Gantt
  zoom, unsaved edit buffer). Server data never lives in Zustand.
- **TanStack Table** for the Work Plan, Milestones, RAID and People grids (grouping, filtering,
  column sizing, keyboard navigation). **TanStack Virtual** if a grid passes ~200 rows.
- **Gantt and heatmap**: custom SVG React components (no Gantt library).
- **React Hook Form + Zod** for forms (new project, task panel, settings).
- Styling: **Tailwind CSS** with CSS variables for theming from `org.theme`; **Radix UI**
  primitives for dialogs, popovers, menus and tooltips (accessible by default).
- Dates: **Temporal** (through the shim in "Dates and time (Temporal)"); no `date-fns`, Moment
  or Day.js.

### React conventions

Rules for all code in `apps/web`. The ones marked *(lint)* fail `npm run lint`; the rest are
reviewed.

**Structure**
- One component per file, about 150 lines. A component file over 200 lines fails lint *(lint)*.
  Other source files stay under about 400 lines *(lint)*.
- Organize by feature: `src/features/<name>/` holds that feature's components, hooks and tests.
  Pages in `src/pages/` only assemble feature components. Shared, feature-free pieces live in
  `src/components/`.
- Logic lives in hooks (`use<Thing>.ts`); components describe the UI.
- Files sit flat in their feature folder, with the test beside the file it covers
  (`Modal.tsx`, `Modal.test.tsx`). No folder per component and no `index.ts` barrel files. A
  component becomes a folder only when it grows past about five files of its own (subcomponents,
  hooks, types), as a Gantt chart will.
- Test by behavior, not one test per file: a page test also covers the small components it uses.
  Give a separate test to reusable components with an accessibility contract (like `Modal`), hooks
  with real logic, and pure helpers. Trivial display components need none.
- Import project files through the `@/` alias (`@/features/...`), never `../`. Same-folder `./`
  imports are fine.

**State and data**
- Derive values while rendering instead of storing them. Keep state as local as possible and lift
  it only when two components need it.
- Server data comes only through TanStack Query hooks. Components never call Axios *(lint)* and
  never fetch in `useEffect`. Zustand holds UI-only state, never server data.
- Query keys come from the factory in `src/api/keys.ts`. A query that can be idle (no id yet) uses
  `skipToken` and its own key, never another query's key.
- Forms use React Hook Form with a Zod schema as the single source of validation.

**Effects and rendering**
- `useEffect` is for syncing with something outside React (the page title, a timer, the sign-in
  redirect). Never use it to compute values from other state. Dependency lists are complete
  *(lint)*, and render functions stay pure *(lint)*.
- List `key`s are stable ids, never the array index for anything that can reorder.
- Don't add `useMemo` or `useCallback` without a measured reason.

**Accessibility** *(partly lint: `jsx-a11y`)*
- Use real elements: `<button>` for actions, a `<label>` for every input. No clickable `<div>`s.
- Dialogs, menus, popovers and tooltips use Radix primitives; don't hand-roll focus handling.
- Color is never the only signal; give icons an accessible name.

**Errors and loading**
- Every query shows loading, error and empty states; an error never renders as a blank page.
- An **error boundary** wraps the routes, so one crashing component shows a message and a
  "Reload" action instead of a blank page. It resets when the route changes and never shows stack
  traces to users. Errors go to the browser console only (no telemetry). It is required from the
  Work Plan page onward (Phase 4), where the UI gets complex.
- Test what a user sees and does: Testing Library queries by role and label, the network mocked
  with MSW. Every bug fix comes with a regression test that fails without the fix.

**API (`apps/api`)**: Node 22.22+ (24 recommended), TypeScript, no web framework (handlers + host adapters), Zod,
built with `tsup`.

**Repo-wide**
- **npm workspaces** monorepo; root scripts run across all packages.
- **TypeScript** project references; `npm run typecheck` = `tsc -b`.
- **ESLint** (flat config: `typescript-eslint`, `eslint-plugin-react-hooks`,
  `eslint-plugin-jsx-a11y`, `@tanstack/eslint-plugin-query`, import-boundary rules) and
  **Prettier** (ESLint does not fight Prettier: `eslint-config-prettier`).
- **Husky + lint-staged**: on commit, Prettier + ESLint on staged files and the
  "nothing company-specific" check.
- **Vitest** (unit and component tests with Testing Library; MSW to mock the API in component
  tests) and **Playwright** (end-to-end against the real local API).
- **GitHub Actions** in the core: install → lint → typecheck → test → build → e2e on every push
  and pull request.
- No Docker or cloud account needed to develop or run locally.

### Dates and time (Temporal)
We write against the **Temporal** API, the JavaScript standard for dates, so that when runtimes
ship it natively the app only drops a polyfill.
- **One import point**: `packages/schema/src/temporal.ts` exports
  `Temporal = globalThis.Temporal ?? <Temporal from temporal-polyfill>`. Every package and app
  imports Temporal from there. That file is the only place `temporal-polyfill` is imported.
  Types come from the polyfill until TypeScript's built-in lib includes Temporal.
- **Dropping the polyfill**: once the Node LTS we target and the browsers we support all ship
  Temporal, delete the fallback in that one file and remove the dependency. No other code changes,
  and a `CHANGELOG.md` entry records it.
- **Types**:
  - Dates without times (task dates, PTO, holidays, `today`) are `Temporal.PlainDate`.
  - Moments (`lastChange.at`, `setAt`, preview expiry) are `Temporal.Instant`.
  - The configured zone is a time zone ID string used with Temporal.
  - Write idiomatic Temporal (`add`, `until`, `PlainDate.compare`), not wrappers that imitate
    another date library.
- **At the edges**: documents and API bodies hold strings: `YYYY-MM-DD` for dates and ISO 8601
  UTC for instants. Zod schemas in `packages/schema` check the format and convert to and from
  Temporal values. Nothing stores a Temporal object or a `Date` directly.
- **Clock**: only the API's injectable clock reads the time: `Temporal.Now.plainDateISO(
  calendar.timeZone)` for `today` and `Temporal.Now.instant()` for moments. `packages/scheduler`
  never reads the clock; `today` is passed in. The browser gets `today` from the API.
- **No legacy `Date`**: lint bans `Date`, `Date.now()` and `new Date()` everywhere except where a
  third-party library or cloud SDK requires it (inside `packages/adapters/` or a component that
  wraps such a library), and there it is converted to Temporal immediately.

## Local development

```
npm install
npm run seed      # demo project + team into ./data
npm run dev       # Vite (http://localhost:5173, hot reload) + API (:8787, restarts on change)
```
- Vite proxies `/api/*` to the API, so the browser sees one origin, same as production.
- Dev sign-in: a "sign in as <alias>" switcher in the header (dev-stub auth only) to test as
  owner, editor or viewer.
- Data lives in `./data/` as readable JSON; `npm run reset` wipes it and re-seeds;
  `npm run reindex` rebuilds `projects/index.json` from the project files.
- `npm test` (Vitest, `--watch` while working), `npm run e2e` (Playwright),
  `npm run lint`, `npm run format`, `npm run typecheck`.
- `npm run build` → `apps/web/dist/` (static) + `apps/api/dist/` (one file);
  `npm start` serves both from the `local` host to check the production build.
- Adapter work only: `docker compose -f dev/emulators.yml up azurite minio`, then
  `npm run test:contracts -- --adapter <name>`.

## Extension points

Each is an interface in the core, selected by name in config. Built-in implementations live in
`packages/adapters/src/<kind>/<name>/`; a company copy can add its own under `deploy/<company>/plugins/` and
point config at it. **Every implementation must pass that kind's contract test suite**
(`packages/adapters/contracts/<kind>.test.ts`, exported so plug-ins can import it), which a plug-in can run against itself.

| Kind | Interface | Built in |
|---|---|---|
| `storage` | `get(key) → {data, etag} \| null`, `put(key, data, {ifMatch?, ifNoneMatch?: '*'}) → {etag}` (throws `ConflictError`), `append(key, line)`, `list(prefix)`, `move(from, to)` | `fs`, `memory` (tests, with fault injection: fail the Nth write); examples: `azure-blob`, `s3`, `sharepoint`, `artifactory`. Data is always kept as files in a file or object store, never in a database |
| `host` | wraps the API core for a runtime | `local` (Node `http`; in `npm start` also serves `apps/web/dist/`), `container` (same + Dockerfile); examples: `azure-functions`, `aws-lambda` |
| `auth` | `getUser(request) → {alias, name, email, groups[]}` | `dev-stub` (local only, refuses to run when `NODE_ENV=production`), `oidc` (validates JWTs from any OIDC provider — Entra ID, Okta, Google Workspace, Auth0 — by issuer/audience/JWKS from config), `header` (trusts a header set by a platform's built-in auth, behind an explicit flag) |
| `directory` | `searchable`, `search(query) → Promise<people[]>`, `get(alias) → Promise<person \| null>` | `manual` (not searchable: People page only); example: `microsoft-graph` |
| `holidays` | `holidaysForYear(year) → Promise<[{date, name}]>` (dates are the days people are off) | `none`, `us-federal`, plus a data-file loader for any custom list |
| `ai` | `chat(messages, tools) → response` | none until Phase 10; examples behind the same interface |

The storage contract suite proves these guarantees, which "Saving, consistency and history"
relies on. A conditional `put` is an atomic compare-and-swap: when N writers race on one key with
the same `ifMatch`, exactly one wins and the rest get `ConflictError`. `ifNoneMatch: '*'` fails if
the key already exists. A `put` either fully replaces the document or leaves it unchanged. Each
`append` adds one whole line: concurrent appends never interleave, and a failed append adds nothing
or one whole line. No guarantee spans two keys.

Example implementations ship with contract tests that run against a local emulator where one
exists (e.g. Azurite, MinIO in Docker) and are skipped otherwise.

## Sign-in (SSO)

Sign-in is configuration, not code, for each company.
- **Browser**: `oidc-client-ts` runs the standard single-page-app flow (Authorization Code +
  PKCE, no client secret): redirect to the company's identity provider → `/auth/callback` →
  token kept in memory and session storage, silent renew before expiry, logout. The Axios client
  attaches the token to every API call.
- **API**: the `oidc` auth plug-in validates the token (issuer, audience, signature via JWKS) and
  reads alias, name, email and groups.
- **Per company**: IT registers the app and provides an issuer URL, client ID and audience, and
  approves the redirect URL. Those go in `auth.options`; nothing else changes.
- **Platform-provided sign-in** (a host or proxy that signs users in itself): set the `header`
  adapter instead and the app skips its own login screen.
- **Locally**: the dev "sign in as <alias>" switcher for speed, plus `npm run dev:sso`, which
  starts a mock OIDC provider (`oauth2-mock-server`) so the real sign-in flow can be tested on
  the laptop.
- **Who can get in**: `access.allowedGroups` or `access.allowedEmails` in config (empty = anyone
  who can sign in). **What they can do**: project owner/editor/viewer and planner admins, as in
  "Permissions".

## Deploying from your laptop

Deploying is one command run locally; CI deploys are optional.
- `npm run deploy` builds everything, then hands off to the configured host plug-in's deploy
  step, which pushes the static site and the API to the target named in `deploy.target` in the
  config. `npm run deploy:preview` does the same to a separate preview URL.
- The command prints what it will deploy and where, and asks for confirmation before deploying
  to production (skip with `--yes`).
- Each host plug-in documents the one-time setup it needs (account login, where to put the
  storage key and sign-in settings as environment variables on the host). Secrets are set on the
  host, never committed.
- First targets (Phase 8): a simple personal demo target (e.g. Vercel, with S3 or Vercel Blob
  storage) for sharing with demo data, plus the container, Azure and AWS templates. Real company
  data only goes to infrastructure that company approves.
- Moving data up: `npm run export` locally, then `npm run import -- --config <deploy config>`.

## Configuration

`planner.config.json` (path overridable with `PLANNER_CONFIG`), validated with Zod at startup;
the app refuses to start on an invalid config and says exactly what's wrong. Secrets are never in
this file — only the **names** of env vars that hold them.

```json
{
  "org": { "name": "Example Co", "shortName": "Example", "logoUrl": null, "theme": { "accent": "#5b5bd6" } },
  "storage": { "adapter": "fs", "options": { "dir": "./data" } },
  "host": { "adapter": "local", "options": { "port": 8787 } },
  "auth": { "adapter": "dev-stub", "options": {} },
  "directory": { "adapter": "manual" },
  "holidays": { "adapter": "us-federal" },
  "calendar": { "workWeek": [1, 2, 3, 4, 5], "timeZone": "America/Los_Angeles" },
  "admins": { "aliases": [], "group": null },
  "access": { "allowedGroups": [], "allowedEmails": [] },
  "ai": { "adapter": null, "maxToolCalls": 10 },
  "restore": { "drainSeconds": 60 },
  "deploy": { "target": null, "previewTarget": null },
  "features": { "mcp": false, "chatbot": false },
  "plugins": []
}
```

The repo ships `planner.config.example.json` (like the above, no real values). `planner.config.json`
is git-ignored in the core; a company copy commits its own under `deploy/<company>/`.

## Core concepts (read before coding)

### Working calendar per person
A person's **working day** is a day in the configured work week that is not a holiday and not
covered by one of their time-off entries marked "counts as unavailable". Time-off types: PTO,
On-call, Other. On-call can be marked unavailable ("no project work these days") or available.

### Capacity
Each project member has a **capacity** on that project from 0 to 1 — the share of their working
days that goes to this project (1 = full time, 0.5 = half time). 0 is allowed (on the project but
not working on it now); tasks owned by someone at 0 get "No forecast".

### Tasks
Fields: code, name, workstream, priority (P0–P3 or none), status (Not started / In progress /
Blocked / Done), owner, also-involved people, linked milestones, **LOE** (original estimate, working
days), **remaining days** (defaults to LOE), predecessors (finish-to-start), start mode (Auto /
Pinned date), end mode (Auto / Pinned date), notes, **actual start** and **actual finish**.
- Actual dates are recorded by the server from status changes, using `today`. Leaving Not
  started sets actual start if it's empty. Moving to Done sets actual finish, and actual start too
  if it's empty. Reopening a Done task clears actual finish. Editors can correct actual dates in
  the task panel; they are the only task dates anyone types.
- `% complete` is computed: `(LOE − remaining) / LOE`, or 100% when Done.
- Task codes: `<project prefix>-<workstream #>.<2-digit seq>`, e.g. `CP-1.01`. The prefix
  defaults to the project's initials and can be changed in Settings.

### The scheduler (pure function, the heart of the app)
`schedule(project, tasks, members, calendars, today) → { taskDates, milestoneForecasts, warnings,
explanations }`

1. Build the dependency graph; reject cycles with a clear error naming the tasks involved.
Every task, milestone and launch date has one of three **forecast kinds**: `concrete` (a date),
`earliestPossible` (shown as "Earliest possible <date>"), or `none` (shown as "No forecast" plus
the reason). The UI always shows the reason, never a bare blank.

2. Process tasks in topological order. For each task that isn't Done:
   - **Earliest start** = the latest of: project start date, `today`, and the owner's next
     working day after the latest predecessor finish. (A task with no owner uses the team work
     week and holidays.)
   - **In progress / Blocked**: the start is the actual start. Only the remaining days are
     scheduled, beginning at the later of `today` and the earliest start.
   - **Pinned start**: use it; warn if it is before the earliest start ("pinned before a
     predecessor"). If the owner isn't working that day, work begins on their next working day.
     That day becomes the start, with the warning "pinned start is a non-working day".
   - **Finish**: walk forward over the owner's working days from start, adding the owner's capacity
     each day, until the total reaches `remaining days`. The finish is that day.
   - **Pinned end**: use it; warn if the effort doesn't fit in the owner's capacity between start
     and the pinned end. A pinned end on a non-working day is kept as is (it's a deadline). A
     pinned end before the start is ignored: the finish is computed as if Auto, with the warning
     "pinned end is before start".
3. **No forecast** (`none`): no estimate, no owner, owner's capacity on this project is 0, or the
   owner has no working day within 5 years of the start. The last check also stops the finish
   loop, so it always ends. Such a task still gets an earliest start for its dependents to use.
4. **Earliest possible**: a task downstream of a `none` task treats that predecessor as finishing
   no earlier than the predecessor's own earliest start. If the downstream task has its own owner
   and estimate, it gets `earliestPossible` dates computed that way. If it lacks either, it is
   `none` with its own reason. `earliestPossible` propagates the same way to its dependents.
5. **Done tasks** keep their actual dates. A Done task with no actual finish (e.g. imported) uses
   its last computed finish, with a warning.
6. **Over-allocation warning**: on any day where one person's overlapping tasks in this project
   need more than their capacity. Within one project only in v1; no cross-project load and no
   automatic leveling (warn only).
7. **Explanation** for every date, shown in the task panel, e.g.
   "Earliest start is Thu 12/10 because CP-3.01 (latest predecessor) finishes Wed 12/9", or
   "No forecast: CP-1.02 has no estimate".
8. **Milestone forecast** = latest finish among its linked tasks. If any linked task is `none`, the
   milestone is `earliestPossible` (the latest known finish, or the `none` tasks' earliest
   starts if those are later) as long as at least one linked task has a date. If none has a date,
   the milestone is `none`. The reason names the tasks holding it back. A milestone with no linked
   tasks is `none` ("no linked tasks").
9. **Project launch forecast** = the forecast (and kind) of the launch milestone picked in
   Settings, or else the latest task finish under the same rules.
10. **Variance** = working days between forecast and the active baseline (team calendar). Shown
    for `concrete` forecasts, shown as "≥ +N wd" for `earliestPossible`, not shown for `none`.
11. **Blocked windows** (e.g. a code freeze) never move dates. They're shaded on every Gantt, and a
    milestone forecast that lands inside one gets a warning.
12. **Load** (for the Resources heatmap): on each working day from start to finish, a task uses
    the owner's capacity, except on the finish day, which uses only what is left of `remaining`.
    Weekly load % for a person = total effort scheduled that week ÷ (capacity × their working days
    that week). Within one project only.

**Decisions made while building Phase 2** (where the rules above left room):
- `calendar.workWeek` numbers days 0 = Sunday ... 6 = Saturday (so Monday to Friday is `[1,2,3,4,5]`).
- A **pinned start** is compared with the latest predecessor's finish only (that's what the
  "pinned before a predecessor" warning means). It is not floored at `today`.
- Several reasons for "No forecast" are joined: "CP-1.02 has no estimate and has no owner". An
  owner who isn't a project member counts like capacity 0, with its own wording.
- A **Done task with no actual finish** uses, in order: its finish from the last calculation
  (the API passes it in as `previousFinishes`), its actual start, then today; always with a warning.
- A **pinned end** does not change load: effort follows the capacity walk from the start.
- **Milestone variance** compares the milestone's baseline `finish` with its forecast. The project's
  `varianceWd` compares the baseline's `launch` with the launch forecast. Both use team working days
  and keep their number for `earliestPossible` (the kind tells the UI to show "≥ +N wd").
- **Over-allocation** is a warning on every task that has effort on a day when its owner's total
  exceeds their capacity.
- Holidays come from a provider (`holidays.adapter`): `none` or `us-federal` (weekend holidays are
  observed on the Friday before or the Monday after), plus the Calendar page's additions and removals.

Not in v1: the critical path and its toggle, deferred until rules for pins and unknown finishes
are written; also cross-project over-allocation.

The scheduler must be deterministic, have no I/O, and run on both server and client so edits
re-schedule instantly in the UI and are re-checked on save.

### Health (computed by rule)
Default rule, editable by admins in Admin → Health rules:
- **Red**: launch forecast is more than N working days (default 5) after target, or a P0 task or
  milestone is overdue, or there's an open High-severity issue.
- **Amber**: launch forecast is 1–N working days late, or slipping against the baseline, or there
  are open High-severity risks or tasks missing estimates, or the launch has no forecast.
- **Green**: otherwise.
Show the rule that fired as a tooltip next to the badge.
Definitions used by the rule: a task is **overdue** when it isn't Done and its pinned end date is
before today; a milestone is overdue when its target is before today and it still has unfinished or
no linked tasks (any overdue milestone counts, as milestones have no priority). A risk's
**severity** is impact × probability (Low 1, Medium 2, High 3), **High** at 6 or more; an issue's
severity is its impact. An item is **open** unless its status is Closed, Resolved, Done or Cancelled.
"Tasks missing estimates" means tasks that aren't Done and have neither remaining days nor an estimate.
A project with no tasks has no launch forecast, so it starts Amber.

### Permissions
Roles: **planner admin** (config aliases or group); per project one **owner**, plus **editors**
and **viewers** added by alias (looked up through the `directory` plug-in). "Signed-in" below means
anyone allowed in by `access`.

| Action | Who |
|---|---|
| See a project (list entry, plan, History) | Not private: every signed-in person. Private: owner, editors, viewers, admins. Anyone else gets 404, not 403 |
| Create a project | Any signed-in person; they become its owner |
| Change plan fields (see below) and baselines | Owner, editors, admins |
| Change sharing (`isPrivate`, `editors`, `viewers`) or transfer `ownerAlias` | Owner, admins |
| Delete a project (to trash) | Owner, admins |
| Restore from trash, rebuild index, health rules, Admin page | Admins |
| Add, edit or delete time off and on-call | That person for their own entries; admins for anyone |
| See time off | Every signed-in person sees dates and whether the person is unavailable or on call. Only the person and admins see the type (PTO/Other) and the note |
| Edit holidays and blocked windows | Admins |
| Add a person to Team | Any signed-in person. A person can edit their own name; admins can edit or remove anyone |
| See people's names, aliases and emails (People page) | Every signed-in person. Shareable exports still omit emails |

**Write contract for projects.** The server, not the request, decides these fields:
- **Plan fields**, set through `PUT /projects/:id`: `name, description, idPrefix, startDate,
  targetLaunch, launchMilestoneId, members, workstreams, tasks, milestones, raid` and weekly status
  drafts.
- **Sharing fields**, set only through `PUT /projects/:id/sharing`: `isPrivate, editors, viewers,
  ownerAlias`.
- **Server-owned fields**, never taken from a request: `schemaVersion, id, revision, lastChange,
  deletedAt`, baselines (changed only through the baseline routes, with `setBy`/`setAt` filled
  in by the server), and published weekly status snapshots.
- Scheduler output isn't part of the project document (it's in `computed/<id>.json`), so a
  request can't set it.

In a `PUT /projects/:id` body, server-owned fields are ignored and replaced with the stored values.
A body that changes a sharing field or a published snapshot is rejected with 403 naming the field.

**Team changes and private projects.** A calendar or people change re-schedules affected projects
as the system, not as the person who made the change. The response never names, counts or
describes projects that person can't see.

### Saving, consistency and history
**Source of truth.** Each `projects/<id>.json` is authoritative for its project.
It holds only what people enter. `computed/<id>.json` (the scheduler's output, a cache),
`projects/index.json` and History are derived from it and can be rebuilt. **A recalculation never
writes the project file, so its ETag changes only when someone edits the project**; that ETag is
the only one `If-Match` checks. History is recorded from a project's first version, so it starts
in Phase 1; the History tab comes in Phase 7.

**A project save** (`PUT /projects/:id`, `PUT /projects/:id/sharing`, baseline routes):
1. Load the project; check permissions and `If-Match`. A stale ETag → 409.
2. If History has no entry for the stored `revision`, append the stored `lastChange` first. This
   repairs a previous save that was interrupted.
3. Apply the change and run the scheduler with the server's `today`. Increment `revision` and set
   `lastChange = { revision, by, at, via, changes: [{ path, old, new }] }`. `via` is
   `ui | mcp | chatbot | import`. Changes in scheduler output are not recorded.
4. Write the project with `ifMatch`. **This is the commit point**: if it fails, nothing changed and
   the client gets the error.
5. Write `computed/<id>.json`, append `lastChange` to History, then update this project's index
   entry. If any of these fails, the save still succeeds. The response says so, and the next read
   repairs it.

**Creating** a project writes it with `ifNoneMatch: '*'` (revision 1, `lastChange` = created),
then does step 5. **Deleting** moves it to `trash/`, then removes its index entry and records the
deletion in History.

**Index updates** are read-modify-write with `ifMatch`. On conflict the API re-reads the index,
re-applies only its own project's entry, and retries (up to 5 times, with jitter). Two people saving
different projects at once therefore both land in the index. Each entry carries its project's
`revision`, and a save never replaces an entry with one from a lower revision. (Repair is
different: it always makes an entry match its project file.) The index holds `asOf` (the `today`
it was built for) and, per project, `id, name, ownerAlias, isPrivate, editors, viewers,
revision`, plus from Phase 2 `percentComplete, health, healthReason, launchForecast` (with kind
and reason), and from Phase 5 `varianceWd`.

**Who sees a card is decided by the project file, never the index.** The index supplies card
details only.
- `GET /projects` uses the index's sharing fields to pick candidate cards for the caller. It then
  reads each candidate's project file (in parallel) and returns the card only if the file's
  current sharing settings let the caller see it.
- A stale index entry, whether from a failed update, a repair that ran mid-save, or a rebuild from
  an older copy, can therefore never show a card to someone who has lost access. The cost is one
  read per card, which is fine at team scale.
- In the other direction, someone just given access may not see the card until the entry is
  repaired, but they can open the project by its link right away.
- Sharing changes are saved like any other save (project file first, then the index).
- The project page and every project route also check the project file's current sharing
  settings.

**Repair and freshness.**
- `computed/<id>.json` records what it was computed from: the project's `revision`, and in `asOf`
  the `today` and the ETags of `team/calendar.json` and `team/people.json`. When a project is read
  and that file is missing or any of these differ (an edit whose step 5 failed, a new day, or a
  calendar or people change), the API re-runs the scheduler, returns fresh results, and rewrites
  `computed/<id>.json` with a plain `put`. Last writer wins is fine, because every reader checks
  these inputs again. Recalculations never touch the project file, never change `revision`, and
  aren't recorded in History.
- Reading a project also repairs its History (step 2) and its index entry if the entry is behind.
- `GET /projects` rebuilds the whole index from the project documents when the index is
  missing, unreadable, or its `asOf` isn't today (never during a restore; see "Data
  portability"). That re-runs the scheduler for each project,
  which is fine at team scale. So the cards are never more than a day out of date and never miss
  a repair for more than a day. `npm run reindex` and Admin → Rebuild index do the same on demand.
- Calendar and people saves (read-modify-write with `ifMatch` and retry) then rewrite the
  affected projects' `computed/` files and index entries, never their project files. This is
  best-effort: every member's project for a time-off change; every project for holidays or
  blocked windows. Anything missed is fixed by the rules above.
- History readers ignore duplicates of the same `(projectId, revision)`, so repairs can safely run
  twice.

**In the browser**: autosave (debounced) with a header indicator: "Saving…" / "All changes saved"
/ "Unsaved changes" with a Save button if autosave fails. On 409, the conflict dialog offers to
reload.

### Project JSON shape (`projects/<id>.json`)
```
{ schemaVersion, id, revision, name, description, idPrefix, startDate, targetLaunch,
  launchMilestoneId, ownerAlias, isPrivate, editors[], viewers[], deletedAt,
  lastChange:{ revision, by, at, via, changes[{ path, old, new }] },
  members[{ alias, capacity }],
  workstreams[{ id, num, name }],
  tasks[{ id, code, name, workstreamId, priority, status, ownerAlias, alsoInvolved[],
          milestoneIds[], loe, remaining, predecessorIds[], start:{mode,date}, end:{mode,date},
          actualStart, actualFinish, notes }],
  milestones[{ id, code, name, acceptance, notes, ownerAlias, target, confidence }],
  baselines[{ id, label, setBy, setAt, active, launch, items:{ <taskOrMilestoneId>: {start,finish} } }],
  raid[{ id, code, category, type, description, probability, impact, mitigation, ownerAlias,
         trigger, due, status, escalated, relatedTaskIds[] }],
  weeklyStatus[{ weekOf, draft, published, sections:{ highlights, lowlights, asks }, snapshot }] }
```
Scheduler output is never stored in the project file. Bump `schemaVersion` and add a migration
function whenever the shape changes; the API upgrades documents on read. If an older document
holds scheduler output, the migration drops it.

### Scheduler output (`computed/<id>.json`)
```
{ projectId, projectRevision, asOf:{ today, calendarEtag, peopleEtag },
  tasks:{ <taskId>: { start, finish, kind, reason, warnings[], why } },
  milestones:{ <milestoneId>: { forecast, kind, reason, variance, warnings[] } },
  project:{ health, healthReason, percentComplete, launchForecast:{ date, kind, reason },
            varianceWd } }
```
`asOf` also records `settingsEtag` and `configKey` (the work week and holiday provider), so a change
to either recalculates. For a task with kind `none`, `start` is its earliest start and `finish` is
null. `percentComplete` is 0 to 100, each task weighted by its estimate (null if none has one).
`varianceWd` and `variance` are positive when late.
`kind` is `concrete | earliestPossible | none` (see "The scheduler"). Only the API writes this
file. `GET /projects/:id` returns `{ project, computed }` with the project file's ETag. Setting a
baseline copies its `items` from a fresh scheduler run, never from this cache.

### Data portability
Backups and shareable exports do different jobs. Neither ever contains secrets, tokens or
`planner.config.json`.
- **Full backup**: `npm run export` writes `planner-backup-<date>.zip`, with everything needed to
  recover an instance. That is every document: projects, index, team calendar including notes,
  people including emails, settings, History and trash. It skips open chatbot previews and
  `computed/` (both are rebuilt or discarded). It runs
  with the deployment's storage config, so only an operator can make one, and the file is
  confidential. It is also how data moves from local files to a company's own storage.
- **Restore**: `npm run import <file>` restores a full backup into an **empty** store and refuses
  a non-empty one unless `--force` is given. It validates the whole archive first (Zod schemas,
  `schemaVersion` migrations, references between documents) and writes nothing if anything fails.
  It then:
  1. writes the marker `admin/restore-in-progress.json` (who, when, archive name);
  2. waits `restore.drainSeconds` (default 60; set it longer than the host's request timeout), so
     that writes already in progress finish before restore touches anything;
  3. moves every document that isn't in the archive (except the marker) to
     `pre-restore/<timestamp>/`, so the result matches the archive exactly and nothing is lost;
  4. writes every document from the archive;
  5. rebuilds `computed/` and the index;
  6. deletes the marker, only after everything above succeeded.

  While the marker exists, the API answers every route except `GET /config/public` with 503
  "Restore in progress", and runs no automatic repairs or index rebuilds. The API checks the
  marker when a request starts and again just before its commit write, so a save that began
  before the marker appeared can't commit during the restore.

  `--force` means **replace**: the store ends up exactly matching the archive (steps 1–6). Resuming
  an interrupted restore is the same command with `--force`; the steps are safe to repeat, and the
  marker is cleared when it finishes.
- **Shareable export**: `npm run export -- --share --project <id> [--project <id> …]` writes
  `planner-share-<date>.zip` with only the selected projects. It contains each member's name and
  alias and the dates each member is unavailable (needed to reproduce forecasts). It omits emails,
  time-off types and notes, History, trash and settings. `npm run import -- --share <file>` adds
  those projects as new projects owned by the person running it, with new ids and nothing
  overwritten. Use this, not a full backup, to move a plan between companies' instances.

## Repo layout (core)

```
apps/web/            Vite + React + TS UI
apps/api/            API core, auth, host wiring
apps/mcp/            MCP server (Phase 9)
packages/scheduler/  scheduler + calendar (pure TS)
packages/schema/     Zod schemas + inferred types
packages/permissions/
packages/adapters/   storage/host/auth/directory/holidays/ai plug-ins + contract suites
dev/                 emulators.yml (adapter work only)
deploy/templates/    starter deployment folders: container/, azure/, aws/ (CI + infra examples)
scripts/             seed, export, import, new-deployment
tests/e2e/           Playwright (unit tests live next to the code)
docs/                BUILD_SPEC.md, HOW_TO_BUILD.md, architecture.md, adapters.md,
                     deploying.md, upstream-sync.md
.github/             workflows/ (CI), copilot-instructions.md (rules for Copilot)
CLAUDE.md            rules for Claude Code (points at this spec)
AGENTS.md            link to CLAUDE.md, for agents that read this name
planner.config.example.json   LICENSE   CHANGELOG.md   README.md
```

## Phase 0 — Local environment

1. Verify tools: `node -v` (want 24.x, or 22.22+), `git`, `gh`, a browser for Playwright. Give me exact
   install commands for anything missing.
2. Create the repo locally with `LICENSE` (MIT), `.gitignore` (`node_modules/`, `.env`, `data/`,
   `planner.config.json`), `README.md` stub and `CHANGELOG.md`.
3. Ask me before creating the GitHub repository or pushing anything (public or private is my call).
4. Report back and wait.

## Phase 1 — Skeleton, seams, config, projects list

- Monorepo as above with all tooling from "Stack and tooling" working end to end: `npm run dev`,
  `seed`, `reset`, `build`, `start`, `lint`, `format`, `typecheck`, `test`, `e2e`, Husky hooks, and
  the GitHub Actions workflow. Axios client, TanStack Query provider and key factory, Zustand store,
  router and app shell in place.
- Config loader + Zod validation, `planner.config.example.json`, `GET /config/public`, theming
  from `org.theme`.
- Extension-point registry (resolves built-ins and `plugins` paths by name).
- Storage interface with `fs` and `memory` adapters and the storage contract suite.
- `auth`: `dev-stub`, `oidc` (API side), the browser sign-in flow, `npm run dev:sso` with the
  mock provider, and the auth contract suite.
- JSON schemas (Zod) for project, calendar, people and settings documents.
- Permission checks in one shared module, used by every API route, with tests.
- The Temporal shim, the Zod date and instant schemas, and the injectable API clock (see "Dates and
  time (Temporal)"), with a test that the shim uses the built-in `Temporal` when there is one.
- Lint rules: `temporal-polyfill` is imported only by the shim; no legacy `Date` (see "Dates and
  time"); nothing imports from `deploy/`; no cloud SDK imports outside `packages/adapters/`;
  `apps/web` imports only `packages/scheduler`, `schema` and `permissions` (never adapters or API
  code); components never import Axios directly.
- Project API: `GET/POST /projects`, `GET/PUT/DELETE /projects/:id`, `PUT /projects/:id/sharing`,
  `GET /projects/:id/history`, `POST /admin/reindex`, following "Saving, consistency and
  history". History is recorded from creation onward; only the History tab waits for Phase 7.
- **Projects** page: cards with name, owner and a lock icon if private. Mine / All toggle.
  Forecast, % complete and health arrive in Phase 2; variance against the baseline in Phase 5.
- **New project** form: name, description, start date, private flag, editors, viewers.
- **Sharing** dialog (owner and admins, from the card's menu): private flag, editors, viewers.
  Editors and viewers don't see the Sharing action at all.
- Tests besides the contract suites:
  - two people save different projects at the same moment → both index entries are right;
  - two people save the same project → exactly one gets 409;
  - fault injection after the project write → the save succeeds, and the next read repairs
    History and the index; fault injection before it → nothing changed;
  - the field-level write contract (sharing fields through `PUT /projects/:id` → 403;
    server-owned fields ignored) and 404 for private projects;
  - a viewer or editor calling `PUT /projects/:id/sharing` → 403, and nothing changed;
  - a project is made private while its index entry still says public. Cover three ways that
    happens: the index update is made to fail, an index rebuild runs between the project write
    and the index update, and the index is restored from an older copy. In every case an
    uninvited user's `GET /projects` doesn't return the card;
  - a recalculation (new day, calendar or people change) leaves the project file and its ETag
    unchanged, so an editor who has the project open can still save.
- **Done when** (Playwright): an owner creates a private project and invites a viewer. The viewer
  sees it in the list, with no Sharing action. An uninvited user doesn't see it in the list and
  gets "not found" at its URL.

## Phase 2 — Scheduling engine and forecasts on cards

- Implement `packages/scheduler` exactly as in "The scheduler" above, including the calendar
  module (working-day iteration, working-day difference, configurable work week) and the load
  calculation.
- Thorough Vitest suite, including: half-time owner; PTO in the middle of a task; holiday on the
  start day; non-Mon–Fri work week; chain of predecessors; pinned start before predecessor; pinned
  start on a non-working day; pinned end too tight; pinned end on a non-working day; pinned end
  before start; missing estimate, missing owner and capacity 0 → "No forecast" with the right
  reason; "Earliest possible" propagating through a chain and to milestones and launch; owner with
  no working days in 5 years (the loop ends); in-progress task with an actual start; Done tasks
  with and without an actual finish; cycle detection; over-allocation; milestone forecast; baseline
  variance in working days; blocked-window warning.
- API: the scheduler runs on save and on stale reads, writing `computed/<id>.json`. Actual dates are recorded
  from status changes. `today` is computed in `calendar.timeZone` and served by
  `GET /config/public`, using the injectable clock from Phase 1 so tests can set the date.
- Projects cards gain: health badge with reason, progress bar, "% complete · launch forecast
  <date>", or "Earliest possible <date>" / "No forecast: <reason>".
- A demo fixture with **invented** people and project ("Customer Portal": 4 people, one at 0.5,
  3 workstreams, 2 milestones), used by tests and as seed data.
- **Done when**: after `npm run seed`, the Customer Portal card shows a launch forecast and health.
  In an API test, moving the clock forward a day without any edit makes the next
  `GET /projects` return recomputed forecasts.

## Phase 3 — Team & Calendar

- **People**: name, alias, email; add manually, or search through the `directory` plug-in when one
  is configured.
- **Time off & on-call**: timeline across the team with bars per entry; form for person, type,
  from/to, counts-as-unavailable, note.
- **Holidays**: from the `holidays` plug-in, plus manual additions and removals stored in
  `team/calendar.json`.
- **Blocked windows**: name, from, to, note.
- Who can do what, and who sees notes, as in "Permissions". People add their own time off;
  admins can correct anyone's and manage holidays and blocked windows.
- Changing people or the calendar re-schedules affected projects as in "Saving, consistency and
  history" (best effort right away, with repair on read; fine at team scale, no queue needed).
**Decisions made while building Phase 3:**
- `GET /calendar` returns `{ timeOff[], holidays[], blockedWindows[] }`. For anyone but the person
  and admins, a time-off entry has no `type` and no `note`; `countsAsUnavailable` tells them whether
  the person is unavailable (otherwise on call). The timeline labels such a bar "Unavailable" or "On call".
- `holidays` lists the provider's holidays from last year to two years ahead, each marked `removed`
  (an admin made it a working day) or `added` (an admin's own). The server stores only the admins'
  additions and removals.
- Time off is added for yourself; an admin may name another person, who must be on the People page.
- A person's alias is lowercase letters, numbers, dots, dashes or underscores. Removing a person
  leaves their time off and project memberships alone.
- People and calendar writes are read-modify-write with the ETag and up to 5 retries, so two
  simultaneous edits both land. Each is followed by a best-effort recalculation of the affected
  projects (the person's projects for time off; all projects for holidays, blocked windows and people).
- The Calendar timeline shows six weeks, from the current week, and moves three weeks at a time.
- TanStack Table v8 is used (v9 has a different API).
- **Done when**: a member adds PTO with a note. The seeded project's card forecast moves. A
  teammate sees the PTO dates but not the type or note. An admin sees all of it.

## Phase 4 — Project page: Work Plan and Gantt

- Project header: name, private lock, description; tabs: Summary, Work Plan, Milestones, Resources,
  RAID, Weekly Status, History, Settings.
- **Work Plan grid** columns: ID, Task, Owner, Pri, Status, LOE, Rem, Done %, Start–Finish,
  Predecessors, MS, warning icon. Toolbar: group by Workstream / Owner / Milestone, collapse/expand
  all, filters (owner, status, priority, workstream, warnings), Day/Week/Month, baseline picker
  (from Phase 5), + Task, + Workstream, Compact/Full. (No critical-path toggle in v1.)
- Group header rows show counts and the group's finish, e.g. "2 tasks · 0 done · finish 11/25".
- **Task side panel** (opens on click): all task fields, predecessor search, milestone chips,
  Auto/Pinned start and end, the forecast and the "why this date" explanation, Delete.
- **Gantt** beside the grid: forecast bars, done portion, today line, non-working days, holidays,
  owner-PTO shading, blocked-window shading, baseline ghost bars, milestone diamonds (forecast)
  and target markers, warning styling, dragging a bar pins its start (or end with a modifier).
  Legend below the chart.
- Edits re-run the scheduler in the browser immediately, using the server's `today`; save
  persists.

**Decisions made while building Phase 4:**
- The project page has all eight tabs. Only Work Plan has content; the others say which phase builds
  them. Until Summary exists (Phase 5), project cards open the Work Plan, and an unknown tab goes there.
- `GET /config/public` now includes `workWeek`, so the browser can run the same scheduler as the server.
  It takes holidays, time off and blocked windows from `GET /calendar` (which is why a person who only
  sees "Unavailable" is enough).
- `applyActuals` (actual dates from status changes) moved into `packages/scheduler` so the browser applies
  the same rule as the server.
- Edits go into a draft held in the browser (Zustand), on top of the saved plan. The draft remembers the
  ETag it started from; a refetch never changes it. Autosave sends the draft 0.8 s after the last edit,
  one save at a time. A 409 opens a dialog whose only action is Reload, which discards the draft.
  After a failed autosave the header shows a Save button.
- Task panel: every valid change applies at once; a half-filled value (a pinned date with no date)
  waits until it is valid. It is a drawer over the right edge so the chart keeps its width. Viewers see
  the panel read-only.
- The predecessor search leaves out tasks that wait on this one, so a loop can't be made from the UI. The
  server still rejects loops.
- Choosing an owner who isn't on the project adds them as a member at full capacity. Capacity is managed
  on the Resources tab (Phase 6).
- Task codes use the next free number in the workstream. Moving a task to another workstream keeps its code.
- Dragging a bar moves it in whole days and pins its start; holding Shift pins its end. Without a pointer, use
  the Start/End date fields in the panel.
- Grouping by milestone lists a task under each milestone it is linked to. The baseline picker arrives with
  baselines in Phase 5; an active baseline already draws ghost bars.
- An error boundary wraps every page (message and Reload button; details go to the console only).
- **Done when**: an editor adds three tasks with dependencies and estimates and sees dates appear
  in the grid and Gantt. Removing one estimate turns the dependents into "Earliest possible" or
  "No forecast" with reasons. A viewer can't edit anything.

## Phase 5 — Milestones, Baselines, Summary, Settings

- **Milestones** tab: + Milestone; code, name, acceptance criteria, notes, owner, target, baseline,
  forecast, variance, confidence (High/Medium/Low).
- **Baselines** (in Settings): "Set baseline" with a label (e.g. "Plan approved"); list with set by,
  date, launch date, Active marker, Delete; pick which one is active.
- **Summary** tab: health badge with reason, launch forecast vs target vs baseline, % complete,
  milestone table, top risks, tasks with warnings, slips since the last baseline.
- **Settings** tab: name, description, ID prefix, start date, launch milestone, target launch,
  members (person, capacity, tasks owned, Remove; "Add member" picker; link to Team & Calendar
  for people not listed), sharing, baselines, danger zone.
- Projects cards gain "±N wd vs baseline".
- **Done when**: set a baseline, then lengthen a task. Variance shows on the card, Summary and
  Milestones tab, and the Gantt shows baseline ghost bars.

**Decisions made while building Phase 5:**
- Baselines have their own routes (`POST /projects/:id/baselines`, `POST .../baselines/:bid/activate`,
  `DELETE .../baselines/:bid`), all needing plan-edit rights and `If-Match`. A normal plan save still
  can't change baselines. The server copies the items from a fresh scheduler run and sets `setBy` and
  `setAt` itself.
- A new baseline becomes the active one. Set baseline, Make active, Delete and Change sharing are disabled
  until the draft has saved, because each one is checked against the saved ETag.
- Project details, milestone edits and capacity apply as you type and autosave like the Work Plan. The
  "+ Milestone" dialog creates the milestone when you press Save, not when it opens.
- Capacity is entered as a percent and stored as a fraction.
- A member who owns tasks can't be removed (the button is disabled); reassign the tasks first.
- Danger zone (delete project) is for the owner and admins only. It asks first, then returns to Projects.
- Slips on the Summary compare each task's forecast finish with the active baseline and list the biggest
  first. Variance reads "+3 wd", "−2 wd", "On baseline", or "≥ +N wd" when only an earliest-possible date
  exists.

## Phase 6 — Resources and RAID

- **Resources** tab: window from today to the launch forecast; per person: capacity on this project,
  available days, remaining effort, allocation %, missing estimates, and a weekly load heatmap
  (% of capacity per "Load" in "The scheduler", this project only; over 100% highlighted).
  Clicking a person opens Work Plan filtered to them.
- **RAID** tab with sub-tabs: Risks & Issues, Decisions & Assumptions, External Dependencies.
  Risks/issues: code, type, description, probability, impact, computed severity, mitigation, owner,
  trigger, due date, status, escalated flag, related tasks. Filters by type and open/closed;
  sorted by severity.
- **Done when**: giving one person two overlapping full-capacity tasks shows over 100% in that
  week's heatmap cell and an over-allocation warning. A High-severity open issue turns health Red.

**Decisions made while building Phase 6** (where the rules above left room):
- Resources window: today to the launch forecast date (just today if the forecast is already past). With no
  launch forecast there is no window, so available days and allocation show "—", and the heatmap is empty.
- Per person: *available days* = capacity × their working days in the window (their time off counts);
  *remaining effort* = remaining (else estimate) summed over their tasks that aren't Done; *allocation* =
  remaining ÷ available; *missing estimates* = their open tasks with neither. Heatmap cells follow "Load"
  (effort that week ÷ available that week): over 100% is red, 80–100% amber. Clicking a name opens the Work Plan
  filtered to that person.
- RAID codes are per category: `R-1` (risks and issues), `D-1` (decisions and assumptions), `X-1`
  (external dependencies); the next number is one more than the highest used, so deleted numbers aren't reused.
- Types: Risk or Issue; Decision or Assumption; Dependency. Statuses: Open, Mitigating, Resolved, Closed (risks);
  Open, Decided, Validated, Invalid, Closed (decisions); Open, At risk, Delivered, Cancelled (dependencies).
  Closed, Resolved, Done and Cancelled count as closed. Status stays a plain string in the file.
- Probability, mitigation, trigger and Escalated are for risks and issues only; an Issue has no probability
  (its severity is its impact). Items sort by severity, then code; closed items are hidden until "Show closed".
- Deleting a task removes it from every item's related tasks.

## Phase 7 — Weekly Status, History, Admin, export/import

- **Weekly Status**: one entry per week. "Draft this week" pre-fills from data: health and its
  reason, milestone forecasts and variance, tasks finished and started, slips, new and escalated
  RAID items. Editable text sections (Highlights, Lowlights, Asks); Publish freezes a snapshot.
  Copy-as-markdown and copy-as-email-HTML buttons (paste-friendly for email and chat tools).
- **History** tab: filterable audit log of every field change since the project was created (who,
  when, via, old → new). Capture has been running since Phase 1.
- **Admin**: planner admins, health-rule thresholds, trash with restore, Rebuild index.
- Full backup, restore and shareable export as described in "Data portability", with tests: a
  shareable export contains no emails, time-off notes or History; a restore that fails validation
  writes nothing; an interrupted restore leaves the in-progress marker, and the API returns 503
  and doesn't rebuild the index; re-running with `--force` gives a complete store and clears the
  marker; a save that started before the marker appeared doesn't commit during the restore;
  `--force` over a store with extra projects leaves exactly the archive's projects, with the extras
  in `pre-restore/`.
- **Done when**: the v1 end-to-end smoke test in "Quality bar" passes, including restoring a full
  backup into an empty store.
- Tag **v1.0.0** in the core once this phase passes.

**Decisions made while building Phase 7** (where the rules above left room):
- *Weekly Status.* A week runs Monday to Sunday and is keyed by its Monday (`weekOf`). "Draft this week" and
  "Draft last week" create the entry and pre-fill the three text sections from the facts (tasks finished and
  started that week, slips against the baseline, new and escalated RAID items, and a line when the launch is
  later than its target). The facts block above the text is live while the entry is a draft. New and escalated
  RAID items come from History, by the UTC date of the change, because RAID items don't record when they were
  added.
- *Publish* is `POST /projects/:id/weekly-status/:weekOf/publish` (owner, editors, admins, `If-Match`). The server
  calculates the facts afresh and stores `snapshot = { facts, sections, publishedBy, publishedAt }`. A published
  week is frozen: a `PUT` that publishes, changes or drops one gets 403 naming "weeklyStatus (published
  snapshot)". There is no unpublish; a correction goes in a later week. Only drafts can be deleted. The Publish
  button waits until edits have saved, like the baseline buttons.
- *Copy*: "Copy as markdown" writes plain markdown. "Copy for email" writes HTML plus a plain-text version to the
  clipboard, so it pastes cleanly into mail and chat tools.
- *History tab.* One row per field change, newest first, with who, when, how (`ui`, `mcp`, `chatbot`, `import`),
  what, was and now. Task, milestone and RAID ids show their current code; one that has since been deleted shows
  a short id. Filters: who, how, what (the part of the plan) and free text.
- *Admin* (`/admin`, admins only, in the top bar only for admins). Planner admins are the config's aliases and
  group **plus** the extra aliases stored in `admin/settings.json`; config admins can't be removed here. The
  health threshold (Red after N working days, 0 to 60) is saved with the settings, which re-schedules every
  project. Settings saves use the file's ETag. Restoring from the trash moves the file back under the same id,
  raises the revision, and records "deleted → restored" in History.
- *Archives* are plain zip files (written with Node's zlib, no extra dependency). A full backup is
  `planner-backup.json` (a manifest) plus one file per document, named by its storage key. It covers `projects/`
  (including the index), `trash/`, `history/`, `team/` and `admin/`, and nothing else.
- *Restore validation* checks the manifest, every document against its schema, that nothing in the archive was
  written by a newer version, that each History line belongs to its project, that every History file's project
  exists, and that every project owner and every time-off person is in the people list. It lists all the problems
  at once and writes nothing if there is one. Document versions: only `schemaVersion` 1 exists, so there are no
  migrations to run yet.
- *Restore steps* follow the spec. What isn't in the archive moves to `pre-restore/<timestamp>/` **including
  `computed/` and `previews/`**, so nothing is lost; `computed/` and the index are then rebuilt. `--drain-seconds`
  overrides `restore.drainSeconds`. `--config <file>` points either command at another deployment's config.
- *Shareable export* is `planner-share.json`, `people.json` (alias and name), `time-off.json` (alias, dates and
  "counts as unavailable" only) and `projects/<id>.json` with editors and viewers emptied. Importing needs
  `--as <alias>`: each project gets a new id, revision 1, that person as owner, `via: import` in History, and its
  own `isPrivate` setting. People the plan needs who aren't on the team are added with no email, and their time off
  as type "Other" with no note. Nothing is overwritten; importing twice adds two copies.
- v1.0.0 is tagged by the person who owns the repository, after merging this phase.

## Phase 8 — Deployment kit (generic, in the core)

Make deploying to any organization a repeatable, documented process. Nothing here names a real
company.

1. `scripts/new-deployment.ts <company>` creates `deploy/<company>/` from a template:
   `planner.config.json`, `README.md` (that company's decisions), `ci/`, `infra/`, `plugins/`.
2. `docs/deploying.md` containing:
   - a **platform discovery checklist** to take to a company's IT/platform team, with why each
     question matters: where internal web tools are hosted; approved storage (blob/object store,
     SharePoint library, a managed database or data platform); identity provider and how app
     registration/consent works; secret store; who may access the tool (everyone or a group);
     deploy pipeline (GitHub Actions or other); data classification; approved AI providers;
   - a **fill-in-the-blanks note to IT** describing the app, the minimum sign-in permissions, how
     small the data is (a few JSON documents per project), and that data stays on their
     infrastructure;
   - a decision table mapping common answers to adapters and templates.
3. Finish the example adapters to contract-test quality: `container` host (Dockerfile, health
   check, runs as non-root), `azure-functions` and `aws-lambda` hosts, `azure-blob`, `s3`,
   `sharepoint` (driveItem `eTag` with `If-Match`; least-privilege site-scoped permission),
   `oidc` auth, `microsoft-graph` directory.
   Document in `docs/adapters.md` how to write a new one (e.g. for a company's own file store such
   as Artifactory: files, not a database, with conditional writes).
4. Deploy templates with CI examples: lint → typecheck → test → deploy to test → manual
   approval → deploy to production; plus a scheduled backup using `npm run export`.
5. `docs/upstream-sync.md`:
   ```
   git clone <core> planner && cd planner
   git remote rename origin upstream
   git remote add origin <company repo>
   npx tsx scripts/new-deployment.ts <company>
   # later, to upgrade:
   git fetch upstream --tags && git merge vX.Y.Z
   ```
   plus the one-way rule from "Two-repo model".
6. STOP. Deploying into an actual company happens in that company's copy, following
   `docs/deploying.md`, not in the core.

**Decisions made while building Phase 8** (agreed during the build):
- *Not in this phase:* `npm run deploy` / `deploy:preview` and the Vercel demo target from "Deploying from your
  laptop" (they are not in the task list above). They can be added later.
- *Cloud SDKs* (`@azure/storage-blob`, `@azure/identity`, `@aws-sdk/client-s3`) are optional peer
  dependencies of `packages/adapters`, imported on first use and kept out of the API bundle. A deployment
  installs only the ones its config names (the Dockerfile takes `PLANNER_SDKS`). SharePoint and the Graph
  directory use plain `fetch` against Microsoft Graph, with no SDK.
- *Proof.* Every storage adapter passes the storage contract against an in-process fake of its service on every
  `npm test`, and against a real emulator (`dev/emulators.yml`: Azurite, MinIO) when its variables are
  set; those emulator suites are skipped otherwise and **have not been run**. The fakes copy each service's
  conditional-write rules but cannot prove the service behaves that way.
- *No database.* A `postgres` storage adapter was built in Phase 8 and later removed: data is always kept as
  files in a file or object store (`fs`, `s3`, `azure-blob`, `sharepoint`, `artifactory`, or a company plug-in), never in a database. The
  `container` template uses `s3`.
- *Artifactory.* It has no conditional writes, so the `artifactory` adapter checks the etag (the file's SHA-1) and
  writes while holding a per-file lock inside the server. That is safe only while one server writes to the folder
  (one container; not Lambda or Functions). It passes the storage contract against an in-process fake with no
  conditional writes of its own; a suite against a real instance runs when `PLANNER_TEST_ARTIFACTORY_*` are set
  and **has not been run**.
- *Blob stores* (`azure-blob`, `s3`, `sharepoint`) share `BlobStorage`: a put is a conditional write, an append
  reads and writes back with `ifMatch` (retrying), and a move is write then delete. `sharepoint` reads the
  driveItem eTag before the content, so a write in between can only cause a conflict, never a lost update, and
  refuses documents over 4 MB.
- *Config.* `directory` now takes `options` like the other kinds (`{ "adapter": "manual" }` still works).
- *Hosts.* `local` and `container` are the same server (`container` listens on all interfaces and stops cleanly on
  SIGTERM); both answer `GET /healthz`. `aws-lambda` and `azure-functions` are entered through `dist/lambda.js`
  and `dist/azure.js`, and `npm start` explains that if config names them. All four share `runApi`, and one host
  contract suite. The `header` sign-in adapter is still not built.
- *Templates.* `npm run new-deployment -- <company> [--template container|azure|aws]` (default `container`) fills
  in `deploy/templates/<template>/`. The infrastructure files and CI pipelines are examples that have not been
  deployed from the core. Backups go to the company's own storage, never to a CI artifact.
- *Lint.* Code under `deploy/` may import cloud SDKs (it is the company's own code); the core still may not.

## Phase 9 — MCP server

So people can read and update plans from any MCP client instead of the UI.
- A remote MCP server (Streamable HTTP) in `apps/mcp/`, enabled by `features.mcp`, deployed with the
  same host adapter and **calling the same API core and permission checks** — never writing to
  storage directly.
- Auth through the configured `oidc` provider; every tool call runs as the signed-in user with
  that user's permissions.
- Tools (each validates input with the same Zod schemas):
  - Read: `list_projects`, `get_project_summary`, `get_work_plan` (filters), `get_task`,
    `get_milestones`, `get_resources`, `get_raid`, `get_weekly_status`, `whats_changed(since)`.
  - Write: `update_task` (status, remaining days, owner, notes), `add_task`, `add_dependency`,
    `add_raid_item`, `update_raid_item`, `add_time_off`, `set_baseline`, `draft_weekly_status`.
  - Propose: `propose_change(mutation)`. It takes the same mutation any write tool takes, plus its
    target (a project, or the team calendar for time off). It calls `POST /previews` and returns
    the preview id, the changes and any dates that would move. **It never writes.** Applying a
    preview is done only by `POST /previews/:id/apply` (see Phase 10).
  - Every write returns what changed, including any dates that moved and why.
  - Write tools and `propose_change` share one mutation format (Zod, in `packages/schema`), so a
    preview and a direct write mean the same thing.
- Destructive or broad tools (`delete_task`, `set_baseline`, bulk updates) require a `confirm`
  argument and say what will happen first.
- All writes go to History tagged `via: mcp`.

- **Done when** (Phase 9): a person with edit rights can, from an MCP client, change a task's status and be told
  which dates moved and why, and History records the change as `via: mcp`. A viewer's write is refused, a private
  project they aren't on is a 404, and a request with no valid token gets a 401 that points at the identity
  provider. `propose_change` returns the changes and moved dates, stores `previews/<id>.json`, and leaves the plan
  and History untouched; the write made afterwards reports the same moved dates. The suite runs the official MCP
  client against the local server.

### Decisions made while building Phase 9

- *Where it runs.* `apps/mcp` is a library, not a second process. `createApi` mounts it when `features.mcp` is on,
  and every host (local, container, Lambda, Azure Functions) serves `POST /mcp` and
  `GET /.well-known/oauth-protected-resource` through the same `runApi` path. It is stateless: one MCP server and
  transport per request, JSON replies, no sessions and no server push (`GET /mcp` answers 405).
- *The tools call the core, not storage.* Each tool is an in-process call to an API route as the signed-in user
  (`GET /projects/:id`, `POST /mutations`, `POST /previews`...). `apps/mcp` imports nothing from `apps/api`; it
  takes a small `{ handle, authenticate }` interface the core satisfies.
- *Sign-in.* Clients send a bearer token from the configured provider; the same adapter that signs people into the
  web app checks it. The 401 carries a `WWW-Authenticate` header pointing at the protected-resource metadata, which
  names the OIDC issuer. Nothing was run against a real identity provider; whether a client can sign in by itself
  depends on the provider (many need a pre-registered public client). With the local `dev-stub`, send
  `Authorization: Bearer dev:<alias>`.
- *`POST /mutations`.* The spec listed no route for the write tools, so this one is new: it takes
  `{ mutation }` and returns `{ outcome }` (a summary, the field changes, the dates that moved with the
  scheduler's reason, and warnings). It is an ordinary save, so permissions, `If-Match` checking inside the
  server, revisions and History all apply. `POST /previews` takes the same body.
- *`via`.* `ApiRequest.via` is set only by code inside the server; the hosts never pass it on, so a browser request
  is always `ui` however its body is worded.
- *Previews* are stored as specified (the mutation, the target's version, the scheduling inputs, the user, the
  outcome, a 15-minute expiry). Expired ones are deleted the next time a preview is made. **Applying is Phase 10**:
  until then a preview is only a description.
- *Mutation format.* Zod schemas in `packages/schema/src/mutation.ts`; a task or RAID item is named by id or code.
  Applying a mutation to a plan lives in `apps/api/src/core/mutationApply.ts` (it needs the scheduler's actual-dates
  rule, which `packages/schema` cannot import).
- *Confirm.* Only `set_baseline` needs `confirm: true`; without it the tool says what would happen and writes
  nothing. `delete_task` is named in the confirm rule but not in the write-tool list, so it is **not built**.
- *Read tools* return summaries built from `GET /projects/:id`. `get_weekly_status` returns the stored entries
  (drafts have no live facts); `get_resources` is per-person open work and warnings, not the weekly heat map.

## Phase 10 — Chatbot

A chat panel in the app, enabled by `features.chatbot`, for people who'd rather ask than click
("what's slipping on Customer Portal?", "mark CP-1.01 done", "Dana is out 12/22–1/2").
- The model reaches the provider through the `ai` extension point. Each company picks its approved
  provider **and the model** in config.
- **Adapters to build**, in this order: Claude (Anthropic), then OpenAI (including the Azure-hosted
  version), then GitHub Copilot (through the Copilot SDK). The Copilot one needs a helper process
  running beside Planner, so it will not suit every host; check the SDK's current documentation
  before building it. Microsoft 365 Copilot is not planned: we found no way for an app to choose
  its model.
- **Tools**: the chatbot is given only the Phase 9 **read** tools and `propose_change`. It never
  gets the write tools.
- **How it's wired**:
  - The chat panel sends each message to `POST /chat`, and replies stream back.
  - The chat loop runs on the server, so the provider's key stays on the host and the browser
    never talks to the provider.
  - Tools are called in-process, through the same functions the MCP server uses, not over HTTP.
  - Every tool call runs as the signed-in user, with that user's permissions.
  - Conversations are kept only in the browser session; the server keeps nothing between
    messages.
  - One message can trigger at most `ai.maxToolCalls` tool calls (default 10).
- Read questions answer directly. Any write is shown as a proposed change ("CP-1.01 → Done; moves
  CP-2.01 start from 11/9 to 11/7") with Apply / Cancel — nothing changes until the user clicks
  Apply.
- **Approval is bound to the exact change shown.** The chatbot never writes.
  - **Preview**: the model calls `propose_change`, which calls `POST /previews`. The server checks
    the user's permissions, applies the mutation to a copy, and runs the scheduler. It stores
    `previews/<id>.json` with:
    - the mutation and its target;
    - the target's version (project `revision`, or calendar ETag);
    - the scheduling inputs it used: `today`, the calendar ETag and the people ETag, plus the
      `revision` of every project whose dates it shows (a time-off change can move dates in
      several projects);
    - the user;
    - the resulting changes and moved dates;
    - an expiry 15 minutes later.

    The chat panel shows exactly those stored changes.
  - **Apply** is a button in the app that calls `POST /previews/:id/apply`. The model has no
    apply tool. The server checks that the caller is the preview's user, that the preview hasn't
    expired, and that the user still has permission. It also checks that the target is still at
    the preview's version.
    - If all the scheduling inputs (`today`, calendar, people, the revisions of the projects
      shown) also still match, it applies the **stored** mutation, not new input from the client,
      as a normal save tagged `via: chatbot`.
    - If any of them changed (a PTO edit, a new day, an edit to one of the affected projects), it
      re-runs the stored mutation against the current state. If the changes and dates the user
      can see are exactly the ones shown, it applies them. Otherwise it treats the preview as
      stale (next point).
    - A preview can be applied only once.
  - If the target changed, the resulting dates differ from the preview, the preview expired, or
    permissions changed, nothing is applied. The server returns a fresh preview of the same
    mutation against the current state (or the reason it can't make one), and the user has to
    approve again.
- **Done when**: a preview applied after someone else edits the plan changes nothing and shows a
  new preview for approval. The same happens after a PTO change that moves the previewed dates.
  A PTO change that doesn't move them lets Apply go through. For a time-off preview, an edit
  to one of the affected projects that moves the previewed dates also forces a fresh preview. A unit test confirms the chatbot's tool list contains no write tools.
- Phase 10 decisions:
  - Built so far: the chatbot with the **Claude** and **OpenAI** adapters (OpenAI covers Azure through
    `options.azure`; key-only sign-in) and **GitHub Copilot** (experimental).
  - An adapter normally implements `chat()` (one model turn; the API runs the loop). Copilot's SDK runs
    its own loop, so its adapter implements `run()` instead: the API hands it a tool runner that applies
    the same limit and checks. It starts the SDK in `empty` mode with only Planner's tools, refuses every
    other permission request, and uses a new session per message.
  - `ai.options.model` picks the model (default `claude-opus-5-5`); the key comes from the
    environment variable named by `ai.options.apiKeyEnv` (default `ANTHROPIC_API_KEY`).
  - `/chat` answers with one JSON event per line. The `local` and `container` hosts send them as
    they happen; `azure-functions` and `aws-lambda` send the whole reply at the end.
  - Expired previews are kept for a day, so a late Apply can still return a fresh one.
  - `POST /previews/:id/apply` accepts only HTTP requests, never an in-process tool call.

## Quality bar

- The scheduler and calendar modules have the most tests; aim for full branch coverage there.
- Every extension-point implementation passes its contract suite.
- Every phase has a **Done when** check that passes using only what has been built so far; it
  becomes a Playwright or API test and stays in the suite.
- v1 end-to-end smoke test (from Phase 7): create project → add members → add tasks with
  dependencies → add PTO for one member → confirm dates moved → set baseline → confirm variance →
  full backup → restore into an empty store → same results, History included.
- Every API route checks permissions; tests cover private projects (404), viewer read-only, the
  field-level write contract, and time-off note visibility.
- Consistency tests from Phase 1 (concurrent saves, interrupted saves) stay in the suite and run
  against every storage adapter through the contract suite.
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run e2e` all pass before each STOP.
- A local pre-commit hook (`scripts/check-generic.ts`, run by Husky) blocks a commit if any staged file contains
  a string from `.genericity-denylist` — a git-ignored list I keep on my machine of company names,
  internal domains and tenant IDs — so company specifics can't slip into the core.
- Accessibility: keyboard navigation in the grid and side panel; colour is never the only signal
  for health or warnings.
- README: what it is, a screenshot, quick start (see "Local development"),
  configuration, extension points, links to `docs/`.
