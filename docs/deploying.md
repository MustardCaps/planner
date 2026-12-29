# Deploying Planner

Deploying into an organization happens in **that organization's copy of the repo**, not in the
core. The core ships the tools: adapters for the common platforms, starter deployment folders,
and this guide. Nothing here names a real company.

```
npm run new-deployment -- <company> --template container|azure|aws
```

creates `deploy/<company>/` with a `planner.config.json`, a `README.md` for that company's
decisions, `ci/` (pipeline and nightly backup), `infra/` (example infrastructure) and `plugins/`.

## How it fits together

- **Web app**: static files (`apps/web/dist`). Any static host works.
- **API**: one Node program that answers `/api/*`. A *host* adapter runs it: `container` (a plain
  server, with `/healthz`), `aws-lambda` or `azure-functions`. The browser calls `/api` on its own
  origin, so put the web app and `/api` behind the same address (a CDN or gateway routing rule).
- **Storage**: one adapter holds a few small JSON documents per project (`fs`, `azure-blob`, `s3`,
  `sharepoint`, `artifactory`, or a company plug-in). Data is kept as files, never in a database.
- **Sign-in**: the `oidc` adapter validates tokens from any OIDC identity provider.
- **Data stays on your infrastructure.** Planner makes no calls to anything you did not configure,
  and has no telemetry.

## 1. Platform discovery checklist

Take this to the company's IT or platform team. Record each answer in `deploy/<company>/README.md`.

| # | Question | Why it matters |
|---|---|---|
| 1 | Where are internal web tools hosted today (containers, serverless, VMs, a static host)? | Picks the **host** adapter and template. Following the existing pattern is the easiest approval. |
| 2 | What storage is approved for internal data (object/blob store, a SharePoint library, a managed database or data platform)? | Picks the **storage** adapter. Planner needs only get/put/list on small documents, with a conditional write (see `docs/adapters.md`). |
| 3 | Which identity provider signs people in, and how are apps registered and consented (who approves, how long it takes)? | The `oidc` adapter needs an issuer URL, an API audience and a browser client ID. Registration is often the slowest step: ask early. |
| 4 | What is the approved redirect URL for the web app (including any test environment)? | The browser sign-in returns to `/auth/callback` on that address. It must be registered exactly. |
| 5 | Where do secrets live (a vault, the platform's secret settings), and how does the app read them? | Planner never stores secrets in files: config names *environment variables*. IT decides how those get filled. |
| 6 | Who may use the tool: everyone, or members of a group? Who should administer it? | `access.allowedGroups` / `allowedEmails` and `admins`. Groups need the identity provider to put a groups claim in the token. |
| 7 | What is the deploy pipeline (GitHub Actions, another CI)? Is there a manual-approval step for production? | The templates in `ci/` assume lint, typecheck, test, deploy to test, approval, deploy to production. |
| 8 | How is the data classified, and where do backups have to go? | Backups (`npm run export`) hold emails and notes. They must land in approved storage, never in a CI artifact on a third party. |
| 9 | Which AI providers (if any) are approved? Can prompts and plan data be sent to them? | Only matters for the chatbot (Phase 10). `ai.adapter` stays `null` until the answer is yes. |
| 10 | Is there an approved company directory API (for finding people by name)? | Optional. `microsoft-graph` enables name search; otherwise people are added by hand. |
| 11 | What time zone defines "today" for scheduling, and which holiday list applies? | `calendar.timeZone` and `holidays.adapter`. |

## 2. A note to IT (fill in the blanks)

> Subject: Request to host a small internal web tool, "Planner"
>
> Hi [NAME],
>
> We would like to run **Planner**, a small team project-planning tool, for [TEAM / ORGANIZATION].
> It is open source (MIT) and we would host it ourselves, on [PLATFORM].
>
> **What it is.** A web app and one small API. People enter tasks, effort and time off; it works out
> dates. It has no database server: each project is one small JSON document (a few KB to a few
> hundred KB), plus a small monthly change log.
>
> **What we need from you.**
> - Hosting: [CONTAINER SERVICE / FUNCTION APP / STATIC SITE] in [REGION].
> - Storage: one [BLOB CONTAINER / S3 BUCKET / SHAREPOINT LIBRARY / ARTIFACTORY GENERIC REPOSITORY], reachable
>   only by the app's identity. Expected size: under [100] MB.
> - Sign-in: an app registration in [IDENTITY PROVIDER] for a single-page app (authorization code
>   with PKCE, no client secret) and an API audience. Scopes: `openid profile email`. We read the
>   user's name, email, sign-in name and, optionally, group membership. Redirect URL:
>   `https://[HOSTNAME]/auth/callback`.
> - [OPTIONAL] Directory lookup: the application permission `User.ReadBasic.All` (names and email
>   addresses only) so people can be found by name.
> - [OPTIONAL] A secret store entry for [SECRET NAME].
>
> **Data and privacy.** All data stays in the storage above. The app sends nothing to any other
> service, has no analytics or telemetry, and reads secrets only from environment variables.
> Backups are zip files written to [BACKUP LOCATION].
>
> **Who can use it.** [EVERYONE / MEMBERS OF GROUP]. Administered by [NAMES].
>
> Thanks,
> [YOUR NAME]

## 3. Which adapters and template?

| If the answer is... | Use | Notes |
|---|---|---|
| Containers (any platform) | host `container`, template `container` | `Dockerfile` in the repo root; non-root; `GET /healthz`. |
| Azure Functions / Static Web Apps | host `azure-functions`, template `azure` | The function app wraps `dist/azure.js`. |
| AWS Lambda | host `aws-lambda`, template `aws` | `dist/lambda.js`, handler `lambda.handler`, API Gateway HTTP API (payload v2) or a function URL. |
| Azure Blob Storage | storage `azure-blob` | Managed identity with `accountUrl`, or a connection string held in an env var. |
| S3 or an S3-compatible store | storage `s3` | Needs conditional writes (S3, MinIO and recent compatible stores have them). |
| SharePoint / OneDrive library only | storage `sharepoint` | App-only access limited to one site (`Sites.Selected`). Documents over 4 MB are refused. |
| Artifactory | storage `artifactory` | A generic repository and a token that can read, deploy and delete there. **Run one server only** (one container, not several, and not Lambda/Functions): Artifactory can't refuse a stale save, so the server makes saves wait in line, which only works within one server. Prove it on your instance first: see below. |
| Another in-house file store | a plug-in under `deploy/<company>/plugins/` | Must store files, not database rows; see `docs/adapters.md`. |
| Entra ID / Okta / Google / Auth0 | auth `oidc` | Set issuer, audience, client ID; map claims if the provider names them differently. |
| The platform signs people in itself | auth `header` | Not built yet; ask. |
| Entra ID people lookup | directory `microsoft-graph` | `User.ReadBasic.All`, secret from an env var. |
| No directory API | directory `manual` | People are added by hand. |

## 4. Setting up a company

1. In the company's copy of the repo (see `docs/upstream-sync.md`), run
   `npm run new-deployment -- <company> --template <container|azure|aws>`.
2. Edit `deploy/<company>/planner.config.json`. The placeholders (`example.test`, all-zero IDs, bucket
   names) must be replaced. The app refuses to start on an invalid config and says what is wrong.
   Config holds **names of environment variables**, never secrets.
3. Fill in `deploy/<company>/README.md` from the checklist answers.
4. Set the secrets in the company's secret store / platform settings (the variables named in config).
5. Copy `ci/deploy.yml` and `ci/backup.yml` to `.github/workflows/`, create the `test` and
   `production` environments (production with required reviewers), and fill the placeholder steps.
6. Deploy to test first. Sign in, create a project, and check that `GET /healthz` (container host)
   and the plan save work. Set `admins.aliases` so someone can open the Admin page.
7. To start with data from a laptop: `npm run export`, then
   `npm run import -- --config deploy/<company>/planner.config.json <file>`.
8. Confirm a backup works by running `ci/backup.yml` once and restoring it into the test environment.

## Entry points per host

| Host | Entry | Registered by |
|---|---|---|
| `local`, `container` | `node apps/api/dist/main.js` (`npm start`) | the container's command |
| `aws-lambda` | `dist/lambda.js`, export `handler` | the SAM template |
| `azure-functions` | `dist/azure.js`, export `createHandler()` | `api/src/index.mjs` in the template |

`PLANNER_CONFIG` names the config file. Cloud SDKs are not bundled: install the ones the config
uses (`@azure/storage-blob`, `@azure/identity`, `@aws-sdk/client-s3`, `@anthropic-ai/sdk`, `openai` or `@microsoft/copilot-sdk` for
the chatbot). The Dockerfile takes
them as `--build-arg PLANNER_SDKS="..."`; the AWS Lambda runtime already includes the AWS SDK.

## Checking Artifactory before you use it

Run the storage test suite against your real Artifactory (it writes to a new `planner-test-...`
folder; delete that folder afterwards):

```bash
PLANNER_TEST_ARTIFACTORY_URL=https://<your-host>/artifactory \
PLANNER_TEST_ARTIFACTORY_REPO=<generic-repo> \
PLANNER_TEST_ARTIFACTORY_TOKEN=<access token> \
npx vitest run packages/adapters/src/storage/emulators.test.ts
```

Every test should pass. A failure on permissions means the token needs deploy and delete rights on
that repository.

## Safety notes

- The `dev-stub` sign-in refuses to start when `NODE_ENV=production`. The Dockerfile sets it.
- Without `access.allowedGroups` / `allowedEmails`, anyone who can sign in with your identity
  provider can use the app. Set them unless that is what you want.
- The Azure function is registered with anonymous access because the planner checks the token
  itself. Keep it behind the same address as the web app.
- The infrastructure examples (`infra/`) and pipelines have not been deployed from the core: they
  are starting points to review against the company's own policies.

## Verifying a change to an adapter

The in-process fakes run with `npm test`. For the real services, start the emulators in
`dev/emulators.yml` and run `npx vitest run packages/adapters/src/storage/emulators.test.ts` with the
variables listed at the top of that file.
