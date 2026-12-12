import type OpenAI from 'openai';
import { z } from 'zod';
import { loadSdk, requireEnv } from '../env.js';
import { AiError, type AiAdapter, type AiMessage, type AiResponse } from './types.js';

export const openaiOptions = z.object({
  /** The model name; for Azure, the name of your deployment. */
  model: z.string().min(1).default('gpt-5'),
  apiKeyEnv: z.string().min(1).default('OPENAI_API_KEY'),
  /** For a company gateway, or a stand-in in tests. */
  baseUrl: z.url().optional(),
  maxTokens: z.number().int().positive().default(16000),
  /** Set this to use the Azure-hosted version. `apiKeyEnv` then defaults to AZURE_OPENAI_API_KEY. */
  azure: z
    .object({ endpoint: z.url(), apiVersion: z.string().min(1).default('2024-10-21') })
    .optional(),
});

type ChatMessage = OpenAI.Chat.ChatCompletionMessageParam;

function toMessages(system: string, messages: AiMessage[]): ChatMessage[] {
  const out: ChatMessage[] = [{ role: 'system', content: system }];
  for (const m of messages) {
    if (m.role === 'user') out.push({ role: 'user', content: m.text });
    else if (m.role === 'assistant')
      out.push({
        role: 'assistant',
        content: m.text || null,
        ...(m.toolCalls.length > 0
          ? {
              tool_calls: m.toolCalls.map((c) => ({
                id: c.id,
                type: 'function' as const,
                function: { name: c.name, arguments: JSON.stringify(c.input) },
              })),
            }
          : {}),
      });
    else
      for (const r of m.results)
        out.push({
          role: 'tool',
          tool_call_id: r.id,
          content: r.isError ? `Error: ${r.content}` : r.content,
        });
  }
  return out;
}

/** Arguments arrive in pieces; a half-written or invalid set is reported as no input at all. */
function parseArguments(raw: string): { ok: boolean; input: unknown } {
  if (!raw.trim()) return { ok: true, input: {} };
  try {
    return { ok: true, input: JSON.parse(raw) as unknown };
  } catch {
    return { ok: false, input: {} };
  }
}

/** OpenAI (or Azure OpenAI) through the official SDK, which is loaded only when this adapter is used. */
export function openaiAi(raw: unknown, env = process.env): AiAdapter {
  const options = openaiOptions.parse(raw);
  const keyName =
    (raw as { apiKeyEnv?: string } | null)?.apiKeyEnv ??
    (options.azure ? 'AZURE_OPENAI_API_KEY' : options.apiKeyEnv);
  const apiKey = requireEnv(keyName, 'the openai ai adapter', env);
  let client: Promise<OpenAI> | undefined;
  const connect = () =>
    (client ??= loadSdk('openai', () => import('openai'), 'the openai ai adapter').then((sdk) =>
      options.azure
        ? new sdk.AzureOpenAI({
            apiKey,
            endpoint: options.azure.endpoint,
            apiVersion: options.azure.apiVersion,
            deployment: options.model,
          })
        : new sdk.default({ apiKey, baseURL: options.baseUrl }),
    ));

  return {
    async chat(request, onText) {
      const openai = await connect();
      try {
        const stream = await openai.chat.completions.create(
          {
            model: options.model,
            max_completion_tokens: options.maxTokens,
            stream: true,
            messages: toMessages(request.system, request.messages),
            ...(request.tools.length > 0
              ? {
                  tools: request.tools.map((t) => ({
                    type: 'function' as const,
                    function: {
                      name: t.name,
                      description: t.description,
                      parameters: t.inputSchema,
                    },
                  })),
                  tool_choice: request.allowTools ? ('auto' as const) : ('none' as const),
                }
              : {}),
          },
          { signal: request.signal },
        );
        let text = '';
        let finish: string | null = null;
        let refused = false;
        const calls = new Map<number, { id: string; name: string; args: string }>();
        for await (const chunk of stream) {
          const choice = chunk.choices[0];
          if (!choice) continue;
          const d = choice.delta;
          if (d.content) {
            text += d.content;
            onText(d.content);
          }
          if (d.refusal) refused = true;
          for (const c of d.tool_calls ?? []) {
            const call = calls.get(c.index) ?? { id: '', name: '', args: '' };
            call.id ||= c.id ?? '';
            call.name ||= c.function?.name ?? '';
            call.args += c.function?.arguments ?? '';
            calls.set(c.index, call);
          }
          finish = choice.finish_reason ?? finish;
        }
        const parsed = [...calls.values()].map((c) => ({ c, p: parseArguments(c.args) }));
        const stop: AiResponse['stop'] =
          refused || finish === 'content_filter'
            ? 'refusal'
            : finish === 'length' || parsed.some((x) => !x.p.ok)
              ? 'truncated'
              : parsed.length > 0
                ? 'tool_use'
                : 'done';
        return {
          text,
          // A cut-off or declined turn can hold half-written tool calls: never run those.
          toolCalls:
            stop === 'tool_use'
              ? parsed.map(({ c, p }) => ({ id: c.id, name: c.name, input: p.input }))
              : [],
          stop,
        };
      } catch (e) {
        console.error('openai ai adapter:', (e as Error).message);
        const status = (e as { status?: number }).status;
        throw new AiError(
          status === 429
            ? 'The AI service is busy. Try again in a moment.'
            : 'The AI service could not answer. An admin can find the reason in the server log.',
        );
      }
    },
  };
}
