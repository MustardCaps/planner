# Changelog

All notable changes to the core are recorded here. The core follows semantic versioning; company
copies upgrade by merging a tag.

## Unreleased

- Removed the `postgres` storage adapter. Data is always kept as files in a file or object store, never in a
  database. The `container` template now uses `s3` (its compose example runs MinIO).
- Storage adapter `artifactory` (a generic repository, access token or user name + password). Artifactory has no
  conditional writes, so saves are checked and written under a lock in the server: run one server only.
- Phase 10 (first provider): chatbot (`features.chatbot`). A chat panel that answers from the plan and proposes
  changes with Apply / Cancel; `POST /chat` and `POST /previews/:id/apply`; the `ai` extension point with the
  `anthropic` adapter (`ai.options`: `model`, `apiKeyEnv`, `baseUrl`, `maxTokens`). Replies stream on the `local`
  and `container` hosts. Expired previews are now kept for a day. See `docs/chatbot.md`.
- Chatbot: `copilot` adapter (experimental). Copilot's runtime runs the tool loop, so adapters may now
  implement `run()` instead of `chat()`; every tool call still goes through Planner's limit and checks.
- Chatbot: `openai` adapter, including Azure OpenAI (`azure.endpoint`, model = deployment name).
- Phase 9: MCP server (`features.mcp`). A remote Streamable HTTP server at `POST /mcp`, mounted by every host,
  signing people in with the configured provider and running every tool as them through the API core: read
  tools (`list_projects`, `get_project_summary`, `get_work_plan`, `get_task`, `get_milestones`, `get_resources`,
  `get_raid`, `get_weekly_status`, `whats_changed`), write tools (`update_task`, `add_task`, `add_dependency`,
  `add_raid_item`, `update_raid_item`, `add_time_off`, `set_baseline` with `confirm`, `draft_weekly_status`) that
  report the dates they moved and why, and `propose_change`. New routes `POST /mutations` and `POST /previews`; the
  shared mutation format in `packages/schema`; History records `via: mcp`. See `docs/mcp.md`.
- Phase 8: deployment kit. Storage adapters `azure-blob`, `s3`, `sharepoint` and `postgres` and the
  `microsoft-graph` directory, each passing its contract suite against an in-process fake (and against an
  emulator when one is set up); `container`, `aws-lambda` and `azure-functions` hosts with a shared host contract
  and `GET /healthz`; a non-root `Dockerfile`; `npm run new-deployment` with `container`, `azure` and `aws`
  templates (config, README, CI pipeline, nightly backup, infrastructure example); `docs/deploying.md`,
  `docs/adapters.md` and `docs/upstream-sync.md`. Config: `directory` accepts `options`.

## 1.0.0

Phases 1 to 7, tagged `v1.0.0`.

- Initial spec and build instructions.
- Phase 1: monorepo skeleton and tooling; config loading; Temporal date shim; storage adapters
  (`fs`, `memory`) with a contract suite; dev-stub and OIDC sign-in with a contract suite and a
  mock provider; project save rules (revision, History, project list repair); permissions module;
  Projects page, New project form and Sharing dialog.
- Phase 2: the scheduling engine (`packages/scheduler`: working calendar, dependency graph with loop
  detection, per-task dates with pins and capacity, "earliest possible" and "no forecast" with
  reasons, milestone and launch forecasts, baseline variance, blocked-window warnings,
  over-allocation, weekly load, health rule, percent complete); holiday providers (`none`,
  `us-federal`) with a contract suite; the API calculates on save and on stale reads and records
  actual dates from status changes; Projects cards show health, progress and the launch forecast;
  the "Customer Portal" demo project in `npm run seed`.
- Fix: build-info files are no longer committed (a clean checkout failed `npm run typecheck`).
- Phase 3: Team page (people, add and edit, directory search when a directory plug-in is
  configured) and Calendar page (team timeline of time off and on-call, holidays, blocked windows);
  time-off type and notes visible only to the person and admins; `directory` plug-in (`manual`)
  with a contract suite; people and calendar changes re-schedule affected projects.
- Phase 3 follow-up: people can be added by email (alias and name are filled in from it).
- Phase 4: project page with tabs; Work Plan grid (grouping, filters, collapse, compact/full) beside a
  custom SVG Gantt (forecast and done bars, earliest-possible bars, today line, weekends, holidays,
  blocked windows, owner time off, milestone diamonds and targets, drag to pin); task side panel with
  dependencies, milestones and the "why this date" explanation; the schedule is recalculated in the
  browser on every edit; autosave with a conflict dialog; an error boundary around all pages.
- Phase 5: Milestones tab (add, edit, delete; target, baseline, forecast, variance, confidence); Summary tab
  (health, launch forecast against target and baseline, milestones, top risks, warnings, slips);
  Settings tab (details, members and capacity, sharing, baselines, delete project); baseline routes in the
  API; project cards show "±N wd vs baseline".
- Phase 6: Resources tab (per-person capacity, available days, remaining effort, allocation, missing estimates and
  a weekly load heatmap; click a person for their tasks) and RAID tab (risks and issues, decisions and
  assumptions, external dependencies; severity, filters, add/edit/delete).
- Phase 7: Weekly Status (draft from the plan, edit, publish a frozen snapshot, copy as markdown or email HTML);
  History tab with filters; Admin page (extra planner admins, health threshold, trash with restore, Rebuild
  index); `npm run export` and `npm run import` for full backups, restore into an empty store (with the
  restore marker, `--force`, validation and `pre-restore/`), and shareable exports of chosen projects.
