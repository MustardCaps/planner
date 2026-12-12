/**
 * The `ai` extension point: one model turn. The chat loop (in the API) runs the tools and calls
 * again, so an adapter only translates these shapes to and from its provider.
 */
export interface AiTool {
  name: string;
  description: string;
  /** JSON Schema for an object. */
  inputSchema: Record<string, unknown>;
}
export interface AiToolCall {
  id: string;
  name: string;
  input: unknown;
}
export type AiMessage =
  | { role: 'user'; text: string }
  | {
      role: 'assistant';
      text: string;
      toolCalls: AiToolCall[];
      /** Whatever the adapter needs to send this turn back unchanged. Opaque to the caller. */
      native?: unknown;
    }
  | { role: 'tool'; results: { id: string; content: string; isError: boolean }[] };

export interface AiRequest {
  system: string;
  messages: AiMessage[];
  tools: AiTool[];
  /** False once the tool-call limit is reached: the model has to answer in words. */
  allowTools: boolean;
  signal?: AbortSignal;
}
export interface AiResponse {
  text: string;
  toolCalls: AiToolCall[];
  native?: unknown;
  stop: 'done' | 'tool_use' | 'refusal' | 'truncated';
}
export interface AiAdapter {
  /** `onText` gets the reply as it is written. */
  chat(request: AiRequest, onText: (delta: string) => void): Promise<AiResponse>;
  /** Set only by an adapter whose provider runs the tool loop itself; the app then calls this instead of `chat`. */
  run?(
    request: AiRunRequest,
    runTool: AiToolRunner,
    onText: (delta: string) => void,
  ): Promise<{ stop: 'done' | 'refusal' | 'truncated' }>;
}

/** A provider failure, worded for the person chatting. */
export class AiError extends Error {}

/**
 * For a provider that runs the whole tool loop itself (GitHub Copilot). It is given a way to run
 * a tool, so the app's tool-call limit and permission checks still apply to every call.
 */
export interface AiRunRequest {
  system: string;
  /** Earlier turns, text only. The last one is the person's new message. */
  messages: { role: 'user' | 'assistant'; text: string }[];
  tools: AiTool[];
  signal?: AbortSignal;
}
export type AiToolRunner = (
  name: string,
  input: unknown,
) => Promise<{ content: string; isError: boolean }>;
