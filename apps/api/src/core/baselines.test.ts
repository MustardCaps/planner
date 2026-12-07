import { MemoryStorage, noHolidays } from '@planner/adapters';
import { customerPortalPlan } from '@planner/schema';
import { beforeEach, describe, expect, it } from 'vitest';
import { fixedClock } from '../clock.js';
import { HttpError } from '../errors.js';
import { ProjectService } from './projects.js';

const who = (alias: string, isAdmin = false) => ({ alias, isAdmin });
const avery = who('avery');
const blake = who('blake');
const casey = who('casey');
let svc: ProjectService;
let id: string;
let etag: string;

async function status(p: Promise<unknown>): Promise<number> {
  try {
    await p;
    return 200;
  } catch (e) {
    if (e instanceof HttpError) return e.status;
    throw e;
  }
}

beforeEach(async () => {
  svc = new ProjectService(new MemoryStorage(), fixedClock('2026-12-06'), {
    workWeek: [1, 2, 3, 4, 5],
    holidays: noHolidays(),
    key: 'none',
  });
  const created = await svc.create(avery, {
    name: 'Customer Portal',
    startDate: '2026-12-07',
    editors: ['blake'],
    viewers: ['casey'],
  });
  const planned = await svc.savePlan(
    avery,
    created.project.id,
    customerPortalPlan('2026-12-07'),
    created.etag,
  );
  id = created.project.id;
  etag = planned.etag;
});

describe('baselines', () => {
  it('records who set it, when, and the dates from a fresh calculation', async () => {
    const { project } = await svc.setBaseline(blake, id, { label: ' Plan approved ' }, etag);
    const [b] = project.baselines;
    expect(project.baselines).toHaveLength(1);
    expect(b).toMatchObject({ label: 'Plan approved', setBy: 'blake', active: true });
    expect(b!.setAt).toMatch(/Z$/);
    const task = project.tasks.find((t) => t.code === 'CP-1.02')!;
    expect(b!.items[task.id]).toEqual({ start: '2026-12-09', finish: '2026-12-16' });
    expect(b!.items['m-launch']!.finish).toBe(b!.launch);
    expect(b!.launch).not.toBeNull();
  });

  it('shows variance once a task gets longer', async () => {
    const set = await svc.setBaseline(avery, id, { label: 'Plan approved' }, etag);
    expect((await svc.list(avery))[0]!.varianceWd).toBe(0);
    const longer = set.project.tasks.map((t) => (t.code === 'CP-3.02' ? { ...t, loe: 8 } : t));
    await svc.savePlan(avery, id, { tasks: longer }, set.etag);
    expect((await svc.list(avery))[0]!.varianceWd).toBeGreaterThan(0);
    const { computed } = await svc.get(avery, id);
    expect(computed.milestones['m-launch']!.variance).toBeGreaterThan(0);
  });

  it('makes the newest baseline active, and lets you pick another or delete one', async () => {
    const first = await svc.setBaseline(avery, id, { label: 'One' }, etag);
    const second = await svc.setBaseline(avery, id, { label: 'Two' }, first.etag);
    expect(second.project.baselines.map((b) => b.active)).toEqual([false, true]);
    const [one, two] = second.project.baselines;
    const back = await svc.activateBaseline(avery, id, one!.id, second.etag);
    expect(back.project.baselines.map((b) => b.active)).toEqual([true, false]);
    const gone = await svc.deleteBaseline(avery, id, one!.id, back.etag);
    expect(gone.project.baselines.map((b) => b.id)).toEqual([two!.id]);
    expect(await status(svc.deleteBaseline(avery, id, 'nope', gone.etag))).toBe(404);
  });

  it('is for owners, editors and admins; a viewer gets 403', async () => {
    expect(await status(svc.setBaseline(casey, id, { label: 'No' }, etag))).toBe(403);
    expect(await status(svc.setBaseline(who('x', true), id, { label: 'Admin' }, etag))).toBe(200);
  });

  it('needs a label and the current ETag', async () => {
    await expect(svc.setBaseline(avery, id, { label: '  ' }, etag)).rejects.toThrow(); // the handler answers 400
    expect(await status(svc.setBaseline(avery, id, { label: 'Late' }, 'old'))).toBe(409);
  });

  it('is recorded in History and does not let a plan save rewrite baselines', async () => {
    const set = await svc.setBaseline(avery, id, { label: 'Plan approved' }, etag);
    const history = await svc.historyOf(avery, id);
    expect(history.at(-1)!.changes.some((c) => c.path.startsWith('baselines'))).toBe(true);
    expect(await status(svc.savePlan(avery, id, { baselines: [] }, set.etag))).toBe(403);
  });
});
