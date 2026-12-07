import { devStubAuth, MemoryStorage } from '@planner/adapters';
import { customerPortalPlan, demoPeople, type ComputedDoc, type Project } from '@planner/schema';
import { describe, expect, it } from 'vitest';
import example from '../../../../planner.config.example.json' with { type: 'json' };
import { fixedClock } from '../clock.js';
import { parseConfig } from '../config.js';
import { createApi } from '../core/handler.js';
import { keys } from '../keys.js';
import { createBackup } from './backup.js';
import { runExport, runImport, type Deps } from './commands.js';
import { RestoreRefused } from './restore.js';
import { ArchiveError, validateBackup } from './validate.js';
import { readZip, writeZip } from './zip.js';

const TODAY = '2026-12-07';
const NOW = '2026-12-07T10:00:00.000Z';
const as = (alias: string) => ({ alias, name: alias, email: `${alias}@example.test`, groups: [] });

function instance() {
  const storage = new MemoryStorage();
  const api = createApi({
    config: parseConfig({ ...example, admins: { aliases: ['avery'], group: null } }),
    storage,
    clock: fixedClock(TODAY),
    auth: devStubAuth(async () => null, 'test'),
  });
  const call = (
    alias: string,
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ) => api.handle({ method, path, user: as(alias), body, headers });
  const deps: Deps = {
    storage,
    today: () => TODAY,
    now: () => NOW,
    log: () => undefined,
    rebuildDerived: async () => {
      await api.projects.recalculate('all');
      await api.projects.rebuildIndex();
    },
  };
  return { storage, api, call, deps };
}
type Instance = ReturnType<typeof instance>;
const importOptions = (data: Buffer, over: object = {}) => ({
  file: 'backup.zip',
  data,
  share: false,
  force: false,
  drainSeconds: 0,
  sleep: async () => undefined,
  who: 'operator',
  ...over,
});

/** A project with tasks, time off and a baseline, built through the API like a person would. */
async function populate(i: Instance) {
  await i.storage.put(
    keys.people,
    JSON.stringify({ schemaVersion: 1, people: demoPeople }, null, 2),
  );
  const created = await i.call('avery', 'POST', '/projects', {
    name: 'Customer Portal',
    startDate: TODAY,
    editors: ['blake'],
  });
  const id = (created.body as { project: Project }).project.id;
  const planned = await i.call('avery', 'PUT', `/projects/${id}`, customerPortalPlan(TODAY), {
    'if-match': created.headers.etag!,
  });
  const finishOf = async () =>
    ((await i.call('avery', 'GET', `/projects/${id}`)).body as { computed: ComputedDoc }).computed
      .project.launchForecast?.date;
  const before = await finishOf();
  const off = await i.call('blake', 'POST', '/calendar/time-off', {
    type: 'PTO',
    from: '2026-12-14',
    to: '2026-12-25',
    countsAsUnavailable: true,
    note: 'Private note',
  });
  expect(off.status).toBe(201);
  const after = await finishOf();
  const got = await i.call('avery', 'GET', `/projects/${id}`);
  const baseline = await i.call(
    'avery',
    'POST',
    `/projects/${id}/baselines`,
    { label: 'Plan' },
    {
      'if-match': got.headers.etag!,
    },
  );
  expect(planned.status).toBe(200);
  return { id, before, after, etag: baseline.headers.etag! };
}

const snapshotOf = async (i: Instance, id: string) => {
  const res = await i.call('avery', 'GET', `/projects/${id}`);
  const body = res.body as { project: Project; computed: ComputedDoc };
  const history = (await i.call('avery', 'GET', `/projects/${id}/history`)).body as {
    history: unknown[];
  };
  return {
    project: body.project,
    computed: body.computed.project,
    tasks: body.computed.tasks,
    history: history.history,
  };
};

describe('the v1 smoke test: backup and restore give back the same plan', () => {
  it('restores a full backup into an empty store, History included', async () => {
    const a = instance();
    const { id, before, after } = await populate(a);
    expect(after).not.toBe(before); // the time off moved the launch
    const was = await snapshotOf(a, id);
    expect(was.computed.varianceWd).toBe(0);

    const backup = (await runExport(a.deps, {})).data;
    const b = instance();
    await runImport(b.deps, importOptions(backup));

    const now = await snapshotOf(b, id);
    expect(now.project).toEqual(was.project);
    expect(now.computed).toEqual(was.computed);
    expect(now.tasks).toEqual(was.tasks);
    expect(now.history).toEqual(was.history);
    expect(now.history.length).toBeGreaterThanOrEqual(3);
    expect(await b.storage.get(keys.restoreMarker)).toBeNull();
    const list = (await b.call('avery', 'GET', '/projects')).body as { projects: { id: string }[] };
    expect(list.projects.map((p) => p.id)).toEqual([id]);
    // The notes and emails came back too: a full backup is for recovery.
    const cal = await b.call('blake', 'GET', '/calendar');
    expect(JSON.stringify(cal.body)).toContain('Private note');
  });
});

describe('what a full backup holds', () => {
  it('has every document except computed results, previews and the marker', async () => {
    const a = instance();
    await populate(a);
    await a.storage.put('previews/x.json', '{}');
    await a.storage.put(keys.restoreMarker, '{}');
    const names = readZip(await createBackup(a.storage, NOW)).map((e) => e.name);
    expect(names).toContain('planner-backup.json');
    expect(names).toContain(keys.people);
    expect(names).toContain(keys.calendar);
    expect(names.some((n) => n.startsWith('history/'))).toBe(true);
    expect(names).toContain(keys.index);
    expect(names.some((n) => n.startsWith('computed/'))).toBe(false);
    expect(names).not.toContain('previews/x.json');
    expect(names).not.toContain(keys.restoreMarker);
  });
});

describe('restore', () => {
  it('refuses a store that is not empty unless forced, and moves aside what is not in the backup', async () => {
    const a = instance();
    await populate(a);
    const backup = (await runExport(a.deps, {})).data;

    const b = instance();
    await populate(b); // different project ids
    const extra = (await b.storage.list('projects/')).filter((k) => k !== keys.index);
    await expect(runImport(b.deps, importOptions(backup))).rejects.toThrow(RestoreRefused);

    await runImport(b.deps, importOptions(backup, { force: true }));
    const projects = (await b.storage.list('projects/')).filter((k) => k !== keys.index);
    expect(projects).toHaveLength(1);
    const aside = (await b.storage.list('pre-restore/')).filter((k) => k.endsWith(extra[0]!));
    expect(aside).toHaveLength(1); // the extra project is kept, not lost
    expect(await b.storage.get(keys.restoreMarker)).toBeNull();
  });

  it('writes nothing when the backup fails validation', async () => {
    const a = instance();
    await populate(a);
    const entries = readZip(await createBackup(a.storage, NOW));
    const broken = entries.map((e) =>
      e.name.startsWith('projects/') && e.name !== keys.index
        ? { ...e, data: Buffer.from('{"nope":true}') }
        : e,
    );
    const b = instance();
    await expect(runImport(b.deps, importOptions(writeZip(broken)))).rejects.toThrow(ArchiveError);
    expect(await b.storage.list('')).toEqual([]);
  });

  it('names a reference to someone who is not on the team', async () => {
    const a = instance();
    await populate(a);
    const entries = readZip(await createBackup(a.storage, NOW)).map((e) =>
      e.name === keys.people
        ? { ...e, data: Buffer.from(JSON.stringify({ schemaVersion: 1, people: [] })) }
        : e,
    );
    expect(() => validateBackup(entries)).toThrow(/owner "avery" isn't in the people list/);
  });

  it('refuses a zip that is not a backup', () => {
    expect(() => validateBackup([{ name: 'a.txt', data: Buffer.from('x') }])).toThrow(ArchiveError);
  });

  it('leaves the marker if it stops, answers 503 meanwhile, and finishes with --force', async () => {
    const a = instance();
    const { id } = await populate(a);
    const backup = (await runExport(a.deps, {})).data;
    const b = instance();

    let seen = 0;
    const failing: Deps = {
      ...b.deps,
      rebuildDerived: async () => {
        // Part way through: the API refuses everything but the public config.
        expect((await b.call('avery', 'GET', '/projects')).status).toBe(503);
        expect(
          (await b.api.handle({ method: 'GET', path: '/config/public', user: null, headers: {} }))
            .status,
        ).toBe(200);
        seen += 1;
        throw new Error('power cut');
      },
    };
    await expect(runImport(failing, importOptions(backup))).rejects.toThrow('power cut');
    expect(seen).toBe(1);
    expect(await b.storage.get(keys.restoreMarker)).not.toBeNull();
    expect((await b.call('avery', 'GET', `/projects/${id}`)).status).toBe(503);
    // No automatic repair ran: the index is still the backup's, nothing was rebuilt.
    await expect(runImport(b.deps, importOptions(backup))).rejects.toThrow(/--force/);

    await runImport(b.deps, importOptions(backup, { force: true }));
    expect(await b.storage.get(keys.restoreMarker)).toBeNull();
    expect((await b.call('avery', 'GET', `/projects/${id}`)).status).toBe(200);
  });

  it('stops a save that starts while the marker is there', async () => {
    const a = instance();
    const { id, etag } = await populate(a);
    await a.storage.put(keys.restoreMarker, '{}');
    const res = await a.call(
      'avery',
      'PUT',
      `/projects/${id}`,
      { description: 'x' },
      { 'if-match': etag },
    );
    expect(res.status).toBe(503);
  });
});

describe('the shareable export', () => {
  it('has no emails, time-off notes or types, History, trash or settings', async () => {
    const a = instance();
    const { id } = await populate(a);
    await a.storage.put(
      keys.settings,
      JSON.stringify({ schemaVersion: 1, admins: ['secret'], health: { redAfterWorkingDays: 5 } }),
    );
    const { data } = await runExport(a.deps, { projects: [id] });
    const entries = readZip(data);
    const text = entries.map((e) => `${e.name}\n${e.data.toString()}`).join('\n');
    expect(entries.map((e) => e.name).sort()).toEqual(
      ['people.json', 'planner-share.json', `projects/${id}.json`, 'time-off.json'].sort(),
    );
    expect(text).not.toContain('@example.test');
    expect(text).not.toContain('Private note');
    expect(text).not.toContain('PTO');
    expect(text).not.toContain('secret');
    expect(text).toContain('Blake Moreno'); // names and aliases stay
    expect(text).toContain('2026-12-14'); // so do the dates a forecast needs
  });

  it('is added as a new project owned by the importer, overwriting nothing', async () => {
    const a = instance();
    const { id } = await populate(a);
    const { data } = await runExport(a.deps, { projects: [id] });

    const b = instance();
    await b.storage.put(
      keys.people,
      JSON.stringify({
        schemaVersion: 1,
        people: [{ alias: 'zed', name: 'Zed', email: 'zed@example.test' }],
      }),
    );
    const mine = await b.call('zed', 'POST', '/projects', { name: 'Mine', startDate: TODAY });
    await runImport(b.deps, importOptions(data, { share: true, asAlias: 'zed' }));

    const list = (await b.call('zed', 'GET', '/projects')).body as {
      projects: { id: string; name: string; ownerAlias: string }[];
    };
    expect(list.projects.map((p) => p.name).sort()).toEqual(['Customer Portal', 'Mine']);
    const added = list.projects.find((p) => p.name === 'Customer Portal')!;
    expect(added.id).not.toBe(id);
    expect(added.ownerAlias).toBe('zed');
    expect(list.projects.some((p) => p.id === (mine.body as { project: Project }).project.id)).toBe(
      true,
    );
    // The people the plan needs were added, without emails.
    const people = JSON.parse((await b.storage.get(keys.people))!.data) as {
      people: { alias: string; email: string }[];
    };
    expect(people.people.find((p) => p.alias === 'blake')).toMatchObject({ email: '' });
    // Running it again adds another copy: nothing is overwritten.
    await runImport(b.deps, importOptions(data, { share: true, asAlias: 'zed' }));
    expect(
      ((await b.call('zed', 'GET', '/projects')).body as { projects: unknown[] }).projects,
    ).toHaveLength(3);
  });

  it('needs to know who will own the projects', async () => {
    const a = instance();
    const { id } = await populate(a);
    const { data } = await runExport(a.deps, { projects: [id] });
    await expect(runImport(a.deps, importOptions(data, { share: true }))).rejects.toThrow('--as');
    await expect(runExport(a.deps, { projects: [] })).rejects.toThrow('--project');
  });
});
