# Keeping a company copy in step with the core

Each company has its own private copy of the repo. It is the core, unchanged, plus a
`deploy/<company>/` folder. Updates flow **one way, from the core to the company**.

## Setting up a company copy

```
git clone <core> planner && cd planner
git remote rename origin upstream
git remote add origin <company repo>
npx tsx scripts/new-deployment.ts <company>
```

(`npm run new-deployment -- <company> --template container|azure|aws` does the same, after
`npm install`.) Commit `deploy/<company>/` and push to `origin`. Do not push to `upstream`.

## Upgrading

```
git fetch upstream --tags && git merge vX.Y.Z
```

Read `CHANGELOG.md` for the release first. Then run `npm ci`, `npm run lint`, `npm run typecheck`,
`npm test` and `npm run build`, and deploy to test before production. Stored documents carry a
`schemaVersion` and are upgraded when read, so an upgrade never needs a manual data fix. Take a
backup (`npm run export`) before upgrading anyway.

Because the company copy only *adds* files under `deploy/<company>/`, merging a tag should not
conflict. If it does, something outside `deploy/` was edited in the copy: undo that edit and use an
extension point instead (see below).

## The one-way rule

1. **The core never imports from `deploy/`.** A lint rule enforces it.
2. **Company-only code stays in the company copy.** If something written there turns out to be useful
   to everyone, it is not copied back. The core's owner re-implements it in the core if they want it.
3. **Extension points instead of edits.** Anything a company might need to change is a named plug-in
   chosen in config (`docs/adapters.md`). If the plug-ins cannot do it, ask for a new extension point
   in the core rather than editing core files in the copy.
4. **Nothing company-specific in the core**: no company names, internal URLs, tenant IDs or real
   people's names, in code, tests, seed data, docs or commit messages. Those live only under
   `deploy/<company>/`, in that company's copy.

The only core file a company may add or change is `planner.config.json`, which is git-ignored in the
core, and may point at `deploy/<company>/planner.config.json` through `PLANNER_CONFIG`.
