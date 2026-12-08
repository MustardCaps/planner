# {{Company}} deployment (container)

This folder holds everything specific to {{Company}}. The rest of the repo is the core, unchanged,
and upgrades by merging a tagged release (`docs/upstream-sync.md`).

Runs the planner as one container (API plus the web app) on any container platform.

## Decisions (fill in from the discovery checklist in `docs/deploying.md`)

| Question | Answer |
|---|---|
| Where the container runs | |
| Storage adapter and where it lives | `postgres` (change to `s3`, `azure-blob`, `sharepoint` or a plug-in) |
| Identity provider, issuer, client ID, audience | |
| Redirect URL approved by IT | |
| Where secrets are kept | |
| Who may sign in (`access`) | |
| Planner admins (`admins`) | |
| Data classification and backup location | |
| Approved AI provider (Phase 10), if any | none |

## Build and run

```bash
docker build -t planner \
  --build-arg PLANNER_CONFIG_FILE=deploy/{{company}}/planner.config.json \
  --build-arg PLANNER_SDKS="pg" .
```

The image reads secrets from environment variables named in `planner.config.json`
(`PLANNER_PG_URL`, the Postgres connection string). Set them on the platform, never in
this repo. `infra/compose.yml` is a runnable example. `ci/` holds the pipeline and the nightly backup.
