import { describe, expect, it } from 'vitest';

export interface HostCall {
  method: string;
  /** Full path as the browser sends it, including `/api` and any query string. */
  path: string;
  headers?: Record<string, string>;
  body?: string;
}
export interface HostResult {
  status: number;
  headers: Record<string, string>;
  text: string;
}
export interface HostHarness {
  call(req: HostCall): Promise<HostResult>;
  close?(): Promise<void>;
}

const dev = (alias: string) => ({ authorization: `Bearer dev:${alias}` });
const json = (r: HostResult) => JSON.parse(r.text) as Record<string, unknown>;

/**
 * Every host (built in or a company plug-in) must pass this suite: the same request must get the
 * same answer however the platform delivers it. `make` returns a harness over an API whose storage
 * is empty, using the dev-stub sign-in and a clock fixed at 2026-12-06.
 */
export function hostContract(name: string, make: () => Promise<HostHarness>): void {
  describe(`host contract: ${name}`, () => {
    const withHost = (test: (h: HostHarness) => Promise<void>) => async () => {
      const h = await make();
      try {
        await test(h);
      } finally {
        await h.close?.();
      }
    };

    it(
      'answers public config as JSON, uncached, without signing in',
      withHost(async (h) => {
        const r = await h.call({ method: 'GET', path: '/api/config/public' });
        expect(r.status).toBe(200);
        expect(r.headers['content-type']).toContain('application/json');
        expect(r.headers['cache-control']).toBe('no-store');
        expect(json(r).today).toBe('2026-12-06');
      }),
    );

    it(
      'passes "not signed in" through as 401',
      withHost(async (h) => {
        expect((await h.call({ method: 'GET', path: '/api/projects' })).status).toBe(401);
        const bad = await h.call({
          method: 'GET',
          path: '/api/projects',
          headers: { authorization: 'Bearer nonsense' },
        });
        expect(bad.status).toBe(401);
      }),
    );

    it(
      'delivers the body, the caller and the ETag headers both ways',
      withHost(async (h) => {
        const created = await h.call({
          method: 'POST',
          path: '/api/projects',
          headers: { ...dev('olive'), 'content-type': 'application/json' },
          body: JSON.stringify({ name: 'Portal', startDate: '2026-12-07' }),
        });
        expect(created.status).toBe(201);
        const etag = created.headers.etag!;
        expect(etag).toMatch(/^"/);
        const id = (json(created).project as { id: string }).id;
        const save = (tag: string, description: string) =>
          h.call({
            method: 'PUT',
            path: `/api/projects/${id}`,
            headers: { ...dev('olive'), 'content-type': 'application/json', 'If-Match': tag },
            body: JSON.stringify({ description }),
          });
        expect((await save(etag, 'first')).status).toBe(200);
        expect((await save(etag, 'second')).status).toBe(409);
      }),
    );

    it(
      'ignores the query string when choosing a route',
      withHost(async (h) => {
        const r = await h.call({
          method: 'GET',
          path: '/api/projects?sort=name&x=1',
          headers: dev('olive'),
        });
        expect(r.status).toBe(200);
      }),
    );

    it(
      'rejects a body that is not JSON with 400',
      withHost(async (h) => {
        const r = await h.call({
          method: 'POST',
          path: '/api/projects',
          headers: { ...dev('olive'), 'content-type': 'application/json' },
          body: '{not json',
        });
        expect(r.status).toBe(400);
      }),
    );

    it(
      'answers 404 as JSON for unknown API routes and for paths outside /api',
      withHost(async (h) => {
        const api = await h.call({ method: 'GET', path: '/api/nope', headers: dev('olive') });
        expect(api.status).toBe(404);
        expect(json(api).error).toBeTruthy();
        expect((await h.call({ method: 'GET', path: '/elsewhere' })).status).toBe(404);
      }),
    );
  });
}
