import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import type { McpBackend } from './backend.js';
import { registerTools } from './register.js';

/** The same shape the API hosts use, so every host can pass its requests straight through. */
export interface McpRequest {
  method: string;
  path: string;
  headers: Record<string, string | undefined>;
  body: string | undefined;
}
export interface McpResponse {
  status: number;
  headers: Record<string, string>;
  body: string | undefined;
}

export const MCP_PATH = '/mcp';
export const METADATA_PATH = '/.well-known/oauth-protected-resource';
export const isMcpPath = (path: string): boolean => path === MCP_PATH || path === METADATA_PATH;

export interface McpOptions {
  backend: McpBackend;
  /** The OIDC issuer clients sign in with, advertised so they can find it. Null for the dev stub. */
  issuer: string | null;
  /** Shown to clients as the server's name. */
  name?: string;
}

const json = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): McpResponse => ({
  status,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  body: JSON.stringify(body),
});

/** `https://host` for the request, from the forwarding headers a proxy or function URL sets. */
function originOf(h: Record<string, string | undefined>): string {
  const host = h['x-forwarded-host'] ?? h.host ?? 'localhost';
  const local = /^(localhost|127\.|\[::1\])/.test(host);
  return `${h['x-forwarded-proto'] ?? (local ? 'http' : 'https')}://${host}`;
}

/**
 * The remote MCP server (Streamable HTTP, stateless, JSON replies). It signs the caller in with the
 * configured auth adapter and runs every tool as that person. Anyone without a valid token gets a
 * 401 that points at the OIDC provider, which is how MCP clients find where to sign in.
 */
export function createMcpHandler({ backend, issuer, name = 'planner' }: McpOptions) {
  return async function handle(req: McpRequest): Promise<McpResponse> {
    const origin = originOf(req.headers);
    if (req.path === METADATA_PATH)
      return req.method === 'GET'
        ? json(200, {
            resource: `${origin}${MCP_PATH}`,
            authorization_servers: issuer ? [issuer] : [],
            bearer_methods_supported: ['header'],
          })
        : json(405, { error: 'Use GET' }, { allow: 'GET' });

    if (req.method !== 'POST') return json(405, { error: 'Use POST' }, { allow: 'POST' });
    const user = await backend.authenticate(req.headers).catch(() => null);
    if (!user)
      return json(
        401,
        { error: 'Sign in required' },
        { 'www-authenticate': `Bearer resource_metadata="${origin}${METADATA_PATH}"` },
      );

    // One server and transport per request: nothing is kept between calls, so any host can run it.
    const server = new McpServer({ name, version: '1.0.0' });
    registerTools(server, backend, user);
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    await server.connect(transport);
    try {
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, v);
      const res = await transport.handleRequest(
        new Request(`${origin}${MCP_PATH}`, { method: 'POST', headers, body: req.body }),
      );
      return {
        status: res.status,
        headers: { 'cache-control': 'no-store', ...Object.fromEntries(res.headers) },
        body: (await res.text()) || undefined,
      };
    } finally {
      await server.close();
    }
  };
}
export type McpHandler = ReturnType<typeof createMcpHandler>;
