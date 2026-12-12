# The chatbot

A **Chat** button in the header opens a panel where people can ask about their projects
("what's slipping on Customer Portal?") or ask for a change ("mark CP-1.01 done"). It is off by
default.

## Switch it on

1. In `planner.config.json`:

   ```json
   "ai": { "adapter": "anthropic", "options": { "model": "claude-opus-5-5" }, "maxToolCalls": 10 },
   "features": { "mcp": false, "chatbot": true }
   ```

2. Put an Anthropic API key (from the Claude Console) in the `ANTHROPIC_API_KEY` environment
   variable, or your host's secret store. Never put it in the config file.
3. Where the SDK is not already installed (a container or cloud deployment), add
   `@anthropic-ai/sdk`: see "Entry points per host" in `deploying.md`.

## What it can and cannot do

- It sees only what the signed-in person can see.
- It cannot change anything. A change is shown with **Apply** and **Cancel**, and only the click
  saves it. If the plan, calendar or date has changed so the result would differ, nothing is saved
  and a new proposal is shown.
- History records applied changes as `chatbot`.
- Conversations are kept only in the browser tab's session.

## Data and cost

Each message sends the conversation, and whatever project details the model looks up, to
your AI provider (Anthropic, OpenAI or GitHub). Check that is allowed for your organization's data. Usage is billed to the API key.
`ai.maxToolCalls` limits how much one message can look up, but there is no per-person spending
limit: set one in the Claude Console.

## Options

| `ai.options` | Default | |
|---|---|---|
| `model` | `claude-opus-5-5` | A smaller model such as `claude-haiku-5-5` costs much less |
| `apiKeyEnv` | `ANTHROPIC_API_KEY` | The environment variable holding the key |
| `baseUrl` | Anthropic's API | For a company gateway |
| `maxTokens` | `16000` | Longest single reply |

Replies appear as they are written on the `local` and `container` hosts. On `azure-functions` and
`aws-lambda` the whole reply arrives at once, and a long one can hit the host's request time limit.

## Using OpenAI or Azure OpenAI

Set `"adapter": "openai"`. Put the key in `OPENAI_API_KEY`.

```json
"ai": { "adapter": "openai", "options": { "model": "gpt-5" }, "maxToolCalls": 10 }
```

For the Azure-hosted version, add `azure`. `model` is then the name of your **deployment**, and the
key comes from `AZURE_OPENAI_API_KEY` (or the name in `apiKeyEnv`):

```json
"options": { "model": "my-deployment", "azure": { "endpoint": "https://my-resource.openai.azure.com" } }
```

Other options: `apiKeyEnv`, `baseUrl` (a company gateway), `maxTokens` (default `16000`),
`azure.apiVersion`. Add the `openai` package where it is not installed. Azure sign-in with a managed
identity instead of a key is not built yet.

## Using GitHub Copilot (experimental)

Set `"adapter": "copilot"` and put a GitHub token for an account with a Copilot licence in
`COPILOT_GITHUB_TOKEN` (or the name in `githubTokenEnv`).

```json
"ai": { "adapter": "copilot", "options": { "model": "gpt-5" }, "maxToolCalls": 10 }
```

Options: `model` (one your Copilot plan offers), `githubTokenEnv`, `baseDirectory` (the runtime's
working folder, default a temporary folder), `timeoutMs` (default 120000). Add the
`@microsoft/copilot-sdk` package where it is not installed.

This one works differently, so know what you are switching on:

- The SDK is a public preview and brings its own runtime program with it, started inside Planner's
  server process. It may not suit every host; try it on `local` or `container` first.
- That runtime has its own shell, file and web tools. Planner starts it in the SDK's `empty` mode
  (made for shared servers), switches on only Planner's own tools, and refuses every other request.
  The tool-call limit, permissions and Apply / Cancel work the same as with the other providers.
- Each message starts a new session, and earlier turns are passed along as text.
- It uses one shared token, so usage is billed to that account, not to each person.
- A declined request shows as an ordinary short answer, not as "declined".

## Other providers

A company plug-in can add one under `ai` (see `adapters.md`). It must pass the suite in
`packages/adapters/src/ai/ai.contract.ts`.
