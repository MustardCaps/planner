# Adapters and plug-ins

Planner has a few named extension points. Each is an interface in the core, chosen by name in
`planner.config.json`. A company that needs something the built-in adapters cannot do writes a
**plug-in** under `deploy/<company>/plugins/` instead of editing core files, and every adapter (built
in or plug-in) must pass that kind's **contract suite**.

| Kind | Interface (in `packages/adapters/src/<kind>/types.ts`) | Built in | Contract suite |
|---|---|---|---|
| `storage` | `Storage` | `fs`, `memory`, `azure-blob`, `s3`, `sharepoint`, `postgres` | `contracts/storage.contract.ts` |
| `auth` | `AuthAdapter` | `dev-stub`, `oidc` | `contracts/auth.contract.ts` |
| `directory` | `DirectoryProvider` | `manual`, `microsoft-graph` | `contracts/directory.contract.ts` |
| `holidays` | `HolidayProvider` | `none`, `us-federal` | `contracts/holidays.contract.ts` |
| `ai` | `AiAdapter` | `anthropic`, `openai`, `copilot` (options in `chatbot.md`) | `ai/ai.contract.ts` |
| `host` | wraps the API core for a runtime | `local`, `container`, `aws-lambda`, `azure-functions` | `apps/api/src/host/host.contract.ts` |

Hosts are entry points (a server, a Lambda handler, a function app), so they are not chosen by a
plug-in; a new host is a small file next to the others in `apps/api/src/host/` that uses `runApi`.

## Built-in options

All settings go under `options` in the config. **Secrets are never values**: an option ending in
`Env` names an environment variable, and the app refuses to start when it is missing.

| Adapter | Options |
|---|---|
| `fs` | `dir` |
| `azure-blob` | `container`; one of `connectionStringEnv` or `accountUrl` (uses the host's managed identity) |
| `s3` | `bucket`, `prefix`, `region`, `endpoint`, `forcePathStyle`, `accessKeyIdEnv` + `secretAccessKeyEnv` (leave out to use the role / default credentials) |
| `sharepoint` | `siteId`, `driveId`, `folder`, `tenantId`, `clientId`, `clientSecretEnv` |
| `postgres` | `connectionStringEnv`, `table`, `ssl`, `updatedBy`, `createTable` |
| `oidc` | `issuer`, `audience`, `clientId`, `jwksUri`, `scope`, and claim names (`aliasClaim`, `nameClaim`, `emailClaim`, `groupsClaim`) |
| `microsoft-graph` | `tenantId`, `clientId`, `clientSecretEnv`, `aliasFrom` |

Cloud SDKs (`@azure/storage-blob`, `@azure/identity`, `@aws-sdk/client-s3`, `pg`) are optional peer
dependencies loaded on first use, so an install only needs the ones its config names.

## Writing a storage adapter

The interface is six functions over string documents:

```ts
get(key)                       -> { data, etag } | null
put(key, data, { ifMatch?, ifNoneMatch?: '*' }) -> { etag }   // throws ConflictError
append(key, line)              -> void                         // adds one whole line
list(prefix)                   -> string[]                     // sorted keys
move(from, to)                 -> void
delete(key)                    -> void                         // a missing key is fine
```

What the rest of the app relies on (the contract suite proves all of it):

- A conditional `put` is an **atomic compare-and-swap**. When ten writers race on one key with the
  same `ifMatch`, exactly one wins; the rest get `ConflictError`. `ifNoneMatch: '*'` fails if the key
  exists. `ifMatch` on a missing key is also a `ConflictError`.
- A `put` either replaces the whole document or leaves it unchanged.
- The `etag` changes whenever the content changes.
- `append` adds exactly one whole line and concurrent appends never interleave.
- No guarantee spans two keys.

### Option A: a store with conditional writes (object stores, file libraries)

Implement the four-function `BlobBackend` (`read`, `write`, `list`, `remove`) and wrap it in
`BlobStorage`, which supplies `append` (read, then write back with `ifMatch`, retrying) and `move`.
`azure-blob`, `s3` and `sharepoint` are each about 60 lines this way. Map the service's
"precondition failed", "already exists" and "not found with `ifMatch`" answers to `ConflictError`,
and strip any quotes the service puts around etags (`unquote` / `quote` in `env.ts`).

### Option B: a SQL database (a company's own data platform)

Use the same table shape as the `postgres` adapter:

```sql
CREATE TABLE planner_docs (
  key        text PRIMARY KEY,
  data       text NOT NULL,       -- exact bytes, so etags and JSON Lines history round-trip
  etag       text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text NOT NULL
);
```

and make every write **one statement**: a `put` with `ifMatch` is
`UPDATE ... SET data=$2, etag=<new> WHERE key=$1 AND etag=$3 RETURNING etag` (no row returned means
`ConflictError`); `ifNoneMatch` is `INSERT ... ON CONFLICT DO NOTHING RETURNING etag`; `append` is an
upsert that concatenates in SQL. `PostgresStorage` is the reference: its `statements()` function lists
every statement, so you can port them. (The spec's first sketch used a `JSONB` column; `text` is used
because JSON Lines history and the contract's arbitrary strings are not JSON.)

### Registering it

A plug-in module default-exports its extension points; `planner.config.json` lists the file:

```js
// deploy/acme/plugins/platform-storage.mjs
import { OurPlatformStorage } from './ourPlatformStorage.mjs';
export default {
  storage: { 'our-platform': (options) => new OurPlatformStorage(options) },
};
```

```json
{ "storage": { "adapter": "our-platform", "options": { "endpoint": "...", "tokenEnv": "PLATFORM_TOKEN" } },
  "plugins": ["deploy/acme/plugins/platform-storage.mjs"] }
```

The same shape works for `auth`, `directory`, `holidays` and `ai` (directory and ai factories receive
`options`).
Validate your options with Zod in the factory and read secrets with `requireEnv(name, usedFor)`, so a
bad config fails at start-up and names what is missing. Load heavy SDKs lazily (see `lazyStorage` and
`loadSdk`) so they only load when used.

## Proving it with the contract suite

Run the suite against your adapter in a test file next to it:

```ts
import { storageContract } from '../../../packages/adapters/contracts/storage.contract.js';
import { OurPlatformStorage } from './ourPlatformStorage.mjs';

storageContract('our-platform', () => new OurPlatformStorage(testOptions));
```

`storageContract` creates a fresh adapter for every test, so point it at an empty namespace (a
temporary table, a unique prefix). The suite includes the ten-writer races above, so a store that
cannot do an atomic conditional write will fail it, which is the point.

The built-in cloud adapters run the suite two ways:

1. Against an **in-process fake** of the service (`packages/adapters/src/fakes/`) on every
   `npm test`. The fakes copy the service's conditional-write rules; they prove the adapter's own
   logic (headers, error mapping, paging) but not the service itself.
2. Against a real **emulator** (Azurite, MinIO, Postgres) when its variables are set, skipped
   otherwise. Start them with `docker compose -f dev/emulators.yml up -d`; the variables are listed at
   the top of that file; run `npx vitest run packages/adapters/src/storage/emulators.test.ts`. Run
   these whenever an adapter changes.

Auth, directory and holiday adapters use their suites the same way (`authContract`,
`directoryContract`, `holidaysContract`); see the built-in `*.test.ts` files for examples.
