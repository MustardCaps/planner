import { MemoryStorage, noHolidays } from '@planner/adapters';
import { beforeEach, describe, expect, it } from 'vitest';
import { fixedClock } from '../clock.js';
import { HttpError } from '../errors.js';
import { keys } from '../keys.js';
import { ProjectService } from './projects.js';

const who = (alias: string, isAdmin = false) => ({ alias, isAdmin });
const olive = who('olive');
const ed = who('ed');
const vic = who('vic');
const stranger = who('stranger');
const base = { name: 'Customer Portal', startDate: '2026-12-07' };

let storage: MemoryStorage;
let clock: ReturnType<typeof fixedClock>;
let svc: ProjectService;
beforeEach(() => {
  storage = new MemoryStorage();
  clock = fixedClock('2026-12-06');
  svc = new ProjectService(storage, clock, {
    workWeek: [1, 2, 3, 4, 5],
    holidays: noHolidays(),
    key: 'none',
  });
});

async function status(p: Promise<unknown>): Promise<number> {
  try {
    await p;
    return 200;
  } catch (e) {
    if (e instanceof HttpError) return e.status;
    throw e;
  }
}
const indexIds = async () =>
  (JSON.parse((await storage.get(keys.index))!.data).projects as { id: string }[])
    .map((p) => p.id)
    .sort();

describe('create and list', () => {
  it('creates a project owned by the caller, with revision 1 and a History entry', async () => {
    const { project, warnings } = await svc.create(olive, {
      ...base,
      isPrivate: true,
      viewers: ['vic'],
    });
    expect(project.ownerAlias).toBe('olive');
    expect(project.revision).toBe(1);
    expect(project.idPrefix).toBe('CP');
    expect(warnings).toEqual([]);
    const history = await svc.historyOf(olive, project.id);
    expect(history).toHaveLength(1);
    expect(history[0]!.changes[0]!.new).toBe('created');
  });

  it('shows a private project to its viewer but not to an uninvited user', async () => {
    const { project } = await svc.create(olive, { ...base, isPrivate: true, viewers: ['vic'] });
    expect((await svc.list(vic)).map((c) => c.id)).toEqual([project.id]);
    expect(await svc.list(stranger)).toEqual([]);
    expect(await status(svc.get(stranger, project.id))).toBe(404);
  });

  it('shows public projects to everyone and private ones to admins', async () => {
    const pub = await svc.create(olive, { ...base, name: 'Public' });
    const priv = await svc.create(olive, { ...base, name: 'Private', isPrivate: true });
    expect((await svc.list(stranger)).map((c) => c.id)).toEqual([pub.project.id]);
    expect((await svc.list(who('root', true))).map((c) => c.id).sort()).toEqual(
      [pub.project.id, priv.project.id].sort(),
    );
  });

  it('rebuilds a missing index', async () => {
    const { project } = await svc.create(olive, base);
    await storage.delete(keys.index);
    expect((await svc.list(olive)).map((c) => c.id)).toEqual([project.id]);
  });

  it('rebuilds the index on a new day', async () => {
    const { project } = await svc.create(olive, base);
    clock.set('2026-12-07');
    await svc.list(olive);
    expect(JSON.parse((await storage.get(keys.index))!.data).asOf).toBe('2026-12-07');
    expect((await svc.list(olive)).map((c) => c.id)).toEqual([project.id]);
  });
});

describe('concurrent saves', () => {
  it('lands both index entries when two people save different projects at once', async () => {
    const [a, b] = await Promise.all([
      svc.create(olive, { ...base, name: 'A' }),
      svc.create(ed, { ...base, name: 'B' }),
    ]);
    const [ga, gb] = [await svc.get(olive, a.project.id), await svc.get(ed, b.project.id)];
    await Promise.all([
      svc.savePlan(olive, a.project.id, { description: 'a2' }, ga.etag),
      svc.savePlan(ed, b.project.id, { description: 'b2' }, gb.etag),
    ]);
    expect(await indexIds()).toEqual([a.project.id, b.project.id].sort());
  });

  it('gives exactly one 409 when two people save the same project from the same version', async () => {
    const { project, etag } = await svc.create(olive, { ...base, editors: ['ed'] });
    const results = await Promise.all([
      status(svc.savePlan(olive, project.id, { description: 'one' }, etag)),
      status(svc.savePlan(ed, project.id, { description: 'two' }, etag)),
    ]);
    expect(results.sort()).toEqual([200, 409]);
  });

  it('requires If-Match', async () => {
    const { project } = await svc.create(olive, base);
    expect(await status(svc.savePlan(olive, project.id, { description: 'x' }, undefined))).toBe(
      428,
    );
  });
});

describe('interrupted saves', () => {
  it('changes nothing when the commit write fails', async () => {
    const { project, etag } = await svc.create(olive, base);
    storage.failNthWrite(1);
    await expect(svc.savePlan(olive, project.id, { description: 'x' }, etag)).rejects.toThrow(
      'Injected',
    );
    const got = await svc.get(olive, project.id);
    expect(got.etag).toBe(etag);
    expect(got.project.description).toBe('');
  });

  it('succeeds with a warning when History fails after the commit, and repairs it on the next read', async () => {
    const { project, etag } = await svc.create(olive, base);
    storage.failNthWrite(3); // commit=1, calculated dates=2, History=3
    const saved = await svc.savePlan(olive, project.id, { description: 'x' }, etag);
    expect(saved.warnings.join()).toContain('History');
    expect(await svc.historyOf(olive, project.id)).toHaveLength(1); // revision 2 missing
    await svc.get(olive, project.id); // read repairs
    expect((await svc.historyOf(olive, project.id)).map((h) => h.revision)).toEqual([1, 2]);
  });

  it('repairs a stale index entry on the next read', async () => {
    const { project, etag } = await svc.create(olive, base);
    storage.failNthWrite(4); // commit=1, calculated=2, History=3, index=4
    const saved = await svc.savePlan(olive, project.id, { name: 'Renamed' }, etag);
    expect(saved.warnings.join()).toContain('project list');
    const before = JSON.parse((await storage.get(keys.index))!.data).projects[0];
    expect(before.name).toBe('Customer Portal');
    await svc.get(olive, project.id);
    expect(JSON.parse((await storage.get(keys.index))!.data).projects[0].name).toBe('Renamed');
  });

  it('does not duplicate History when a repair runs twice', async () => {
    const { project } = await svc.create(olive, base);
    await svc.get(olive, project.id);
    await svc.get(olive, project.id);
    expect(await svc.historyOf(olive, project.id)).toHaveLength(1);
  });
});

describe('field-level write contract', () => {
  it('rejects a sharing change sent through the plan route, naming the field', async () => {
    const { project, etag } = await svc.create(olive, { ...base, editors: ['ed'] });
    const err = await svc
      .savePlan(ed, project.id, { ...project, isPrivate: true }, etag)
      .catch((e) => e);
    expect(err).toBeInstanceOf(HttpError);
    expect(err.status).toBe(403);
    expect(err.message).toContain('isPrivate');
  });

  it('ignores server-owned fields in the body', async () => {
    const { project, etag } = await svc.create(olive, base);
    const saved = await svc.savePlan(
      olive,
      project.id,
      { description: 'x', revision: 99, id: 'hacked', deletedAt: '2020-01-01T00:00:00Z' },
      etag,
    );
    expect(saved.project.revision).toBe(2);
    expect(saved.project.id).toBe(project.id);
    expect(saved.project.deletedAt).toBeNull();
  });

  it('rejects edits from viewers and strangers', async () => {
    const { project, etag } = await svc.create(olive, { ...base, viewers: ['vic'] });
    expect(await status(svc.savePlan(vic, project.id, { description: 'x' }, etag))).toBe(403);
    expect(await status(svc.savePlan(stranger, project.id, { description: 'x' }, etag))).toBe(403); // public: visible, not editable
  });

  it('records field-level changes in History', async () => {
    const { project, etag } = await svc.create(olive, base);
    await svc.savePlan(olive, project.id, { description: 'hello' }, etag);
    const last = (await svc.historyOf(olive, project.id)).at(-1)!;
    expect(last.changes).toEqual([{ path: 'description', old: '', new: 'hello' }]);
  });

  it('does not bump the revision when nothing changed', async () => {
    const { project, etag } = await svc.create(olive, base);
    const saved = await svc.savePlan(olive, project.id, { description: '' }, etag);
    expect(saved.project.revision).toBe(1);
    expect(saved.etag).toBe(etag);
  });
});

describe('sharing', () => {
  it('lets the owner and admins change sharing, nobody else', async () => {
    const { project, etag } = await svc.create(olive, {
      ...base,
      editors: ['ed'],
      viewers: ['vic'],
    });
    const attempt = { isPrivate: true, editors: ['ed'], viewers: ['vic'] };
    expect(await status(svc.saveSharing(ed, project.id, attempt, etag))).toBe(403);
    expect(await status(svc.saveSharing(vic, project.id, attempt, etag))).toBe(403);
    expect((await svc.get(olive, project.id)).project.isPrivate).toBe(false); // nothing changed
    expect(await status(svc.saveSharing(who('root', true), project.id, attempt, etag))).toBe(200);
  });

  it('transfers ownership and keeps the old owner as an editor', async () => {
    const { project, etag } = await svc.create(olive, base);
    const saved = await svc.saveSharing(
      olive,
      project.id,
      { isPrivate: false, editors: [], viewers: [], ownerAlias: 'ed' },
      etag,
    );
    expect(saved.project.ownerAlias).toBe('ed');
    expect(saved.project.editors).toContain('olive');
  });
});

describe('who sees a card is decided by the project file, not the index', () => {
  async function madePrivate() {
    const { project, etag } = await svc.create(olive, base); // public
    const staleIndex = (await storage.get(keys.index))!.data; // says public
    await svc.saveSharing(olive, project.id, { isPrivate: true, editors: [], viewers: [] }, etag);
    return { id: project.id, staleIndex };
  }

  it('hides the card when the index update after the privacy change fails', async () => {
    const { project, etag } = await svc.create(olive, base);
    storage.failNthWrite(4); // commit=1, calculated=2, History=3, index=4
    await svc.saveSharing(olive, project.id, { isPrivate: true, editors: [], viewers: [] }, etag);
    expect(JSON.parse((await storage.get(keys.index))!.data).projects[0].isPrivate).toBe(false);
    expect(await svc.list(stranger)).toEqual([]);
  });

  it('hides the card after an index rebuild that follows a failed index update', async () => {
    const { project, etag } = await svc.create(olive, base);
    const rebuildThenFail = async () => {
      await svc.rebuildIndex(); // reads the already-private project file
    };
    storage.failNthWrite(4);
    await svc.saveSharing(olive, project.id, { isPrivate: true, editors: [], viewers: [] }, etag);
    await rebuildThenFail();
    expect(await svc.list(stranger)).toEqual([]);
  });

  it('hides the card when the index is restored from an older copy', async () => {
    const { id, staleIndex } = await madePrivate();
    await storage.put(keys.index, staleIndex); // older copy still says public
    expect(JSON.parse(staleIndex).projects[0].isPrivate).toBe(false);
    expect(await svc.list(stranger)).toEqual([]);
    expect((await svc.list(olive)).map((c) => c.id)).toEqual([id]);
  });
});

describe('recalculation', () => {
  it('leaves the project file and its ETag unchanged, so an open editor can still save', async () => {
    const { project, etag } = await svc.create(olive, { ...base, editors: ['ed'] });
    const first = await svc.get(ed, project.id);
    clock.set('2026-12-07'); // a new day
    await storage.put(
      keys.calendar,
      JSON.stringify({ schemaVersion: 1, timeOff: [], extraHolidays: [], blockedWindows: [] }),
    ); // a calendar change
    const reopened = await svc.get(olive, project.id); // someone else opens it: recalculates
    expect(reopened.computed.asOf.today).toBe('2026-12-07');
    expect(reopened.computed.asOf.calendarEtag).not.toBeNull();
    expect(reopened.etag).toBe(etag);
    expect(first.etag).toBe(etag);
    expect(
      await status(svc.savePlan(ed, project.id, { description: 'still works' }, first.etag)),
    ).toBe(200);
  });
});

describe('delete', () => {
  it('moves the project to trash and removes it from the list', async () => {
    const { project, etag } = await svc.create(olive, base);
    expect(await status(svc.remove(ed, project.id, etag))).toBe(403);
    await svc.remove(olive, project.id, etag);
    expect(await storage.get(keys.project(project.id))).toBeNull();
    expect((await storage.get(keys.trash(project.id)))?.data).toContain('deletedAt');
    expect(await svc.list(olive)).toEqual([]);
    expect(await indexIds()).toEqual([]);
  });
});

describe('restore marker', () => {
  it('blocks commits while a restore is in progress', async () => {
    const { project, etag } = await svc.create(olive, base);
    await storage.put(keys.restoreMarker, '{}');
    expect(await status(svc.savePlan(olive, project.id, { description: 'x' }, etag))).toBe(503);
  });
});
