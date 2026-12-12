import { devStubAuth, MemoryStorage } from '@planner/adapters';
import { customerPortalPlan, previewDoc, type HistoryLine } from '@planner/schema';
import { beforeEach, describe, expect, it } from 'vitest';
import example from '../../../../planner.config.example.json' with { type: 'json' };
import { fixedClock } from '../clock.js';
import { parseConfig } from '../config.js';
import { keys } from '../keys.js';
import { createApi, type Api } from './handler.js';

const MONDAY = '2026-12-07';
let api: Api;
let storage: MemoryStorage;
let projectId: string;

const as = (alias: string) => ({ alias, name: alias, email: `${alias}@example.test`, groups: [] });
const http = (alias: string, method: string, path: string, body?: unknown, h = {}) =>
  api.handle({ method, path, user: as(alias), body, headers: h });

/** One MCP request, the way a client sends it over Streamable HTTP. */
async function rpc(alias: string | null, method: string, params?: unknown) {
  return api.mcp!({
    method: 'POST',
    path: '/mcp',
    headers: {
      host: 'planner.example.test',
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...(alias ? { authorization: `Bearer dev:${alias}` } : {}),
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a test reads whatever shape each tool returns
type ToolResult = { isError?: boolean; text: string; data: any };
async function tool(alias: string, name: string, args: Record<string, unknown> = {}) {
  const res = await rpc(alias, 'tools/call', { name, arguments: args });
  expect(res.status).toBe(200);
  const result = JSON.parse(res.body!).result as { isError?: boolean; content: { text: string }[] };
  const text = result.content[0]!.text;
  let data: unknown = text;
  try {
    data = JSON.parse(text);
  } catch {
    /* plain text */
  }
  return { isError: result.isError, text, data } as ToolResult;
}
const history = async () =>
  (
    (await http('avery', 'GET', `/projects/${projectId}/history`)).body as {
      history: HistoryLine[];
    }
  ).history;
const revision = async () =>
  ((await http('avery', 'GET', `/projects/${projectId}`)).body as { project: { revision: number } })
    .project.revision;

beforeEach(async () => {
  storage = new MemoryStorage();
  const config = parseConfig({
    ...example,
    features: { mcp: true, chatbot: false },
    admins: { aliases: ['root'], group: null },
  });
  api = createApi({
    config,
    storage,
    clock: fixedClock(MONDAY),
    auth: devStubAuth(async () => null, 'test'),
  });
  const created = await http('avery', 'POST', '/projects', {
    name: 'Customer Portal',
    startDate: MONDAY,
  });
  projectId = (created.body as { project: { id: string } }).project.id;
  const plan = await http('avery', 'PUT', `/projects/${projectId}`, customerPortalPlan(MONDAY), {
    'if-match': created.headers.etag!.replace(/"/g, ''),
  });
  const etag = plan.headers.etag!.replace(/"/g, '');
  await http(
    'avery',
    'PUT',
    `/projects/${projectId}/sharing`,
    { isPrivate: true, editors: ['blake'], viewers: ['dana'] },
    { 'if-match': etag },
  );
});

describe('the MCP server: sign-in', () => {
  it('is off unless features.mcp is set', () => {
    const off = createApi({
      config: parseConfig(example),
      storage: new MemoryStorage(),
      clock: fixedClock(MONDAY),
      auth: devStubAuth(async () => null, 'test'),
    });
    expect(off.mcp).toBeNull();
  });

  it('answers 401 with a pointer to where to sign in, and publishes the OIDC provider', async () => {
    const res = await rpc(null, 'tools/list');
    expect(res.status).toBe(401);
    expect(res.headers['www-authenticate']).toContain(
      'resource_metadata="https://planner.example.test/.well-known/oauth-protected-resource"',
    );
    const meta = await api.mcp!({
      method: 'GET',
      path: '/.well-known/oauth-protected-resource',
      headers: { host: 'planner.example.test' },
      body: undefined,
    });
    expect(JSON.parse(meta.body!)).toMatchObject({ resource: 'https://planner.example.test/mcp' });
  });

  it('lists the read, write and propose tools, and no delete tool', async () => {
    const names = (
      JSON.parse((await rpc('avery', 'tools/list')).body!).result.tools as { name: string }[]
    ).map((t) => t.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'list_projects',
        'get_project_summary',
        'get_work_plan',
        'get_task',
        'get_milestones',
        'get_resources',
        'get_raid',
        'get_weekly_status',
        'whats_changed',
        'update_task',
        'add_task',
        'add_dependency',
        'add_raid_item',
        'update_raid_item',
        'add_time_off',
        'set_baseline',
        'draft_weekly_status',
        'propose_change',
      ]),
    );
    expect(names.some((n) => n.startsWith('delete'))).toBe(false);
  });
});

describe('reading', () => {
  it('lists projects, and shows a private project only to people on it', async () => {
    const mine = await tool('blake', 'list_projects');
    expect((mine.data as { name: string }[]).map((p) => p.name)).toEqual(['Customer Portal']);
    expect((await tool('casey', 'list_projects')).data).toEqual([]);
    const hidden = await tool('casey', 'get_work_plan', { projectId });
    expect(hidden).toMatchObject({ isError: true, text: 'Project not found' });
  });

  it('answers each read tool from the plan', async () => {
    const summary = (await tool('blake', 'get_project_summary', { projectId })).data;
    expect(summary).toMatchObject({
      name: 'Customer Portal',
      health: expect.stringMatching(/^(green|amber|red)$/),
    });
    const plan = (await tool('blake', 'get_work_plan', { projectId, owner: 'blake' })).data as {
      code: string;
      start: string;
    }[];
    expect(plan.map((t) => t.code)).toEqual(['CP-1.01', 'CP-1.02', 'CP-3.03']);
    const one = (await tool('blake', 'get_task', { projectId, task: 'cp-1.02' })).data as {
      why: string;
      waitsOn: string[];
    };
    expect(one.waitsOn).toEqual(['CP-1.01']);
    expect(one.why).not.toBe('');
    expect(((await tool('blake', 'get_milestones', { projectId })).data as unknown[]).length).toBe(
      2,
    );
    expect(
      ((await tool('blake', 'get_resources', { projectId })).data as { person: string }[]).map(
        (r) => r.person,
      ),
    ).toContain('casey');
    expect((await tool('blake', 'get_raid', { projectId })).data).toEqual([]);
    expect((await tool('blake', 'get_weekly_status', { projectId })).data).toEqual([]);
    expect((await tool('blake', 'get_task', { projectId, task: 'nope' })).isError).toBe(true);
  });

  it('reports what changed since a date, tagged with how', async () => {
    await tool('blake', 'update_task', { projectId, task: 'CP-1.01', status: 'Done' });
    const changes = (await tool('avery', 'whats_changed', { since: MONDAY })).data as {
      via: string;
      by: string;
    }[];
    expect(changes[0]).toMatchObject({ via: 'mcp', by: 'blake' });
    expect((await tool('avery', 'whats_changed', { since: '2027-01-01' })).data).toEqual([]);
  });
});

describe('writing', () => {
  it('updates a task as the signed-in user, tags History via mcp, and says which dates moved and why', async () => {
    const before = await revision();
    const r = await tool('blake', 'update_task', { projectId, task: 'CP-1.01', status: 'Done' });
    expect(r.isError).toBeFalsy();
    expect(r.data.done).toContain('CP-1.01');
    expect(r.data.changes.some((c: { path: string }) => c.path.includes('status'))).toBe(true);
    expect(r.data.datesThatMoved.length).toBeGreaterThan(0);
    expect(r.data.datesThatMoved[0]).toMatchObject({ projectId });
    expect(typeof r.data.datesThatMoved[0].why).toBe('string');
    expect(await revision()).toBe(before + 1);
    expect((await history()).at(-1)).toMatchObject({ by: 'blake', via: 'mcp' });
  });

  it('keeps the browser path tagged ui, however the request is worded', async () => {
    await http('avery', 'POST', '/mutations', {
      mutation: { tool: 'update_task', projectId, task: 'CP-1.01', notes: 'x' },
      via: 'mcp',
    });
    expect((await history()).at(-1)).toMatchObject({ by: 'avery', via: 'ui' });
  });

  it('refuses a viewer, a stranger and a bad reference, and changes nothing', async () => {
    const before = await revision();
    expect(
      await tool('dana', 'update_task', { projectId, task: 'CP-1.01', status: 'Done' }),
    ).toMatchObject({ isError: true, text: expect.stringContaining('permission') });
    expect(
      (await tool('casey', 'update_task', { projectId, task: 'CP-1.01', status: 'Done' })).text,
    ).toBe('Project not found');
    expect(
      (await tool('avery', 'update_task', { projectId, task: 'CP-9.99', status: 'Done' })).text,
    ).toContain('No task');
    expect((await tool('avery', 'update_task', { projectId, task: 'CP-1.01' })).text).toContain(
      'Nothing to change',
    );
    expect(await revision()).toBe(before);
  });

  it('adds tasks and dependencies, and refuses a dependency loop', async () => {
    const added = await tool('avery', 'add_task', {
      projectId,
      name: 'Pen test',
      workstream: 'launch',
      ownerAlias: 'dana',
      loe: 2,
      predecessors: ['CP-3.01'],
    });
    expect(added.isError).toBeFalsy();
    const plan = (await tool('avery', 'get_work_plan', { projectId, workstream: 'Launch' }))
      .data as { code: string; waitsOn: string[] }[];
    expect(plan.find((t) => t.code === 'CP-3.04')?.waitsOn).toEqual(['CP-3.01']);
    expect(
      (
        await tool('avery', 'add_dependency', {
          projectId,
          task: 'CP-3.03',
          predecessor: 'CP-3.04',
        })
      ).isError,
    ).toBeFalsy();
    const loop = await tool('avery', 'add_dependency', {
      projectId,
      task: 'CP-3.01',
      predecessor: 'CP-3.04',
    });
    expect(loop).toMatchObject({ isError: true, text: expect.stringContaining('loop') });
  });

  it('adds and updates RAID items, and drafts a weekly status from the plan', async () => {
    await tool('avery', 'add_raid_item', {
      projectId,
      category: 'risk-issue',
      type: 'Risk',
      description: 'Vendor slips',
      probability: 'High',
      impact: 'High',
    });
    const raid = (await tool('avery', 'get_raid', { projectId })).data as {
      code: string;
      severity: string;
    }[];
    expect(raid).toMatchObject([{ code: 'R-1', severity: 'High' }]);
    await tool('avery', 'update_raid_item', { projectId, raid: 'R-1', status: 'Closed' });
    expect((await tool('avery', 'get_raid', { projectId })).data).toEqual([]);
    expect(
      ((await tool('avery', 'get_raid', { projectId, includeClosed: true })).data as unknown[])
        .length,
    ).toBe(1);
    expect(
      (await tool('avery', 'draft_weekly_status', { projectId, weekOf: '2026-12-07' })).isError,
    ).toBeFalsy();
    const week = (await tool('avery', 'get_weekly_status', { projectId })).data as {
      state: string;
    }[];
    expect(week[0]).toMatchObject({ state: 'draft' });
    expect(
      (await tool('avery', 'draft_weekly_status', { projectId, weekOf: '2026-12-09' })).text,
    ).toContain('Monday');
  });

  it('adds time off for the caller and reports the dates it moved', async () => {
    const r = await tool('blake', 'add_time_off', {
      type: 'PTO',
      from: '2026-12-08',
      to: '2026-12-22',
    });
    expect(r.isError).toBeFalsy();
    expect(r.data.datesThatMoved.length).toBeGreaterThan(0);
    expect(
      (
        await tool('blake', 'add_time_off', {
          alias: 'dana',
          type: 'PTO',
          from: '2026-12-08',
          to: '2026-12-09',
        })
      ).isError,
    ).toBe(true);
  });

  it('asks for confirmation before setting a baseline, then does it', async () => {
    const before = await revision();
    const ask = await tool('avery', 'set_baseline', { projectId, label: 'Plan of record' });
    expect(ask.text).toContain('confirm: true');
    expect(await revision()).toBe(before);
    expect(
      (await tool('avery', 'set_baseline', { projectId, label: 'Plan of record', confirm: true }))
        .isError,
    ).toBeFalsy();
    expect(await revision()).toBe(before + 1);
    expect((await history()).at(-1)).toMatchObject({ via: 'mcp' });
  });
});

describe('propose_change', () => {
  it('previews a change with its moved dates, stores it for 15 minutes, and writes nothing', async () => {
    const before = await revision();
    const mutation = { tool: 'update_task', projectId, task: 'CP-1.01', status: 'Done' };
    const r = await tool('blake', 'propose_change', { mutation });
    expect(r.isError).toBeFalsy();
    expect(r.data.datesThatMoved.length).toBeGreaterThan(0);
    expect(await revision()).toBe(before);
    expect((await history()).at(-1)!.via).toBe('ui');

    const stored = previewDoc.parse(
      JSON.parse((await storage.get(keys.preview(r.data.previewId)))!.data),
    );
    expect(stored).toMatchObject({
      user: 'blake',
      mutation,
      target: { kind: 'project', projectId, revision: before },
    });
    expect(stored.inputs).toMatchObject({
      today: MONDAY,
      projectRevisions: { [projectId]: before },
    });
    expect(stored.createdAt).toBe('2026-12-07T12:00:00Z');
    expect(stored.expiresAt).toBe('2026-12-07T12:15:00Z');
    expect(stored.outcome.moved).toEqual(r.data.datesThatMoved);
  });

  it('previews exactly what the write then does', async () => {
    const mutation = { tool: 'update_task', projectId, task: 'CP-1.01', status: 'Done' };
    const preview = await tool('blake', 'propose_change', { mutation });
    const written = await tool('blake', 'update_task', {
      projectId,
      task: 'CP-1.01',
      status: 'Done',
    });
    expect(written.data.datesThatMoved).toEqual(preview.data.datesThatMoved);
  });

  it('previews time off across the projects the caller can see', async () => {
    const r = await tool('blake', 'propose_change', {
      mutation: { tool: 'add_time_off', type: 'PTO', from: '2026-12-08', to: '2026-12-22' },
    });
    expect(r.data.datesThatMoved.length).toBeGreaterThan(0);
    const stored = previewDoc.parse(
      JSON.parse((await storage.get(keys.preview(r.data.previewId)))!.data),
    );
    expect(stored.target.kind).toBe('calendar');
    expect(Object.keys(stored.inputs.projectRevisions)).toEqual([projectId]);
    const cal = (await http('blake', 'GET', '/calendar')).body as { timeOff: unknown[] };
    expect(cal.timeOff).toEqual([]);
  });

  it('refuses a viewer or a stranger, and an unschedulable change', async () => {
    const m = { tool: 'update_task', projectId, task: 'CP-1.01', status: 'Done' };
    expect((await tool('dana', 'propose_change', { mutation: m })).text).toContain('permission');
    expect((await tool('casey', 'propose_change', { mutation: m })).text).toBe('Project not found');
    const loop = await tool('avery', 'propose_change', {
      mutation: { tool: 'add_dependency', projectId, task: 'CP-1.01', predecessor: 'CP-3.03' },
    });
    expect(loop.text).toContain('loop');
  });

  it('drops previews a day after they expire, the next time one is made', async () => {
    const clock = fixedClock(MONDAY);
    const early = await tool('blake', 'propose_change', {
      mutation: { tool: 'update_task', projectId, task: 'CP-1.01', notes: 'a' },
    });
    expect(await storage.get(keys.preview(early.data.previewId))).not.toBeNull();
    // A fresh API on the same storage, the next day.
    const later = createApi({
      config: parseConfig({ ...example, features: { mcp: true, chatbot: false } }),
      storage,
      clock: { ...clock, now: () => '2026-12-08T13:00:00Z' },
      auth: devStubAuth(async () => null, 'test'),
    });
    await later.handle({
      method: 'POST',
      path: '/previews',
      user: as('blake'),
      headers: {},
      body: { mutation: { tool: 'update_task', projectId, task: 'CP-1.01', notes: 'b' } },
    });
    expect(await storage.get(keys.preview(early.data.previewId))).toBeNull();
  });
});
