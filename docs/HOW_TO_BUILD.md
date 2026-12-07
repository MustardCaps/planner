# How to build Planner in VS Code

You build this on your **laptop** first. When it works, one command puts it on a real website for
your team. It's the same app in both places; only the config changes.

## 1. One-time setup

1. Install **Node.js 24** (22.22 or newer also works) (`node -v` to check) and **git**.
2. Install **VS Code**, then open this folder: `File → Open Folder… → planner`.
3. VS Code will offer to install the recommended extensions. Click **Install All**
   (ESLint, Prettier, Tailwind, Vitest, Playwright, Claude Code).
4. Fill in your name in `LICENSE`.
5. Make it a git repo (if it isn't already):
   ```bash
   git init && git add . && git commit -m "Initial spec and build instructions"
   ```
6. Optional: create a repo on your personal GitHub and push:
   ```bash
   gh repo create planner --private --source . --push
   ```
   (Use `--public` instead if you want it public.)

> Build the core on your personal laptop and personal GitHub, on your own time, so it stays
> yours and can move with you. Company-specific setup goes in that company's copy later.

## 2. Build it, one phase at a time

Open the Claude Code panel in VS Code (or run `claude` in the terminal) from this folder. It reads
`CLAUDE.md` automatically, which points it at the spec and the rules.

For each phase, paste the prompt below, changing the number:

```
Read docs/BUILD_SPEC.md and do Phase 0. Follow CLAUDE.md. Stop at the end of the phase,
tell me what changed and how to test it, and don't commit until I say so.
```

Then:
1. **Test it yourself**, using the steps Claude gives you (usually `npm run dev` and clicking
   around, plus `npm test`).
2. If something's wrong, tell Claude what you saw and let it fix it.
3. When you're happy, say **"commit Phase N"** (or commit yourself).
4. Move to the next phase.

| Phase | What you get |
|---|---|
| 0 | Tools checked, repo basics |
| 1 | App skeleton, config, sign-in, storage, Projects page |
| 2 | The scheduling engine (the brain), fully tested |
| 3 | Team & Calendar: people, PTO, holidays, blocked windows |
| 4 | Work Plan grid, task panel, Gantt |
| 5 | Milestones, baselines, summary, project settings |
| 6 | Resources heatmap, RAID log |
| 7 | Weekly status, history, admin, export/import → **v1.0.0** |
| 8 | Deployment kit: `npm run deploy` to a real website |
| 9 | MCP server (update plans from AI tools) |
| 10 | Chatbot |

Using **Copilot** instead? Open Copilot Chat in Agent mode and use the same prompt; it reads
`.github/copilot-instructions.md`.

## 3. Everyday commands (after Phase 1)

| Command | What it does |
|---|---|
| `npm run dev` | Runs the app locally with hot reload (http://localhost:5173) |
| `npm run dev:sso` | Same, with a fake company login so you can test real SSO sign-in |
| `npm run seed` / `npm run reset` | Load demo data / wipe and reload it |
| `npm test` | Unit tests (`npm test -- --watch` while you work) |
| `npm run e2e` | Browser tests with Playwright |
| `npm run lint` / `npm run format` / `npm run typecheck` | Code checks |
| `npm run build` / `npm start` | Production build, and run it locally |
| `npm run deploy:preview` / `npm run deploy` | Put it online (Phase 8) |
| `npm run export` / `npm run import` | Full backup and restore (`--share` for a sanitized copy of chosen projects) |
| `npm run reindex` | Rebuild the projects list from the project files |

## 4. Putting it online (Phase 8)

- **Where the data lives:** a cloud storage bucket, such as **Amazon S3**, Azure Blob or Vercel
  Blob. Each project is one JSON file. There's no database to run.
- **Who can get in:** people sign in with their work account (SSO). You choose who's allowed in
  the config: everyone in the company, a group, or a list of emails.
- **What they can do:** like Google Docs sharing. Each project has an owner, editors and viewers,
  and you're the admin.
- **Putting it at a company:** copy the repo into that company's GitHub, run
  `npx tsx scripts/new-deployment.ts <company>`, fill in their storage and sign-in settings,
  and run `npm run deploy`. Full steps are in `docs/deploying.md` (written in Phase 8).
