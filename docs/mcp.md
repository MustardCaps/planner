# The MCP server

People can read and update plans from any MCP client (Claude Code, Claude Desktop, VS Code, and so on)
instead of the web app. Every tool runs as the person who signed in, through the same API and permission
checks as the app: you see only the projects you could see in the app, and you can change only what you
could change there.

It is off by default. Turn it on in `planner.config.json`:

```json
{ "features": { "mcp": true } }
```

Every host serves it at `POST /mcp` (the same host and port as the app), so there is nothing extra to
deploy.

## Signing in

Clients send `Authorization: Bearer <token>`, where the token comes from the identity provider in your
`auth` config (the one the web app uses). The same adapter validates it, so a token that works for the app
works here.

A request with no valid token gets `401` with a `WWW-Authenticate` header that points at
`/.well-known/oauth-protected-resource`. That document names the provider's issuer, which is how a client
finds where to sign in.

> **Not tested against a real provider.** The server is a resource server only: it checks tokens and
> publishes where to get them. Whether a given client can complete the sign-in on its own depends on the
> provider. Many enterprise providers need the client registered in advance, and some clients can't do
> that. If yours can't, get a token another way and pass it as a header.

On your own machine with the `dev-stub` sign-in, use `Authorization: Bearer dev:<alias>`, for example
`dev:avery`.

## Connecting a client

Claude Code, for example:

```
claude mcp add --transport http planner http://localhost:8787/mcp \
  --header "Authorization: Bearer dev:avery"
```

Use your deployment's `https://.../mcp` URL and a real token in place of the local ones.

## Tools

**Read** (change nothing):

| Tool                                                                          | Answers                                                                |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `list_projects`                                                               | The projects you can see, with health and launch forecast              |
| `get_project_summary`                                                         | Health, launch against target and baseline, milestones, top risks      |
| `get_work_plan`                                                               | Tasks with calculated dates; filter by status, owner, workstream, milestone |
| `get_task`                                                                    | One task in full, including why the scheduler chose its dates          |
| `get_milestones`, `get_resources`, `get_raid`, `get_weekly_status`            | Those tabs                                                             |
| `whats_changed`                                                               | Changes since a date, newest first                                     |

**Write.** Each returns what changed and every date that moved, with the scheduler's reason:

| Tool                                                | Does                                                                |
| --------------------------------------------------- | ------------------------------------------------------------------- |
| `update_task`                                       | Status, remaining days, owner, notes                                |
| `add_task`, `add_dependency`                        | A new task; make one task wait on another (loops are refused)       |
| `add_raid_item`, `update_raid_item`                 | Risks, issues, decisions, assumptions, external dependencies        |
| `add_time_off`                                      | Your own time off (admins can add anyone's)                         |
| `draft_weekly_status`                               | Start a week's draft, written from the plan unless you give text    |
| `set_baseline`                                      | Needs `confirm: true`; without it, it only says what would happen   |

Tasks and RAID items are named by their code (`CP-1.01`, `R-2`) or id. Writes are recorded in History as
`via: mcp`.

**Propose.** `propose_change` takes the same arguments as a write tool (`{ "mutation": { "tool":
"update_task", ... } }`) and returns what it _would_ do: the changes, the dates that would move, and a
preview id valid for 15 minutes. **It never writes.** Applying a preview is a button in the app, which
arrives with the chatbot in Phase 10; until then a preview is only a description.

## Limits

- No `delete_task`, and no bulk updates.
- It is stateless: no sessions and no server-sent events, so `GET /mcp` answers 405.
- A task's dates come from the scheduler. You can pin dates in the app; the tools don't.
- Resources shows each person's open work and warnings, not the weekly load heat map.

## Writing a client or test

Send JSON-RPC to `POST /mcp` with `Accept: application/json, text/event-stream`. See
`apps/api/src/host/mcpClient.test.ts`, which connects with the official client, and
`apps/api/src/core/mcp.test.ts`, which exercises every tool.
