import { devStubAuth, MemoryStorage } from '@planner/adapters';
import { customerPortalPlan, demoPeople } from '@planner/schema';
import { beforeEach, describe, expect, it } from 'vitest';
import example from '../../../../planner.config.example.json' with { type: 'json' };
import { fixedClock } from '../clock.js';
import { parseConfig } from '../config.js';
import { keys } from '../keys.js';
import { createApi, type Api } from './handler.js';

let api: Api;
let storage: MemoryStorage;
const as = (alias: string) => ({ alias, name: alias, email: `${alias}@example.test`, groups: [] });
const call = (alias: string, method: string, path: string, body?: unknown) =>
  api.handle({ method, path, user: as(alias), body, headers: {} });
type View = {
  timeOff: {
    id: string;
    alias: string;
    type?: string;
    note?: string;
    countsAsUnavailable: boolean;
    from: string;
  }[];
};
const calendarFor = async (alias: string) =>
  (await call(alias, 'GET', '/calendar')).body as View & {
    holidays: { date: string; removed: boolean; added: boolean; name: string }[];
    blockedWindows: unknown[];
  };
const pto = {
  type: 'PTO',
  from: '2026-12-14',
  to: '2026-12-18',
  countsAsUnavailable: true,
  note: 'Dentist, then a long weekend',
};

beforeEach(async () => {
  storage = new MemoryStorage();
  const config = parseConfig({ ...example, admins: { aliases: ['avery'], group: null } });
  api = createApi({
    config,
    storage,
    clock: fixedClock('2026-12-07'),
    auth: devStubAuth(async () => null, 'test'),
  });
  await storage.put(keys.people, JSON.stringify({ schemaVersion: 1, people: demoPeople }));
});

describe('time off', () => {
  it('lets a person add their own time off, and rejects a bad date range', async () => {
    const res = await call('dana', 'POST', '/calendar/time-off', pto);
    expect(res.status).toBe(201);
    expect((res.body as { timeOff: { alias: string } }).timeOff.alias).toBe('dana');
    expect(
      (
        await call('dana', 'POST', '/calendar/time-off', {
          ...pto,
          from: '2026-12-20',
          to: '2026-12-18',
        })
      ).status,
    ).toBe(400);
  });

  it('shows teammates the dates and availability but not the type or note; the person and admins see all', async () => {
    await call('dana', 'POST', '/calendar/time-off', pto);
    const teammate = await call('casey', 'GET', '/calendar');
    expect(JSON.stringify(teammate.body)).not.toContain('Dentist');
    expect(JSON.stringify(teammate.body)).not.toContain('PTO');
    const seen = (teammate.body as View).timeOff[0]!;
    expect(seen).toMatchObject({ alias: 'dana', from: '2026-12-14', countsAsUnavailable: true });
    expect(seen.type).toBeUndefined();
    expect(seen.note).toBeUndefined();

    for (const viewer of ['dana', 'avery']) {
      expect((await calendarFor(viewer)).timeOff[0]).toMatchObject({ type: 'PTO', note: pto.note });
    }
  });

  it('only lets admins add time off for someone else, and only for someone on the team', async () => {
    expect(
      (await call('casey', 'POST', '/calendar/time-off', { ...pto, alias: 'dana' })).status,
    ).toBe(403);
    expect(
      (await call('avery', 'POST', '/calendar/time-off', { ...pto, alias: 'dana' })).status,
    ).toBe(201);
    expect(
      (await call('avery', 'POST', '/calendar/time-off', { ...pto, alias: 'nobody' })).status,
    ).toBe(400);
  });

  it('lets the person or an admin edit and delete an entry, and nobody else', async () => {
    const id = (
      (await call('dana', 'POST', '/calendar/time-off', pto)).body as { timeOff: { id: string } }
    ).timeOff.id;
    const edit = { ...pto, to: '2026-12-21', note: 'Changed' };
    expect((await call('casey', 'PUT', `/calendar/time-off/${id}`, edit)).status).toBe(403);
    expect((await call('casey', 'DELETE', `/calendar/time-off/${id}`)).status).toBe(403);
    expect((await call('dana', 'PUT', `/calendar/time-off/${id}`, edit)).status).toBe(200);
    expect(
      (await call('avery', 'PUT', `/calendar/time-off/${id}`, { ...edit, note: 'Admin fix' }))
        .status,
    ).toBe(200);
    expect((await calendarFor('dana')).timeOff[0]).toMatchObject({
      note: 'Admin fix',
      to: '2026-12-21',
    });
    expect((await call('dana', 'DELETE', `/calendar/time-off/${id}`)).status).toBe(204);
    expect((await calendarFor('dana')).timeOff).toEqual([]);
    expect((await call('dana', 'DELETE', `/calendar/time-off/${id}`)).status).toBe(404);
  });

  it('keeps every entry when many people add time off at the same moment', async () => {
    const aliases = ['avery', 'blake', 'casey', 'dana'];
    await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        call(aliases[i % 4]!, 'POST', '/calendar/time-off', pto),
      ),
    );
    expect((await calendarFor('avery')).timeOff).toHaveLength(12);
  });
});

describe('holidays and blocked windows', () => {
  it('shows the provider’s holidays and applies an admin’s removals and additions', async () => {
    const before = (await calendarFor('dana')).holidays;
    expect(before.find((h) => h.date === '2026-12-25')).toMatchObject({
      removed: false,
      added: false,
    });

    const res = await call('avery', 'PUT', '/calendar/holidays', {
      extraHolidays: [
        { date: '2026-12-25', name: 'Christmas Day', removed: true },
        { date: '2026-12-24', name: 'Company day off', removed: false },
      ],
    });
    expect(res.status).toBe(200);
    const after = (await calendarFor('dana')).holidays;
    expect(after.find((h) => h.date === '2026-12-25')).toMatchObject({ removed: true });
    expect(after.find((h) => h.date === '2026-12-24')).toMatchObject({
      added: true,
      name: 'Company day off',
    });
  });

  it('is admin-only, and rejects a repeated date', async () => {
    const body = { extraHolidays: [{ date: '2026-12-24', name: 'Day off', removed: false }] };
    expect((await call('dana', 'PUT', '/calendar/holidays', body)).status).toBe(403);
    const twice = { extraHolidays: [...body.extraHolidays, ...body.extraHolidays] };
    expect((await call('avery', 'PUT', '/calendar/holidays', twice)).status).toBe(400);
  });

  it('stores blocked windows, admin only, with the dates in order', async () => {
    const win = { id: 'w1', name: 'Code freeze', from: '2026-12-20', to: '2027-01-03', note: '' };
    expect(
      (await call('dana', 'PUT', '/calendar/blocked-windows', { blockedWindows: [win] })).status,
    ).toBe(403);
    expect(
      (
        await call('avery', 'PUT', '/calendar/blocked-windows', {
          blockedWindows: [{ ...win, to: '2026-12-01' }],
        })
      ).status,
    ).toBe(400);
    expect(
      (await call('avery', 'PUT', '/calendar/blocked-windows', { blockedWindows: [win] })).status,
    ).toBe(200);
    expect((await calendarFor('dana')).blockedWindows).toEqual([win]);
  });
});

describe('people', () => {
  const sam = { alias: 'sam', name: 'Sam Ito', email: 'sam@example.test' };

  it('lets anyone add a person, once, with a tidy alias', async () => {
    expect((await call('dana', 'POST', '/people', sam)).status).toBe(201);
    expect((await call('dana', 'POST', '/people', sam)).status).toBe(409);
    expect((await call('dana', 'POST', '/people', { ...sam, alias: 'Not Valid!' })).status).toBe(
      400,
    );
    const list = (await call('casey', 'GET', '/people')).body as { people: { alias: string }[] };
    expect(list.people.map((p) => p.alias)).toContain('sam');
  });

  it('lets a person edit their own name only; admins edit anyone and the email', async () => {
    expect((await call('dana', 'PUT', '/people/dana', { name: 'Dana R.' })).status).toBe(200);
    expect((await call('dana', 'PUT', '/people/dana', { email: 'x@example.test' })).status).toBe(
      403,
    );
    expect((await call('dana', 'PUT', '/people/casey', { name: 'Hacked' })).status).toBe(403);
    expect(
      (await call('avery', 'PUT', '/people/casey', { email: 'new@example.test' })).status,
    ).toBe(200);
    expect((await call('avery', 'PUT', '/people/ghost', { name: 'x' })).status).toBe(404);
  });

  it('lets only admins remove someone', async () => {
    expect((await call('dana', 'DELETE', '/people/casey')).status).toBe(403);
    expect((await call('avery', 'DELETE', '/people/casey')).status).toBe(204);
    const list = (await call('dana', 'GET', '/people')).body as { people: { alias: string }[] };
    expect(list.people.map((p) => p.alias)).not.toContain('casey');
  });

  it('has no directory to search with the manual provider', async () => {
    expect((await call('dana', 'GET', '/people/search?q=sam')).body).toEqual({
      searchable: false,
      results: [],
    });
    expect(
      (
        (await api.handle({ method: 'GET', path: '/config/public', user: null, headers: {} }))
          .body as { directory: unknown }
      ).directory,
    ).toEqual({ searchable: false });
  });
});

describe('recalculating projects after a team change', () => {
  async function portal(owner = 'avery') {
    const actor = { alias: owner, isAdmin: true };
    const created = await api.projects.create(actor, {
      name: 'Customer Portal',
      startDate: '2026-12-07',
    });
    const saved = await api.projects.savePlan(
      actor,
      created.project.id,
      customerPortalPlan('2026-12-07'),
      created.etag,
    );
    return { id: created.project.id, etag: saved.etag, actor };
  }
  const launch = async (actor: { alias: string; isAdmin: boolean }) =>
    (await api.projects.list(actor)).find((c) => c.name === 'Customer Portal')!.launchForecast!
      .date!;

  it('moves the card forecast when a member adds PTO, without touching the project file', async () => {
    const { id, etag, actor } = await portal();
    const before = await launch(actor);
    await call('dana', 'POST', '/calendar/time-off', {
      ...pto,
      from: '2026-12-14',
      to: '2026-12-31',
    });
    // Recalculated right away: the stored result already reflects the new calendar...
    const stored = JSON.parse((await storage.get(keys.computed(id)))!.data);
    expect(stored.asOf.calendarEtag).toBe((await storage.get(keys.calendar))!.etag);
    // ...the card moved, and the project file and its ETag were not touched.
    expect((await launch(actor)) > before).toBe(true);
    expect((await api.projects.get(actor, id)).etag).toBe(etag);
  });

  it('recalculates only projects the person is on, but all of them for holidays', async () => {
    const mine = await portal();
    const other = await api.projects.create(
      { alias: 'avery', isAdmin: true },
      { name: 'Solo', startDate: '2026-12-07' },
    );
    const before = (await storage.get(keys.computed(other.project.id)))!.etag;
    await call('dana', 'POST', '/calendar/time-off', pto);
    expect((await storage.get(keys.computed(other.project.id)))!.etag).toBe(before); // dana isn't on it
    await call('avery', 'PUT', '/calendar/holidays', {
      extraHolidays: [{ date: '2026-12-22', name: 'Day off', removed: false }],
    });
    expect((await storage.get(keys.computed(other.project.id)))!.etag).not.toBe(before);
    expect(mine.id).toBeDefined();
  });

  it('lets an open editor save after someone else’s time off changed the forecast', async () => {
    const { id, etag, actor } = await portal();
    await call('dana', 'POST', '/calendar/time-off', pto);
    await expect(
      api.projects.savePlan(actor, id, { description: 'Still mine' }, etag),
    ).resolves.toBeDefined();
  });

  it('reveals nothing about projects in the response to a team change', async () => {
    await portal();
    const res = await call('dana', 'POST', '/calendar/time-off', pto);
    expect(JSON.stringify(res.body)).not.toMatch(/Customer Portal|project/i);
  });
});
