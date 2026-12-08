import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { devStubAuth, MemoryStorage } from '@planner/adapters';
import { fixedClock } from '../clock.js';
import { parseConfig } from '../config.js';
import { createApi } from '../core/handler.js';
import example from '../../../../planner.config.example.json' with { type: 'json' };
import { azureFunctionsHost } from './azureFunctions.js';
import { shutDownOnSignal, startContainerServer } from './container.js';
import { hostContract, type HostCall, type HostHarness } from './host.contract.js';
import { lambdaHost } from './lambda.js';
import { startLocalServer } from './local.js';

const newApi = () =>
  createApi({
    config: parseConfig(example),
    storage: new MemoryStorage(),
    clock: fixedClock('2026-12-06'),
    auth: devStubAuth(async () => null, 'test'),
  });

const viaHttp = (start: typeof startLocalServer) => async (): Promise<HostHarness> => {
  const server = await start({ api: newApi(), port: 0 });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    async call(req: HostCall) {
      const res = await fetch(base + req.path, {
        method: req.method,
        headers: req.headers,
        body: req.body,
      });
      return {
        status: res.status,
        headers: Object.fromEntries(res.headers),
        text: await res.text(),
      };
    },
    close: () =>
      new Promise((resolve) => (server.close(() => resolve()), server.closeAllConnections())),
  };
};

hostContract('local', viaHttp(startLocalServer));
hostContract(
  'container',
  viaHttp((o) => startContainerServer(o)),
);

hostContract('aws-lambda', async () => {
  const handler = lambdaHost(newApi());
  return {
    async call(req) {
      const body = req.body ? Buffer.from(req.body).toString('base64') : undefined;
      const out = await handler({
        rawPath: req.path.split('?')[0]!,
        requestContext: { http: { method: req.method } },
        // API Gateway lower-cases header names; a function URL can vary, so mix both.
        headers: Object.fromEntries(
          Object.entries(req.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]),
        ),
        body,
        isBase64Encoded: body !== undefined,
      });
      return { status: out.statusCode, headers: out.headers, text: out.body ?? '' };
    },
  };
});

hostContract('azure-functions', async () => {
  const handler = azureFunctionsHost(newApi());
  return {
    async call(req) {
      const out = await handler(
        new Request(`https://planner.example.test${req.path}`, {
          method: req.method,
          headers: req.headers,
          body: req.body,
        }),
      );
      return { status: out.status, headers: out.headers, text: out.body ?? '' };
    },
  };
});

describe('lambda host details', () => {
  it('accepts a plain (not base64) body', async () => {
    const out = await lambdaHost(newApi())({
      rawPath: '/api/projects',
      requestContext: { http: { method: 'POST' } },
      headers: { authorization: 'Bearer dev:olive', 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Portal', startDate: '2026-12-07' }),
    });
    expect(out.statusCode).toBe(201);
  });
});

describe('container host', () => {
  it('answers /healthz without signing in or touching storage', async () => {
    const server = await startContainerServer({ api: newApi(), port: 0 });
    const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/healthz`);
    expect(await res.json()).toEqual({ status: 'ok' });
    server.closeAllConnections();
    server.close();
  });

  it('stops cleanly on a signal, once', async () => {
    const server = await startLocalServer({ api: newApi(), port: 0 });
    const exits: number[] = [];
    const stop = shutDownOnSignal(server, (code) => void exits.push(code));
    stop('SIGTERM');
    stop('SIGTERM');
    await new Promise((r) => setTimeout(r, 50));
    expect(exits).toEqual([0]);
  });
});

describe('the Dockerfile', () => {
  const text = readFileSync(
    fileURLToPath(new URL('../../../../Dockerfile', import.meta.url)),
    'utf8',
  );
  it('does not run as root', () => {
    const user = [...text.matchAll(/^USER\s+(\S+)/gm)].at(-1)?.[1];
    expect(user).toBeTruthy();
    expect(['root', '0']).not.toContain(user);
  });
  it('has a health check against /healthz', () => {
    expect(text).toMatch(/^HEALTHCHECK[\s\S]*\/healthz/m);
  });
  it('runs in production mode, so the dev sign-in cannot start', () => {
    expect(text).toMatch(/^ENV[^\n]*NODE_ENV=production/m);
  });
});
