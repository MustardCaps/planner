# Planner

A self-scheduling project planner for teams. You enter tasks, effort, owners, capacity and
dependencies, and it works out every start and finish date from people's real availability
(working days, part-time capacity, PTO, holidays). Includes a Gantt chart, milestones, baselines,
a resource view, a RAID log, weekly status reports, SSO sign-in and per-project sharing.

> **Status:** not built yet. This repo currently holds the build spec and the instructions an AI
> coding assistant follows to build it, one phase at a time.

## What's here

| File | What it is |
|---|---|
| `docs/BUILD_SPEC.md` | The full spec: architecture, stack, data model, scheduling rules, and phases 0–10 |
| `docs/HOW_TO_BUILD.md` | Step by step: how to build this in VS Code with Claude Code or Copilot |
| `CLAUDE.md` | Rules Claude Code reads automatically every session |
| `.github/copilot-instructions.md` | The same rules for GitHub Copilot |
| `.vscode/` | Recommended extensions and editor settings |
| `planner.config.example.json` | Example configuration (copy to `planner.config.json`) |

## Quick start (once Phase 1 is built)

```bash
npm install
npm run seed     # demo data into ./data
npm run dev      # app at http://localhost:5173
```

Start with `docs/HOW_TO_BUILD.md`.

## License

MIT, see `LICENSE`.
