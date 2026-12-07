import { describe, expect, it } from 'vitest';
import { milestone, run, task } from './testkit.js';

const baseline = (launch: string | null, items: Record<string, string> = {}) => [
  {
    id: 'b1',
    label: 'Kickoff',
    setBy: 'avery',
    setAt: '2026-12-01T10:00:00Z',
    active: true,
    launch,
    items: Object.fromEntries(
      Object.entries(items).map(([k, v]) => [k, { start: null, finish: v }]),
    ),
  },
];

describe('milestone forecast', () => {
  it('is the latest finish among its linked tasks', () => {
    const r = run({
      milestones: [milestone('M1')],
      tasks: [
        task('A', { loe: 2, milestoneIds: ['M1'] }),
        task('B', { loe: 2, milestoneIds: ['M1'], predecessorIds: ['A'] }),
        task('C', { loe: 9 }), // not linked
      ],
    });
    expect(r.milestones.M1).toMatchObject({
      forecast: '2026-12-10',
      kind: 'concrete',
      reason: null,
    });
  });

  it('is none when no tasks are linked', () => {
    const r = run({ milestones: [milestone('M1')] });
    expect(r.milestones.M1).toMatchObject({
      forecast: null,
      kind: 'none',
      reason: 'no linked tasks',
    });
  });

  it('is none, naming the tasks, when no linked task has a date', () => {
    const r = run({
      milestones: [milestone('M1')],
      tasks: [
        task('A', { loe: null, milestoneIds: ['M1'] }),
        task('B', { ownerAlias: null, milestoneIds: ['M1'] }),
      ],
    });
    expect(r.milestones.M1!.kind).toBe('none');
    expect(r.milestones.M1!.reason).toBe(
      'no linked task has a forecast: A has no estimate; B has no owner',
    );
  });

  it('is earliest possible when some linked task has no forecast but another has a date', () => {
    const r = run({
      milestones: [milestone('M1')],
      tasks: [
        task('A', { loe: 1, milestoneIds: ['M1'] }),
        task('B', { loe: null, milestoneIds: ['M1'], predecessorIds: ['A'] }), // earliest start Tue 12/8
      ],
    });
    expect(r.milestones.M1).toMatchObject({
      forecast: '2026-12-08', // the later of A's finish (12/7) and B's earliest start (12/8)
      kind: 'earliestPossible',
      reason: 'depends on a task with no forecast: B has no estimate',
    });
  });

  it('is earliest possible when a linked task is itself earliest possible', () => {
    const r = run({
      milestones: [milestone('M1')],
      tasks: [
        task('A', { loe: null }),
        task('B', { loe: 2, predecessorIds: ['A'], milestoneIds: ['M1'] }),
      ],
    });
    expect(r.milestones.M1).toMatchObject({ forecast: '2026-12-09', kind: 'earliestPossible' });
  });

  it('is concrete once every linked task is Done', () => {
    const r = run({
      milestones: [milestone('M1')],
      tasks: [
        task('A', {
          status: 'Done',
          actualStart: '2026-12-01',
          actualFinish: '2026-12-04',
          milestoneIds: ['M1'],
        }),
      ],
    });
    expect(r.milestones.M1).toMatchObject({ forecast: '2026-12-04', kind: 'concrete' });
  });
});

describe('launch forecast', () => {
  const tasks = [
    task('A', { loe: 2, milestoneIds: ['M1'] }),
    task('B', { loe: 3, predecessorIds: ['A'] }),
  ];

  it('is the chosen launch milestone’s forecast', () => {
    const r = run({ tasks, milestones: [milestone('M1')], launchMilestoneId: 'M1' });
    expect(r.project.launchForecast).toEqual({
      date: '2026-12-08',
      kind: 'concrete',
      reason: null,
    });
  });

  it('otherwise is the latest task finish', () => {
    const r = run({ tasks, milestones: [milestone('M1')] });
    expect(r.project.launchForecast).toEqual({
      date: '2026-12-11',
      kind: 'concrete',
      reason: null,
    });
  });

  it('is none for a project with no tasks', () => {
    expect(run().project.launchForecast).toEqual({
      date: null,
      kind: 'none',
      reason: 'the project has no tasks',
    });
  });

  it('is earliest possible when a task upstream has no forecast, through the chain to the launch', () => {
    const r = run({
      tasks: [
        task('A', { loe: null, milestoneIds: ['M1'] }),
        task('B', { loe: 2, predecessorIds: ['A'], milestoneIds: ['M2'] }),
        task('C', { loe: 1, predecessorIds: ['B'], milestoneIds: ['M2'] }),
      ],
      milestones: [milestone('M1'), milestone('M2')],
      launchMilestoneId: 'M2',
    });
    expect(r.milestones.M1!.kind).toBe('none');
    expect(r.milestones.M2!.kind).toBe('earliestPossible');
    expect(r.project.launchForecast).toMatchObject({
      date: '2026-12-10',
      kind: 'earliestPossible',
    });
  });
});

describe('variance against the baseline', () => {
  const setup = {
    tasks: [task('A', { loe: 6, milestoneIds: ['M1'] })], // finishes Mon 12/14
    milestones: [milestone('M1')],
    launchMilestoneId: 'M1',
  };

  it('counts working days late as positive', () => {
    const r = run({ ...setup, baselines: baseline('2026-12-09', { M1: '2026-12-09' }) });
    expect(r.project.varianceWd).toBe(3); // Thu 10, Fri 11, Mon 14
    expect(r.milestones.M1!.variance).toBe(3);
  });

  it('counts working days early as negative', () => {
    expect(run({ ...setup, baselines: baseline('2026-12-18') }).project.varianceWd).toBe(-4);
  });

  it('skips holidays when counting', () => {
    // A Done task's finish is fixed (Mon 12/14), so only the count between the dates can change.
    const fixed = {
      tasks: [
        task('A', {
          status: 'Done',
          actualStart: '2026-12-01',
          actualFinish: '2026-12-14',
          milestoneIds: ['M1'],
        }),
      ],
      milestones: [milestone('M1')],
      launchMilestoneId: 'M1',
      baselines: baseline('2026-12-09'),
    };
    expect(run(fixed).project.varianceWd).toBe(3); // Thu 10, Fri 11, Mon 14
    expect(run({ ...fixed, holidays: ['2026-12-10'] }).project.varianceWd).toBe(2);
  });

  it('is zero on the baseline date and null with no baseline or no forecast', () => {
    expect(run({ ...setup, baselines: baseline('2026-12-14') }).project.varianceWd).toBe(0);
    expect(run(setup).project.varianceWd).toBeNull();
    expect(
      run({ tasks: [task('A', { loe: null })], baselines: baseline('2026-12-09') }).project
        .varianceWd,
    ).toBeNull();
  });

  it('keeps the number for an earliest-possible forecast; the kind says it is a lower bound', () => {
    const r = run({
      tasks: [task('A', { loe: null }), task('B', { loe: 6, predecessorIds: ['A'] })],
      baselines: baseline('2026-12-09'),
    });
    expect(r.project.launchForecast!.kind).toBe('earliestPossible');
    expect(r.project.varianceWd).toBeGreaterThan(0);
  });
});

describe('blocked windows', () => {
  const windows = [{ name: 'Code freeze', from: '2026-12-10', to: '2026-12-20' }];

  it('warn on a milestone forecast inside the window, and never move the date', () => {
    const r = run({
      tasks: [task('A', { loe: 4, milestoneIds: ['M1'] })],
      milestones: [milestone('M1')],
      blockedWindows: windows,
    });
    expect(r.milestones.M1!.forecast).toBe('2026-12-10');
    expect(r.milestones.M1!.warnings.join()).toContain('Code freeze');
  });

  it('say nothing when the forecast is outside the window', () => {
    const r = run({
      tasks: [task('A', { loe: 1, milestoneIds: ['M1'] })],
      milestones: [milestone('M1')],
      blockedWindows: windows,
    });
    expect(r.milestones.M1!.warnings).toEqual([]);
  });
});
