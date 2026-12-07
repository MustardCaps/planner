import { MemoryStorage, noHolidays, usFederalHolidays } from '@planner/adapters';
import { customerPortalPlan } from '@planner/schema';
import { beforeEach, describe, expect, it } from 'vitest';
import { fixedClock } from '../clock.js';
import { HttpError } from '../errors.js';
import { keys } from '../keys.js';
import { ProjectService } from './projects.js';

const avery = { alias: 'avery', isAdmin: true };
const MONDAY = '2026-12-07';

let storage: MemoryStorage;
let clock: ReturnType<typeof fixedClock>;
let svc: ProjectService;
const make = (holidays = noHolidays(), key = 'none') =>
  new ProjectService(storage, clock, { workWeek: [1, 2, 3, 4, 5], holidays, key });

beforeEach(() => {
  storage = new MemoryStorage();
  clock = fixedClock(MONDAY);
  svc = make();
});

async function seedPortal() {
  const created = await svc.create(avery, { name: 'Customer Portal', startDate: MONDAY });
  return svc.savePlan(avery, created.project.id, customerPortalPlan(MONDAY), created.etag);
}
const cardOf = async () => (await svc.list(avery)).find((c) => c.name === 'Customer Portal')!;

describe('the Customer Portal demo', () => {
  it('shows a launch forecast, health, progress and a reason on its card', async () => {
    await seedPortal();
    const card = await cardOf();
    expect(card.launchForecast).toMatchObject({ kind: 'concrete', reason: null });
    expect(card.launchForecast!.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(card.health).toBe('green');
    expect(card.healthReason).toBe('Green: no health rule fired');
    expect(card.percentComplete).toBeGreaterThan(0);
  });

  it('has its two milestones forecast, with the half-time owner’s task taking twice as long', async () => {
    const { project } = await seedPortal();
    const { computed } = await svc.get(avery, project.id);
    expect(Object.keys(computed.milestones)).toEqual(['m-beta', 'm-launch']);
    expect(computed.milestones['m-launch']!.kind).toBe('concrete');
    const billing = computed.tasks['t-CP-2.03']!; // 5 days at 50% capacity
    expect(billing.start! < billing.finish!).toBe(true);
    expect(billing.why).toContain('50% capacity');
  });

  it('records the Done task’s actual dates from the status change', async () => {
    const { project } = await seedPortal();
    const done = project.tasks.find((t) => t.code === 'CP-1.00')!;
    expect(done).toMatchObject({ status: 'Done', actualStart: MONDAY, actualFinish: MONDAY });
  });
});

describe('recalculation on stale reads', () => {
  it('moving the clock a day without any edit recomputes the next list, and no ETag changes', async () => {
    const { project, etag } = await seedPortal();
    const before = (await cardOf()).launchForecast!.date!;
    const computedBefore = (await svc.get(avery, project.id)).computed;
    expect(computedBefore.asOf.today).toBe(MONDAY);

    clock.set('2026-12-08');
    const after = (await cardOf()).launchForecast!.date!;
    expect(after > before).toBe(true);

    const loaded = await svc.get(avery, project.id);
    expect(loaded.computed.asOf.today).toBe('2026-12-08');
    expect(loaded.etag).toBe(etag); // a recalculation never touches the project file
    expect(loaded.project.revision).toBe(project.revision);
  });

  it('lets an open editor save after a recalculation', async () => {
    const { project, etag } = await seedPortal();
    clock.set('2026-12-08');
    await svc.list(avery); // triggers the recalculation
    await expect(
      svc.savePlan(avery, project.id, { description: 'Edited' }, etag),
    ).resolves.toBeDefined();
  });

  it('recomputes when someone’s time off changes', async () => {
    const { project } = await seedPortal();
    const before = (await svc.get(avery, project.id)).computed.milestones['m-launch']!.forecast!;
    await storage.put(
      keys.calendar,
      JSON.stringify({
        schemaVersion: 1,
        timeOff: [
          {
            id: 'o1',
            alias: 'dana',
            type: 'PTO',
            from: '2026-12-14',
            to: '2026-12-31',
            countsAsUnavailable: true,
            note: '',
          },
        ],
        extraHolidays: [],
        blockedWindows: [],
      }),
    );
    const after = (await svc.get(avery, project.id)).computed.milestones['m-launch']!.forecast!;
    expect(after > before).toBe(true);
  });

  it('uses the holiday provider and the Calendar page’s changes to it', async () => {
    const { project } = await seedPortal();
    const plain = (await svc.get(avery, project.id)).computed.milestones['m-launch']!.forecast!;
    const withHolidays = make(usFederalHolidays(), 'us-federal');
    const later = (await withHolidays.get(avery, project.id)).computed.milestones['m-launch']!
      .forecast!;
    expect(later > plain).toBe(true); // Christmas, New Year's Day and the like
  });

  it('serves a cached result without recomputing when nothing changed', async () => {
    const { project } = await seedPortal();
    await svc.get(avery, project.id);
    const first = (await storage.get(keys.computed(project.id)))!.etag;
    await svc.get(avery, project.id);
    expect((await storage.get(keys.computed(project.id)))!.etag).toBe(first);
  });
});

describe('saving plans', () => {
  it('rejects a loop with a 400 that names the tasks, and saves nothing', async () => {
    const { project, etag } = await seedPortal();
    const tasks = project.tasks.map((t) =>
      t.code === 'CP-1.01' ? { ...t, predecessorIds: ['t-CP-3.03'] } : t,
    );
    const err = await svc.savePlan(avery, project.id, { tasks }, etag).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HttpError);
    expect((err as HttpError).status).toBe(400);
    expect((err as HttpError).message).toContain('CP-1.01');
    expect((await svc.get(avery, project.id)).etag).toBe(etag);
  });

  it('sets the actual start when a task is started, and clears the finish on reopening', async () => {
    const { project, etag } = await seedPortal();
    const start = (code: string, status: 'In progress' | 'Not started') =>
      project.tasks.map((t) => (t.code === code ? { ...t, status } : t));
    const started = await svc.savePlan(
      avery,
      project.id,
      { tasks: start('CP-2.01', 'In progress') },
      etag,
    );
    expect(started.project.tasks.find((t) => t.code === 'CP-2.01')!.actualStart).toBe(MONDAY);

    const reopened = await svc.savePlan(
      avery,
      project.id,
      {
        tasks: started.project.tasks.map((t) =>
          t.code === 'CP-1.00' ? { ...t, status: 'In progress' as const } : t,
        ),
      },
      started.etag,
    );
    expect(reopened.project.tasks.find((t) => t.code === 'CP-1.00')!.actualFinish).toBeNull();
  });

  it('copies the forecast onto the project list entry', async () => {
    await seedPortal();
    const index = JSON.parse((await storage.get(keys.index))!.data);
    expect(index.projects[0]).toMatchObject({
      health: 'green',
      launchForecast: { kind: 'concrete' },
    });
  });
});
