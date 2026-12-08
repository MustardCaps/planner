# {{Company}} deployment (Azure)

This folder holds everything specific to {{Company}}. The rest of the repo is the core, unchanged,
and upgrades by merging a tagged release (`docs/upstream-sync.md`).

Azure Static Web Apps (or any static host) serves the web app; an Azure Functions app (`api/`)
runs the API; documents live in a Blob container. The function app reaches Blob storage with its
managed identity, so there is no storage key to keep. The GUIDs in `planner.config.json` are
placeholders (all zeros): replace them with {{Company}}'s Entra tenant and app registration.

## Decisions (fill in from the discovery checklist in `docs/deploying.md`)

| Question | Answer |
|---|---|
| Subscription, resource group, region | |
| Storage account name (lower-case letters and digits) | |
| Entra tenant, app registration (client ID, audience), redirect URL approved by IT | |
| Directory lookup (`microsoft-graph` needs the `User.ReadBasic.All` application permission) | |
| Where the Graph client secret is kept (Key Vault reference on the function app) | |
| Who may sign in (`access`) and who administers the planner (`admins`) | |
| Data classification and backup location | |

## Layout

- `infra/main.bicep` is an example of the resources (storage, function app, role assignment).
  It has not been deployed from the core. Review it against {{Company}}'s policies before use.
- `api/` is the function app wrapper. `ci/deploy.yml` copies the built API into it.
- `ci/backup.yml` is the nightly backup to a second container.
