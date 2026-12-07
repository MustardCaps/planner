import { MemoryStorage } from '@planner/adapters';
import { beforeEach, describe, expect, it } from 'vitest';
import { devStubAuth } from '@planner/adapters';
import { fixedClock } from '../clock.js';
import { parseConfig } from '../config.js';
import { keys } from '../keys.js';
import { createApi, type Api } from './handler.js';
import example from '../../../../planner.config.example.json' with { type: 'json' };

let api: Api;
let storage: MemoryStorage;
const as = (alias: string) => ({ alias, name: alias, email: `${alias}@example.test`, groups: [] });
const call = (
  alias: string | null,
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
) => api.handle({ method, path, user: alias ? as(alias) : null, body, headers });

beforeEach(() => {
  storage = new MemoryStorage();
  const config = parseConfig({ ...example, admins: { aliases: ['root'], group: null } });
  api = createApi({
    config,
    storage,
    clock: fixedClock('2026-12-06'),
    auth: devStubAuth(async () => null, 'test'),
  });
});

describe('http behaviour', () => {
  it('serves public config without signing in', async () => {
    const res = await call(null, 'GET', '/config/public');
    expect(res.status).toBe(200);
    expect((res.body as { today: string }).today).toBe('2026-12-06');
  });

  it('requires sign-in for everything else', async () => {
    expect((await call(null, 'GET', '/projects')).status).toBe(401);
  });

  it('creates a project, returns its ETag and accepts it on save', async () => {
    const created = await call('olive', 'POST', '/projects', {
      name: 'Portal',
      startDate: '2026-12-07',
    });
    expect(created.status).toBe(201);
    const id = (created.body as { project: { id: string } }).project.id;
    const etag = created.headers.etag!;
    expect(etag).toMatch(/^"/);
    const saved = await call(
      'olive',
      'PUT',
      `/projects/${id}`,
      { description: 'hi' },
      { 'if-match': etag },
    );
    expect(saved.status).toBe(200);
    const stale = await call(
      'olive',
      'PUT',
      `/projects/${id}`,
      { description: 'again' },
      { 'if-match': etag },
    );
    expect(stale.status).toBe(409);
  });

  it('returns 404, not 403, for a private project the caller cannot see', async () => {
    const created = await call('olive', 'POST', '/projects', {
      name: 'Secret',
      startDate: '2026-12-07',
      isPrivate: true,
    });
    const id = (created.body as { project: { id: string } }).project.id;
    expect((await call('stranger', 'GET', `/projects/${id}`)).status).toBe(404);
    expect((await call('stranger', 'GET', `/projects/${id}/history`)).status).toBe(404);
    expect((await call('olive', 'GET', `/projects/${id}`)).status).toBe(200);
  });

  it('returns 400 with details for an invalid body', async () => {
    const res = await call('olive', 'POST', '/projects', { name: '', startDate: 'tomorrow' });
    expect(res.status).toBe(400);
  });

  it('only lets admins rebuild the index', async () => {
    expect((await call('olive', 'POST', '/admin/reindex')).status).toBe(403);
    expect((await call('root', 'POST', '/admin/reindex')).status).toBe(200);
  });

  it('answers 503 on every route except public config while a restore is in progress', async () => {
    await storage.put(keys.restoreMarker, '{}');
    expect((await call('olive', 'GET', '/projects')).status).toBe(503);
    expect((await call(null, 'GET', '/config/public')).status).toBe(200);
  });

  it('sets, activates and deletes baselines over HTTP', async () => {
    const created = await call('olive', 'POST', '/projects', {
      name: 'Portal',
      startDate: '2026-12-07',
    });
    const id = (created.body as { project: { id: string } }).project.id;
    const set = await call(
      'olive',
      'POST',
      `/projects/${id}/baselines`,
      { label: 'Approved' },
      {
        'if-match': created.headers.etag!,
      },
    );
    expect(set.status).toBe(200);
    const bid = (set.body as { project: { baselines: { id: string }[] } }).project.baselines[0]!.id;
    const bad = await call(
      'olive',
      'POST',
      `/projects/${id}/baselines`,
      { label: '' },
      {
        'if-match': set.headers.etag!,
      },
    );
    expect(bad.status).toBe(400);
    const on = await call('olive', 'POST', `/projects/${id}/baselines/${bid}/activate`, undefined, {
      'if-match': set.headers.etag!,
    });
    expect(on.status).toBe(200);
    const gone = await call('olive', 'DELETE', `/projects/${id}/baselines/${bid}`, undefined, {
      'if-match': on.headers.etag ?? set.headers.etag!,
    });
    expect(gone.status).toBe(200);
    expect((gone.body as { project: { baselines: unknown[] } }).project.baselines).toEqual([]);
  });

  it('returns 404 for unknown routes', async () => {
    expect((await call('olive', 'GET', '/nope')).status).toBe(404);
  });
});

describe('dev-stub auth', () => {
  it('reads the alias from a dev bearer token', async () => {
    const auth = devStubAuth(
      async (a) => ({ name: `Name ${a}`, email: `${a}@example.test` }),
      'test',
    );
    expect((await auth.getUser({ authorization: 'Bearer dev:olive' }))?.name).toBe('Name olive');
    expect(await auth.getUser({})).toBeNull();
  });

  it('refuses to run in production', () => {
    expect(() => devStubAuth(async () => null, 'production')).toThrow('NODE_ENV=production');
  });
});

describe('public auth config', () => {
  it('tells the browser which sign-in to use, and never leaks anything but public settings', async () => {
    const config = parseConfig({
      ...example,
      auth: {
        adapter: 'oidc',
        options: { issuer: 'http://idp.example.test', audience: 'api', clientId: 'web' },
      },
    });
    const oidcApi = createApi({
      config,
      storage,
      clock: fixedClock('2026-12-06'),
      auth: devStubAuth(async () => null, 'test'),
    });
    const res = await oidcApi.handle({
      method: 'GET',
      path: '/config/public',
      user: null,
      headers: {},
    });
    expect((res.body as { auth: unknown }).auth).toEqual({
      adapter: 'oidc',
      authority: 'http://idp.example.test',
      clientId: 'web',
      scope: 'openid profile email',
    });
  });
});
