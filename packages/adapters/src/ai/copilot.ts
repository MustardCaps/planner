import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type * as CopilotSdk from '@microsoft/copilot-sdk';
import type { CopilotClient } from '@microsoft/copilot-sdk';
import { z } from 'zod';
import { loadSdk, requireEnv } from '../env.js';
import { AiError, type AiAdapter } from './types.js';

export const copilotOptions = z.object({
  /** A model your Copilot plan offers. */
  model: z.string().min(1).default('gpt-5'),
  /** The environment variable holding a GitHub token for a Copilot-licensed account. */
  githubTokenEnv: z.string().min(1).default('COPILOT_GITHUB_TOKEN'),
  /** Where the Copilot runtime keeps its working files. Nothing in it is read back by Planner. */
  baseDirectory: z.string().min(1).optional(),
  /** Longest wait for one reply. */
  timeoutMs: z.number().int().positive().default(120_000),
});

type Sdk = typeof CopilotSdk;

/** The transcript of earlier turns, so each message can start a fresh, empty session. */
const earlier = (turns: { role: string; text: string }[]) =>
  turns.length === 0
    ? ''
    : `\n\nThe conversation so far:\n${turns.map((t) => `${t.role === 'user' ? 'Person' : 'You'}: ${t.text}`).join('\n')}`;

/**
 * GitHub Copilot through its SDK, which carries its own runtime and is loaded only when this
 * adapter is used. The runtime runs the tool loop, so this adapter implements `run`, not `chat`.
 *
 * Guards: the SDK is started in `empty` mode (built for shared servers), only Planner's own tools
 * are switched on (no built-in shell, file or web tools, no MCP), and every permission request
 * except "run a Planner tool" is refused. Each message gets a new session, which is closed after.
 */
export function copilotAi(
  raw: unknown,
  env = process.env,
  load: () => Promise<Sdk> = () =>
    loadSdk(
      '@microsoft/copilot-sdk',
      () => import('@microsoft/copilot-sdk'),
      'the copilot ai adapter',
    ),
): AiAdapter {
  const options = copilotOptions.parse(raw);
  const token = requireEnv(options.githubTokenEnv, 'the copilot ai adapter', env);
  let started: Promise<{ sdk: Sdk; client: CopilotClient }> | undefined;
  const connect = () =>
    (started ??= (async () => {
      const sdk = await load();
      const client = new sdk.CopilotClient({
        mode: 'empty',
        github: { token },
        runtime: sdk.RuntimeConnection.forDefault({
          baseDirectory: options.baseDirectory ?? join(tmpdir(), 'planner-copilot'),
        }),
      });
      await client.start();
      return { sdk, client };
    })().catch((e: unknown) => {
      started = undefined;
      throw e;
    }));

  return {
    async chat() {
      throw new AiError('The copilot adapter runs its own tool loop; call run().');
    },
    async run(request, runTool, onText) {
      try {
        const { sdk, client } = await connect();
        const last = request.messages.at(-1);
        if (last?.role !== 'user') throw new Error('The last message must be the person’s.');
        const session = await client.createSession({
          model: options.model,
          systemMessage: {
            mode: 'replace',
            content: request.system + earlier(request.messages.slice(0, -1)),
          },
          tools: {
            definitions: request.tools.map((t) =>
              sdk.defineTool(t.name, {
                description: t.description,
                parameters: t.inputSchema,
                handler: async (args: unknown) => {
                  const r = await runTool(t.name, args);
                  return r.isError
                    ? {
                        textResultForLlm: r.content,
                        resultType: 'failure' as const,
                        error: r.content,
                      }
                    : r.content;
                },
              }),
            ),
            availableTools: new sdk.ToolSet().addCustom('*'),
            excludedTools: new sdk.ToolSet().addBuiltIn('*').addMcp('*'),
          },
          permissions: {
            onRequest: (req) =>
              req.kind === 'custom-tool'
                ? { kind: 'approve-once' }
                : { kind: 'reject', feedback: 'Only the Planner tools may be used.' },
          },
          events: { streaming: true },
        });
        let failure: string | undefined;
        session.on('assistant.message_delta', (e) => onText(e.data.deltaContent));
        session.on('session.error', (e) => (failure = e.data.message));
        const stop = () => void session.abort().catch(() => {});
        request.signal?.addEventListener('abort', stop);
        try {
          await session.sendAndWait({ prompt: last.text }, options.timeoutMs);
        } finally {
          request.signal?.removeEventListener('abort', stop);
          await session.disconnect().catch(() => {});
        }
        if (failure) throw new Error(failure);
        return { stop: 'done' as const };
      } catch (e) {
        if (request.signal?.aborted) return { stop: 'done' as const };
        console.error('copilot ai adapter:', (e as Error).message);
        throw new AiError(
          'The AI service could not answer. An admin can find the reason in the server log.',
        );
      }
    },
  };
}
