import { isMcpPath } from '@planner/mcp';
import type { Api } from '../core/handler.js';

/** What every host (local, container, Lambda, Azure Functions) hands to the API core and gets back. */
export interface HostRequest {
  method: string;
  /** The URL path without the query string, e.g. `/api/projects/abc`. */
  path: string;
  headers: Record<string, string | undefined>;
  /** The raw request body, if any. */
  body: string | undefined;
}
export interface HostResponse {
  status: number;
  headers: Record<string, string>;
  body: string | undefined;
  /** Set instead of `body` when the host asked for live replies and this one has them. */
  stream?: (write: (chunk: string) => void, signal?: AbortSignal) => Promise<void>;
}

export const API_PREFIX = '/api';
export const isApiPath = (path: string): boolean =>
  path === API_PREFIX || path.startsWith(`${API_PREFIX}/`);

/** Paths the hosts hand to the API core: `/api/*`, plus the MCP server's two when it is switched on. */
export const isHandledPath = (api: Api, path: string): boolean =>
  isApiPath(path) || (api.mcp !== null && isMcpPath(path));

const JSON_HEADERS = { 'content-type': 'application/json', 'cache-control': 'no-store' };
const reply = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): HostResponse => ({
  status,
  headers: { ...JSON_HEADERS, ...headers },
  body: body === null || body === undefined ? undefined : JSON.stringify(body),
});

export const notFound = (): HostResponse => reply(404, { error: 'Not found' });

/** Lower-cases header names, which is how the API core reads them. */
export function lowerCaseHeaders(
  entries: Iterable<[string, string | string[] | undefined]>,
): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const [k, v] of entries) out[k.toLowerCase()] = Array.isArray(v) ? v.join(',') : v;
  return out;
}

/**
 * The one place that turns a host's request into an API call: checks the path is under `/api`,
 * parses the JSON body, signs the caller in, and shapes the answer. Hosts only translate formats.
 */
export async function runApi(
  api: Api,
  req: HostRequest,
  { live = false }: { live?: boolean } = {},
): Promise<HostResponse> {
  if (api.mcp && isMcpPath(req.path)) return api.mcp({ ...req, method: req.method.toUpperCase() });
  if (!isApiPath(req.path)) return notFound();
  let body: unknown;
  if (req.body) {
    try {
      body = JSON.parse(req.body);
    } catch {
      return reply(400, { error: 'Body is not valid JSON' });
    }
  }
  const user = await api.authenticate(req.headers).catch(() => null);
  const out = await api.handle({
    method: req.method.toUpperCase(),
    path: req.path.slice(API_PREFIX.length) || '/',
    user,
    body,
    headers: req.headers,
  });
  if (!out.stream) return reply(out.status, out.body, out.headers);

  const events = out.stream;
  const response: HostResponse = {
    status: out.status,
    headers: {
      'content-type': 'application/x-ndjson',
      'cache-control': 'no-store',
      'x-accel-buffering': 'no',
      ...out.headers,
    },
    body: undefined,
  };
  const stream: NonNullable<HostResponse['stream']> = (write, signal) =>
    events((event) => write(`${JSON.stringify(event)}\n`), signal);
  if (live) return { ...response, stream };
  // Hosts that answer in one piece (the function hosts) get the whole reply at the end.
  let whole = '';
  await stream((chunk) => (whole += chunk));
  return { ...response, body: whole };
}
