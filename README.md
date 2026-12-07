# Planner

A self-scheduling project planner for teams. You enter tasks, effort, owners, capacity and
dependencies, and it works out every start and finish date from people's real availability
(working days, part-time capacity, PTO, holidays). Includes a Gantt chart, milestones, baselines,
a resource view, a RAID log, weekly status reports, SSO sign-in and per-project sharing.

> **Status:** being built one phase at a time (see `docs/BUILD_SPEC.md`). Phase 1 is in place:
> the app skeleton, sign-in, storage, and a Projects page with creating and sharing projects.

## What's here

| File | What it is |
|---|---|
| `docs/BUILD_SPEC.md` | The full spec: architecture, stack, data model, scheduling rules, and phases 0–10 |
| `docs/HOW_TO_BUILD.md` | Step by step: how to build this in VS Code with Claude Code or Copilot |
| `CLAUDE.md` | Rules Claude Code reads automatically every session |
| `.github/copilot-instructions.md` | The same rules for GitHub Copilot |
| `.vscode/` | Recommended extensions and editor settings |
| `planner.config.example.json` | Example configuration (copy to `planner.config.json`) |

## Quick start

```bash
npm install
npm run seed     # creates planner.config.json from the example, plus demo people and projects in ./data
npm run dev      # app at http://localhost:5173 (API on :8787)
```

Sign in as any of the invented demo people (avery is the admin). Other commands: `npm run dev:sso`
(try the real sign-in flow against a mock identity provider), `npm test`, `npm run e2e`,
`npm run lint`, `npm run typecheck`, `npm run build` then `npm start` (the production build on one port).

Start with `docs/HOW_TO_BUILD.md`.

## License

MIT, see `LICENSE`.
