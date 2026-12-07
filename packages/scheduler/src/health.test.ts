import { describe, expect, it } from 'vitest';
import { weeklyLoad } from './load.js';
import { projectPercentComplete, taskPercentComplete } from './percent.js';
import { scheduleTasks } from './schedule.js';
import { inputOf, milestone, run, task } from './testkit.js';

const raid = (over: Record<string, unknown>) => ({
  id: 'r1',
  code: 'R-1',
  category: 'risk-issue' as const,
  type: 'Risk',
  description: '',
  probability: null,
  impact: null,
  mitigation: '',
  ownerAlias: null,
  trigger: '',
  due: null,
  status: 'Open',
  escalated: false,
  relatedTaskIds: [],
  ...over,
});
const tenDays = [task('A', { loe: 10 })]; // Mon 12/7 to Fri 12/18

describe('health', () => {
  it('is green when nothing fires', () => {
    const r = run({ tasks: tenDays, targetLaunch: '2026-12-18' });
    expect(r.project).toMatchObject({
      health: 'green',
      healthReason: 'Green: no health rule fired',
    });
  });

  it('is red when the launch is more than N working days after target', () => {
    const r = run({ tasks: tenDays, targetLaunch: '2026-12-09' }); // 7 working days late
    expect(r.project.health).toBe('red');
    expect(r.project.healthReason).toContain('7 working days after the target');
  });

  it('is amber when the launch is 1 to N working days late', () => {
    const r = run({ tasks: tenDays, targetLaunch: '2026-12-15' }); // 3 late
    expect(r.project.health).toBe('amber');
    expect(r.project.healthReason).toContain('3 working days after the target');
  });

  it('uses the admin’s N', () => {
    const late = { tasks: tenDays, targetLaunch: '2026-12-09' };
    expect(run({ ...late, health: { redAfterWorkingDays: 10 } }).project.health).toBe('amber');
    expect(run({ ...late, health: { redAfterWorkingDays: 6 } }).project.health).toBe('red');
  });

  it('is red for an overdue P0 task, but not for an overdue P1', () => {
    const overdue = {
      status: 'In progress' as const,
      end: { mode: 'pinned' as const, date: '2026-12-04' },
      actualStart: '2026-12-01',
    };
    const p0 = run({ tasks: [task('A', { priority: 'P0', ...overdue })] });
    expect(p0.project.health).toBe('red');
    expect(p0.project.healthReason).toBe('Red: P0 task A is overdue');
    expect(run({ tasks: [task('A', { priority: 'P1', ...overdue })] }).project.health).not.toBe(
      'red',
    );
  });

  it('is red for an overdue milestone unless its work is done', () => {
    const m = [milestone('M1', { code: 'M-1', target: '2026-12-01' })];
    const open = run({ milestones: m, tasks: [task('A', { milestoneIds: ['M1'] })] });
    expect(open.project.healthReason).toBe('Red: milestone M-1 is overdue');
    const done = run({
      milestones: m,
      tasks: [
        task('A', {
          status: 'Done',
          actualStart: '2026-11-30',
          actualFinish: '2026-11-30',
          milestoneIds: ['M1'],
        }),
      ],
    });
    expect(done.project.health).not.toBe('red');
  });

  it('is red for an open High-severity issue and ignores a closed one', () => {
    const issue = raid({ type: 'Issue', impact: 'High' });
    expect(run({ tasks: tenDays, raid: [issue] }).project.healthReason).toBe(
      'Red: open High-severity issue R-1',
    );
    expect(run({ tasks: tenDays, raid: [{ ...issue, status: 'Closed' }] }).project.health).toBe(
      'green',
    );
  });

  it('is amber for a High-severity risk (probability × impact of 6 or more) but not a Medium one', () => {
    expect(
      run({ tasks: tenDays, raid: [raid({ probability: 'High', impact: 'Medium' })] }).project
        .health,
    ).toBe('amber');
    expect(
      run({ tasks: tenDays, raid: [raid({ probability: 'Medium', impact: 'Medium' })] }).project
        .health,
    ).toBe('green');
  });

  it('is amber when slipping against the baseline, missing estimates, or with no launch forecast', () => {
    const baselines = [
      {
        id: 'b',
        label: 'x',
        setBy: 'avery',
        setAt: '2026-12-01T00:00:00Z',
        active: true,
        launch: '2026-12-10',
        items: {},
      },
    ];
    expect(run({ tasks: tenDays, baselines }).project.healthReason).toContain(
      'slipping 6 working days against the baseline',
    );
    expect(run({ tasks: [...tenDays, task('B', { loe: null })] }).project.healthReason).toBe(
      'Amber: 1 task missing an estimate',
    );
    expect(run().project.healthReason).toBe('Amber: the launch has no forecast');
  });
});

describe('percent complete', () => {
  it('is (LOE − remaining) / LOE, or 100% when Done', () => {
    expect(taskPercentComplete(task('A', { loe: 4, remaining: 1 }))).toBe(0.75);
    expect(taskPercentComplete(task('A', { loe: 4 }))).toBe(0);
    expect(taskPercentComplete(task('A', { loe: 4, remaining: 9 }))).toBe(0); // never negative
    expect(taskPercentComplete(task('A', { status: 'Done', loe: null }))).toBe(1);
    expect(taskPercentComplete(task('A', { loe: null }))).toBeNull();
  });

  it('weights each task by its estimate across the project', () => {
    const tasks = [
      task('A', { loe: 6, remaining: 0 }),
      task('B', { loe: 2 }),
      task('C', { status: 'Done', loe: null }),
    ];
    expect(projectPercentComplete(tasks)).toBe(75);
    expect(projectPercentComplete([task('C', { loe: null })])).toBeNull();
  });
});

describe('weekly load', () => {
  it('is effort scheduled that week ÷ (capacity × working days that week)', () => {
    const members = [{ alias: 'avery', capacity: 0.5 }];
    const s = scheduleTasks(inputOf({ members, tasks: [task('A', { loe: 2 })] }));
    // 4 days at 0.5 = 2 effort, in a week with 5 working days at 0.5 capacity = 2.5
    expect(weeklyLoad(s.load, s.cal, s.capacity)).toEqual({ avery: { '2026-12-07': 0.8 } });
  });

  it('exceeds 100% when tasks overlap, and splits across weeks', () => {
    const s = scheduleTasks(inputOf({ tasks: [task('A', { loe: 6 }), task('B', { loe: 5 })] }));
    const weeks = weeklyLoad(s.load, s.cal, s.capacity).avery!;
    expect(weeks['2026-12-07']).toBe(2); // 10 effort in a 5-day week
    expect(weeks['2026-12-14']).toBeCloseTo(0.2); // the 6th day of A: 1 of 5
  });

  it('accounts for time off in the denominator', () => {
    const timeOff = [
      { alias: 'avery', from: '2026-12-10', to: '2026-12-11', countsAsUnavailable: true },
    ];
    const s = scheduleTasks(inputOf({ timeOff, tasks: [task('A', { loe: 3 })] }));
    expect(weeklyLoad(s.load, s.cal, s.capacity).avery!['2026-12-07']).toBe(1); // 3 of 3 working days
  });
});
