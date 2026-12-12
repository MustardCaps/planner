# Planner

A self-scheduling project planner for teams. You enter tasks, effort, owners, capacity and
dependencies, and it works out every start and finish date from people's real availability
(working days, part-time capacity, PTO, holidays). Includes a Gantt chart, milestones, baselines,
a resource view, a RAID log, weekly status reports, SSO sign-in and per-project sharing.

> **Status:** the planner itself is complete. It also has an MCP server, so AI tools can read and update
> plans, a built-in chatbot (Claude, OpenAI and GitHub Copilot) and a kit for deploying into an organization.
>
> **Not yet proven:** the cloud storage adapters have only been tested against stand-ins, the deployment
> templates have never been deployed, and MCP sign-in has not been tried with a real identity provider.

## What's here

| File | What it is |
|---|---|
| `docs/BUILD_SPEC.md` | The full spec: architecture, stack, data model, scheduling rules, and phases 0–10 |
| `docs/deploying.md` | Deploying into an organization: discovery checklist, note to IT, which adapters to pick |
| `docs/adapters.md` | Writing a storage, auth, directory or holiday adapter, and its contract tests |
| `docs/upstream-sync.md` | How a company copy takes core updates |
| `docs/chatbot.md` | Switching on the built-in chatbot: key, model, cost and what it can do |
| `docs/mcp.md` | Connecting an AI tool to Planner through the MCP server: sign-in, tools, limits |
| `docs/HOW_TO_BUILD.md` | Step by step: how to build this in VS Code with Claude Code or Copilot |
| `CLAUDE.md` | Rules Claude Code reads automatically every session |
| `AGENTS.md` | The same rules, for agents that read this name |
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

Backups: `npm run export` writes `planner-backup-<date>.zip` (confidential: it holds emails and notes) and
`npm run import <file>` restores it into an empty store (`--force` replaces what is there). For a copy of chosen
projects with no emails, History or notes, use `npm run export -- --share --project <id>` and
`npm run import -- --share <file> --as <alias>`.

To set up a company, run `npm run new-deployment -- <company>` and follow `docs/deploying.md`.

`docs/HOW_TO_BUILD.md` describes how the project was built with an AI coding assistant.

## License

MIT, see `LICENSE`.
