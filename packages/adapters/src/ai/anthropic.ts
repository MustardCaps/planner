import type Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { loadSdk, requireEnv } from '../env.js';
import { AiError, type AiAdapter, type AiMessage, type AiResponse } from './types.js';

export const anthropicOptions = z.object({
  model: z.string().min(1).default('claude-opus-5-5'),
  apiKeyEnv: z.string().min(1).default('ANTHROPIC_API_KEY'),
  /** For a company gateway, or a stand-in in tests. */
  baseUrl: z.url().optional(),
  maxTokens: z.number().int().positive().default(16000),
});

type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
type Block = Anthropic.Beta.Messages.BetaContentBlock;

/** Models that can hand a declined request to another model inside the same call. */
const HAS_FALLBACK = /^claude-(opus-5|sonnet-5-5|fable-5-[12])/;

function toMessage(m: AiMessage): Anthropic.Beta.Messages.BetaMessageParam {
  if (m.role === 'user') return { role: 'user', content: m.text };
  if (m.role === 'assistant')
    return { role: 'assistant', content: m.native as Anthropic.Beta.Messages.BetaContentBlock[] };
  return {
    role: 'user',
    content: m.results.map((r) => ({
      type: 'tool_result' as const,
      tool_use_id: r.id,
      content: r.content,
      is_error: r.isError,
    })),
  };
}

function toResponse(content: Block[], stopReason: string | null): AiResponse {
  const toolCalls = content.flatMap((b) =>
    b.type === 'tool_use' ? [{ id: b.id, name: b.name, input: b.input }] : [],
  );
  const stop =
    stopReason === 'refusal'
      ? 'refusal'
      : stopReason === 'max_tokens'
        ? 'truncated'
        : toolCalls.length > 0
          ? 'tool_use'
          : 'done';
  return {
    text: content.map((b) => (b.type === 'text' ? b.text : '')).join(''),
    // A cut-off or declined turn can hold half-written tool calls: never run those.
    toolCalls: stop === 'tool_use' ? toolCalls : [],
    native: content,
    stop,
  };
}

/** Claude through Anthropic's official SDK, which is loaded only when this adapter is used. */
export function anthropicAi(raw: unknown, env = process.env): AiAdapter {
  const options = anthropicOptions.parse(raw);
  const apiKey = requireEnv(options.apiKeyEnv, 'the anthropic ai adapter', env);
  let client: Promise<Anthropic> | undefined;
  const connect = () =>
    (client ??= loadSdk(
      '@anthropic-ai/sdk',
      () => import('@anthropic-ai/sdk'),
      'the anthropic ai adapter',
    ).then((sdk) => new sdk.default({ apiKey, baseURL: options.baseUrl })));

  return {
    async chat(request, onText) {
      const params: Params = {
        model: options.model,
        max_tokens: options.maxTokens,
        cache_control: { type: 'ephemeral' },
        system: request.system,
        messages: request.messages.map(toMessage),
        tools: request.tools.map((t) => ({
          name: t.name,
          description: t.description,
          input_schema: t.inputSchema as Anthropic.Beta.Messages.BetaTool.InputSchema,
        })),
        tool_choice: { type: request.allowTools ? 'auto' : 'none' },
        ...(HAS_FALLBACK.test(options.model)
          ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
          : {}),
      };
      const anthropic = await connect();
      try {
        const stream = anthropic.beta.messages.stream(params, { signal: request.signal });
        stream.on('text', onText);
        const message = await stream.finalMessage();
        return toResponse(message.content, message.stop_reason);
      } catch (e) {
        console.error('anthropic ai adapter:', (e as Error).message);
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
