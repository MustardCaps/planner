import { z } from 'zod';
import { requireEnv } from './env.js';

type Fetch = typeof fetch;

export class GraphError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'GraphError';
  }
}

export const graphAppOptions = z.object({
  tenantId: z.string().min(1),
  clientId: z.string().min(1),
  /** Name of the env var holding the app registration's client secret. */
  clientSecretEnv: z.string().min(1),
});
export type GraphAppOptions = z.infer<typeof graphAppOptions>;

/** App-only sign-in (client credentials) with the token cached until shortly before it expires. */
export function graphToken(
  o: GraphAppOptions,
  secret: string,
  doFetch: Fetch = fetch,
  now: () => number = Date.now,
): () => Promise<string> {
  let cached: { value: string; expiresAt: number } | undefined;
  return async () => {
    if (cached && cached.expiresAt - 60_000 > now()) return cached.value;
    const res = await doFetch(
      `https://login.microsoftonline.com/${encodeURIComponent(o.tenantId)}/oauth2/v2.0/token`,
      {
        method: 'POST',
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: o.clientId,
          client_secret: secret,
          scope: 'https://graph.microsoft.com/.default',
        }),
      },
    );
    if (!res.ok)
      throw new GraphError(res.status, `Could not get a Microsoft Graph token (${res.status})`);
    const body = (await res.json()) as { access_token: string; expires_in: number };
    cached = { value: body.access_token, expiresAt: now() + body.expires_in * 1000 };
    return cached.value;
  };
}

export const graphSecret = (o: GraphAppOptions, usedFor: string, env = process.env): string =>
  requireEnv(o.clientSecretEnv, usedFor, env);

export interface Graph {
  /** A Graph call. Retries a throttled (429/503) request, honouring Retry-After. Never follows an error. */
  request(path: string, init?: RequestInit): Promise<Response>;
}

export function graphClient(
  token: () => Promise<string>,
  doFetch: Fetch = fetch,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Graph {
  const BASE = 'https://graph.microsoft.com/v1.0';
  return {
    async request(path, init = {}) {
      for (let attempt = 0; ; attempt += 1) {
        const headers = new Headers(init.headers);
        headers.set('authorization', `Bearer ${await token()}`);
        const res = await doFetch(path.startsWith('http') ? path : BASE + path, {
          ...init,
          headers,
        });
        if ((res.status !== 429 && res.status !== 503) || attempt >= 3) return res;
        await sleep(Math.min(Number(res.headers.get('retry-after') ?? 1), 30) * 1000);
      }
    },
  };
}
