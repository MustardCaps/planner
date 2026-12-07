import { devStubAuth, MemoryStorage } from '@planner/adapters';
import type { Project } from '@planner/schema';
import { beforeEach, describe, expect, it } from 'vitest';
import example from '../../../../planner.config.example.json' with { type: 'json' };
import { fixedClock } from '../clock.js';
import { parseConfig } from '../config.js';
import { createApi, type Api } from './handler.js';

let api: Api;
let storage: MemoryStorage;
const as = (alias: string) => ({ alias, name: alias, email: `${alias}@example.test`, groups: [] });
const call = (
  alias: string,
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
) => api.handle({ method, path, user: as(alias), body, headers });

beforeEach(() => {
  storage = new MemoryStorage();
  api = createApi({
    config: parseConfig({ ...example, admins: { aliases: ['root'], group: null } }),
    storage,
    clock: fixedClock('2026-12-09'), // a Wednesday
    auth: devStubAuth(async () => null, 'test'),
  });
});

async function newProject(owner = 'olive') {
  const res = await call(owner, 'POST', '/projects', { name: 'Portal', startDate: '2026-12-07' });
  const body = res.body as { project: Project };
  return { project: body.project, etag: res.headers.etag! };
}
const draft = (weekOf: string) => ({
  weekOf,
  draft: true,
  published: false,
  sections: { highlights: 'Shipped it', lowlights: '', asks: '' },
  snapshot: null,
});

describe('weekly status', () => {
  it('publishes a week: a frozen snapshot with the server as author', async () => {
    const { project, etag } = await newProject();
    const saved = await call(
      'olive',
      'PUT',
      `/projects/${project.id}`,
      { weeklyStatus: [draft('2026-12-07')] },
      { 'if-match': etag },
    );
    expect(saved.status).toBe(200);
    const res = await call(
      'olive',
      'POST',
      `/projects/${project.id}/weekly-status/2026-12-07/publish`,
      undefined,
      { 'if-match': saved.headers.etag! },
    );
    expect(res.status).toBe(200);
    const entry = (res.body as { project: Project }).project.weeklyStatus[0]!;
    expect(entry).toMatchObject({ published: true, draft: false });
    expect(entry.snapshot).toMatchObject({
      publishedBy: 'olive',
      sections: { highlights: 'Shipped it' },
      facts: { weekOf: '2026-12-07' },
    });
  });

  it('refuses to publish a week that has no draft, or is not a Monday', async () => {
    const { project, etag } = await newProject();
    const h = { 'if-match': etag };
    const path = (w: string) => `/projects/${project.id}/weekly-status/${w}/publish`;
    expect((await call('olive', 'POST', path('2026-12-07'), undefined, h)).status).toBe(404);
    expect((await call('olive', 'POST', path('2026-12-09'), undefined, h)).status).toBe(400);
  });

  it('does not let a request publish, change or drop a published week', async () => {
    const { project, etag } = await newProject();
    // A client can't publish by sending published: true.
    const forged = await call(
      'olive',
      'PUT',
      `/projects/${project.id}`,
      { weeklyStatus: [{ ...draft('2026-12-07'), published: true }] },
      { 'if-match': etag },
    );
    expect(forged.status).toBe(403);
    expect((forged.body as { error: string }).error).toContain('weeklyStatus');

    const saved = await call(
      'olive',
      'PUT',
      `/projects/${project.id}`,
      { weeklyStatus: [draft('2026-12-07')] },
      { 'if-match': etag },
    );
    const published = await call(
      'olive',
      'POST',
      `/projects/${project.id}/weekly-status/2026-12-07/publish`,
      undefined,
      { 'if-match': saved.headers.etag! },
    );
    const h = { 'if-match': published.headers.etag! };
    const frozen = (published.body as { project: Project }).project.weeklyStatus;
    const edited = [
      { ...frozen[0]!, sections: { highlights: 'Changed', lowlights: '', asks: '' } },
    ];
    expect(
      (await call('olive', 'PUT', `/projects/${project.id}`, { weeklyStatus: edited }, h)).status,
    ).toBe(403);
    expect(
      (await call('olive', 'PUT', `/projects/${project.id}`, { weeklyStatus: [] }, h)).status,
    ).toBe(403);
    // Adding a new draft beside it is fine.
    const both = [frozen[0]!, draft('2026-12-14')];
    expect(
      (await call('olive', 'PUT', `/projects/${project.id}`, { weeklyStatus: both }, h)).status,
    ).toBe(200);
  });

  it('is for editors only', async () => {
    const { project, etag } = await newProject();
    const res = await call(
      'stranger',
      'POST',
      `/projects/${project.id}/weekly-status/2026-12-07/publish`,
      undefined,
      { 'if-match': etag },
    );
    expect(res.status).toBe(403);
  });
});

describe('admin', () => {
  it('keeps the settings and trash routes for admins', async () => {
    for (const [method, path] of [
      ['GET', '/admin/settings'],
      ['GET', '/admin/trash'],
      ['POST', '/admin/reindex'],
      ['POST', '/admin/trash/x/restore'],
    ] as const)
      expect((await call('olive', method, path)).status).toBe(403);
  });

  it('saves settings, and an added admin becomes an admin', async () => {
    const first = await call('root', 'GET', '/admin/settings');
    expect((first.body as { etag: string | null }).etag).toBeNull();
    const saved = await call('root', 'PUT', '/admin/settings', {
      admins: ['olive'],
      health: { redAfterWorkingDays: 3 },
    });
    expect(saved.status).toBe(200);
    const me = await call('olive', 'GET', '/me');
    expect((me.body as { isAdmin: boolean }).isAdmin).toBe(true);
    // A second save needs the current ETag.
    const stale = await call('root', 'PUT', '/admin/settings', {
      admins: [],
      health: { redAfterWorkingDays: 5 },
    });
    expect(stale.status).toBe(409);
    const ok = await call(
      'root',
      'PUT',
      '/admin/settings',
      { admins: [], health: { redAfterWorkingDays: 5 } },
      { 'if-match': `"${(saved.body as { etag: string }).etag}"` },
    );
    expect(ok.status).toBe(200);
  });

  it('rejects an invalid health threshold', async () => {
    const res = await call('root', 'PUT', '/admin/settings', {
      admins: [],
      health: { redAfterWorkingDays: -1 },
    });
    expect(res.status).toBe(400);
  });

  it('lists a deleted project in the trash and restores it with its History', async () => {
    const { project, etag } = await newProject();
    expect(
      (await call('olive', 'DELETE', `/projects/${project.id}`, undefined, { 'if-match': etag }))
        .status,
    ).toBe(204);
    expect((await call('olive', 'GET', `/projects/${project.id}`)).status).toBe(404);

    const trash = await call('root', 'GET', '/admin/trash');
    expect((trash.body as { trash: { id: string; name: string }[] }).trash).toMatchObject([
      { id: project.id, name: 'Portal' },
    ]);
    expect((await call('root', 'POST', `/admin/trash/${project.id}/restore`)).status).toBe(204);

    const back = await call('olive', 'GET', `/projects/${project.id}`);
    expect(back.status).toBe(200);
    expect((back.body as { project: Project }).project).toMatchObject({
      deletedAt: null,
      revision: 3,
    });
    expect(
      ((await call('root', 'GET', '/admin/trash')).body as { trash: unknown[] }).trash,
    ).toEqual([]);
    const history = (await call('olive', 'GET', `/projects/${project.id}/history`)).body as {
      history: { revision: number }[];
    };
    expect(history.history.map((h) => h.revision)).toEqual([1, 2, 3]);
    const list = (await call('olive', 'GET', '/projects')).body as { projects: unknown[] };
    expect(list.projects).toHaveLength(1);
  });

  it('answers 404 when restoring something that is not in the trash', async () => {
    expect((await call('root', 'POST', '/admin/trash/nope/restore')).status).toBe(404);
  });
});
