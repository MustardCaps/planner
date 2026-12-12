/**
 * What the MCP server needs from the API core. The core's `createApi` result satisfies this, so
 * the MCP server never touches storage: every tool is an in-process call to the same routes the
 * web app uses, as the signed-in user.
 */
export interface McpUser {
  alias: string;
  name: string;
  email: string;
  groups: string[];
}

export interface McpBackend {
  authenticate(headers: Record<string, string | undefined>): Promise<McpUser | null>;
  handle(req: {
    method: string;
    path: string;
    user: McpUser | null;
    body?: unknown;
    headers: Record<string, string | undefined>;
    via?: 'mcp' | 'chatbot';
  }): Promise<{ status: number; body: unknown; headers: Record<string, string> }>;
}

/** A failed API call, worded for the person (or model) reading the tool result. */
export class ToolError extends Error {}

/** Calls an API route as `user`, tagged with how (`via`). Throws ToolError with the API's own message. */
export function caller(backend: McpBackend, user: McpUser, via: 'mcp' | 'chatbot' = 'mcp') {
  return async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await backend.handle({ method, path, user, body, headers: {}, via });
    if (res.status >= 400) {
      const e = (res.body ?? {}) as { error?: string; details?: unknown };
      const detail = Array.isArray(e.details)
        ? ` (${e.details
            .map((d: { path?: unknown[]; message?: string }) =>
              `${(d.path ?? []).join('.')} ${d.message ?? ''}`.trim(),
            )
            .join('; ')})`
        : '';
      throw new ToolError(`${e.error ?? `Request failed (${res.status})`}${detail}`);
    }
    return res.body as T;
  };
}
export type Call = ReturnType<typeof caller>;
