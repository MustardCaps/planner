import type { AddressInfo } from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { devStubAuth, MemoryStorage } from '@planner/adapters';
import { describe, expect, it } from 'vitest';
import example from '../../../../planner.config.example.json' with { type: 'json' };
import { fixedClock } from '../clock.js';
import { parseConfig } from '../config.js';
import { createApi } from '../core/handler.js';
import { lambdaHost } from './lambda.js';
import { startLocalServer } from './local.js';
import { runApi } from './protocol.js';

const newApi = (mcp: boolean) =>
  createApi({
    config: parseConfig({ ...example, features: { mcp, chatbot: false } }),
    storage: new MemoryStorage(),
    clock: fixedClock('2026-12-06'),
    auth: devStubAuth(async () => null, 'test'),
  });

describe('the MCP server over HTTP', () => {
  it('works with the official MCP client: connects, lists tools and calls one as the signed-in user', async () => {
    const server = await startLocalServer({ api: newApi(true), port: 0 });
    const url = new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`);
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    try {
      await client.connect(
        new StreamableHTTPClientTransport(url, {
          requestInit: { headers: { authorization: 'Bearer dev:avery' } },
        }),
      );
      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name)).toContain('propose_change');
      const propose = tools.find((t) => t.name === 'propose_change')!;
      expect(propose.annotations?.readOnlyHint).toBe(true);
      const result = await client.callTool({ name: 'list_projects', arguments: {} });
      expect(result.isError).toBeFalsy();
      expect(JSON.parse((result.content as { text: string }[])[0]!.text)).toEqual([]);
    } finally {
      await client.close();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('is not served when features.mcp is off', async () => {
    const res = await runApi(newApi(false), {
      method: 'POST',
      path: '/mcp',
      headers: {},
      body: '{}',
    });
    expect(res.status).toBe(404);
  });

  it('answers through the Lambda host too, and rejects a missing token with 401', async () => {
    const handler = lambdaHost(newApi(true));
    const call = (token?: string) =>
      handler({
        requestContext: { http: { method: 'POST', path: '/mcp' } },
        rawPath: '/mcp',
        headers: {
          host: 'abc.lambda-url.example.test',
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
        isBase64Encoded: false,
      } as never);
    expect((await call()).statusCode).toBe(401);
    const ok = await call('dev:avery');
    expect(ok.statusCode).toBe(200);
    expect(JSON.parse(ok.body as string).result.tools.length).toBeGreaterThan(10);
  });
});
