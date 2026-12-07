import { describe, expect, it } from 'vitest';
import { CycleError } from './graph.js';
import { inputOf, run, task } from './testkit.js';
import { scheduleTasks } from './schedule.js';

const dates = (r: ReturnType<typeof run>, code: string) => [
  r.tasks[code]!.start,
  r.tasks[code]!.finish,
];

describe('finish dates', () => {
  it('walks the owner’s working days, skipping the weekend', () => {
    const r = run({ tasks: [task('A', { loe: 6 })] });
    expect(dates(r, 'A')).toEqual(['2026-12-07', '2026-12-14']);
    expect(r.tasks.A!.kind).toBe('concrete');
  });

  it('takes twice as long for a half-time owner', () => {
    const r = run({
      tasks: [task('A', { loe: 4 })],
      members: [{ alias: 'avery', capacity: 0.5 }],
    });
    expect(dates(r, 'A')).toEqual(['2026-12-07', '2026-12-16']); // 8 working days
  });

  it('finishes on the day the effort runs out when it is a fraction of a day', () => {
    expect(dates(run({ tasks: [task('A', { loe: 1.5 })] }), 'A')).toEqual([
      '2026-12-07',
      '2026-12-08',
    ]);
  });

  it('skips the owner’s time off in the middle of a task', () => {
    const r = run({
      tasks: [task('A', { loe: 5 })],
      timeOff: [
        { alias: 'avery', from: '2026-12-09', to: '2026-12-10', countsAsUnavailable: true },
      ],
    });
    expect(dates(r, 'A')).toEqual(['2026-12-07', '2026-12-15']);
  });

  it('starts the day after a holiday that falls on the start day', () => {
    const r = run({ tasks: [task('A', { loe: 1 })], holidays: ['2026-12-07'] });
    expect(dates(r, 'A')).toEqual(['2026-12-08', '2026-12-08']);
    expect(r.tasks.A!.why).toContain('Earliest start is Tue 12/8');
  });

  it('follows a work week that is not Monday to Friday', () => {
    const r = run({ tasks: [task('A', { loe: 5 })], workWeek: [0, 1, 2, 3, 4] }); // Sunday to Thursday
    expect(dates(r, 'A')).toEqual(['2026-12-07', '2026-12-13']); // Mon-Thu, then Sun
  });

  it('never starts before today or before the project start', () => {
    expect(dates(run({ tasks: [task('A')], startDate: '2026-12-01' }), 'A')[0]).toBe('2026-12-07');
    expect(dates(run({ tasks: [task('A')], startDate: '2026-12-14' }), 'A')[0]).toBe('2026-12-14');
  });

  it('uses the remaining days, not the estimate, when they differ', () => {
    expect(dates(run({ tasks: [task('A', { loe: 10, remaining: 2 })] }), 'A')[1]).toBe(
      '2026-12-08',
    );
  });
});

describe('dependencies', () => {
  it('starts a task the working day after its predecessor finishes', () => {
    const r = run({
      tasks: [task('A', { loe: 2 }), task('B', { loe: 3, predecessorIds: ['A'] })],
    });
    expect(dates(r, 'A')).toEqual(['2026-12-07', '2026-12-08']);
    expect(dates(r, 'B')).toEqual(['2026-12-09', '2026-12-11']);
    expect(r.tasks.B!.why).toContain('A (latest predecessor) finishes Tue 12/8');
  });

  it('waits for the latest of several predecessors', () => {
    const r = run({
      tasks: [
        task('A', { loe: 1 }),
        task('B', { loe: 4 }),
        task('C', { predecessorIds: ['A', 'B'] }),
      ],
    });
    expect(r.tasks.C!.start).toBe('2026-12-11'); // B (4 days from Mon) finishes Thu 12/10
    expect(r.tasks.C!.why).toContain('B (latest predecessor)');
  });

  it('rolls the start to the next day the owner works', () => {
    const r = run({
      tasks: [task('A', { loe: 5 }), task('B', { predecessorIds: ['A'] })], // A ends Fri 12/11
    });
    expect(dates(r, 'B')[0]).toBe('2026-12-14');
    expect(r.tasks.B!.why).toContain('not a working day');
  });

  it('rejects a loop and names the tasks', () => {
    const tasks = [
      task('A', { predecessorIds: ['C'] }),
      task('B', { predecessorIds: ['A'] }),
      task('C', { predecessorIds: ['B'] }),
    ];
    expect(() => run({ tasks })).toThrow(CycleError);
    expect(() => run({ tasks })).toThrow('A → C → B → A');
  });

  it('is deterministic', () => {
    const setup = { tasks: [task('A', { loe: 3 }), task('B', { predecessorIds: ['A'] })] };
    expect(run(setup)).toEqual(run(setup));
  });
});

describe('pinned dates', () => {
  it('uses a pinned start and warns when it is before a predecessor finishes', () => {
    const r = run({
      tasks: [
        task('A', { loe: 2 }),
        task('B', { loe: 1, predecessorIds: ['A'], start: { mode: 'pinned', date: '2026-12-08' } }),
      ],
    });
    expect(dates(r, 'B')).toEqual(['2026-12-08', '2026-12-08']);
    expect(r.tasks.B!.warnings.join()).toContain('Pinned before a predecessor');
  });

  it('moves a pinned start on a non-working day to the next working day, with a warning', () => {
    const r = run({
      tasks: [task('A', { loe: 1, start: { mode: 'pinned', date: '2026-12-12' } })], // a Saturday
    });
    expect(dates(r, 'A')).toEqual(['2026-12-14', '2026-12-14']);
    expect(r.tasks.A!.warnings.join()).toContain('Pinned start is a non-working day');
  });

  it('keeps a pinned end that is too tight, and warns', () => {
    const r = run({ tasks: [task('A', { loe: 5, end: { mode: 'pinned', date: '2026-12-09' } })] });
    expect(r.tasks.A!.finish).toBe('2026-12-09');
    expect(r.tasks.A!.warnings.join()).toContain('Pinned end is too tight');
  });

  it('keeps a pinned end that fits without a warning', () => {
    const r = run({ tasks: [task('A', { loe: 2, end: { mode: 'pinned', date: '2026-12-10' } })] });
    expect(r.tasks.A!.finish).toBe('2026-12-10');
    expect(r.tasks.A!.warnings).toEqual([]);
  });

  it('keeps a pinned end on a non-working day: it is a deadline', () => {
    const r = run({ tasks: [task('A', { loe: 2, end: { mode: 'pinned', date: '2026-12-12' } })] });
    expect(r.tasks.A!.finish).toBe('2026-12-12');
    expect(r.tasks.A!.warnings).toEqual([]);
  });

  it('ignores a pinned end before the start, with a warning', () => {
    const r = run({
      tasks: [
        task('A', {
          loe: 2,
          start: { mode: 'pinned', date: '2026-12-14' },
          end: { mode: 'pinned', date: '2026-12-10' },
        }),
      ],
    });
    expect(dates(r, 'A')).toEqual(['2026-12-14', '2026-12-15']);
    expect(r.tasks.A!.warnings.join()).toContain('Pinned end is before start');
  });
});

describe('no forecast', () => {
  const reason = (r: ReturnType<typeof run>, code: string) => r.tasks[code]!.reason;

  it('says why when there is no estimate, no owner or no capacity', () => {
    const r = run({
      tasks: [
        task('A', { loe: null }),
        task('B', { ownerAlias: null }),
        task('C', { ownerAlias: 'blake' }),
        task('D', { ownerAlias: 'casey' }),
      ],
      members: [
        { alias: 'avery', capacity: 1 },
        { alias: 'blake', capacity: 0 },
      ],
    });
    expect(reason(r, 'A')).toBe('A has no estimate');
    expect(reason(r, 'B')).toBe('B has no owner');
    expect(reason(r, 'C')).toBe('C has an owner (blake) with no capacity on this project');
    expect(reason(r, 'D')).toBe('D has an owner (casey) who is not on the project');
    for (const c of 'ABCD') {
      expect(r.tasks[c]!.kind).toBe('none');
      expect(r.tasks[c]!.finish).toBeNull();
      expect(r.tasks[c]!.start).toBe('2026-12-07'); // still has an earliest start
      expect(r.tasks[c]!.why).toContain('No forecast');
    }
  });

  it('lists every problem together', () => {
    const r = run({ tasks: [task('A', { loe: null, ownerAlias: null })] });
    expect(reason(r, 'A')).toBe('A has no estimate and has no owner');
  });

  it('gives up on an owner with no working day in five years, and stops', () => {
    const r = run({
      tasks: [task('A', { loe: 3 })],
      timeOff: [
        { alias: 'avery', from: '2000-01-01', to: '2099-12-31', countsAsUnavailable: true },
      ],
    });
    expect(r.tasks.A!.kind).toBe('none');
    expect(r.tasks.A!.reason).toBe("A's owner avery has no working day within 5 years");
  });
});

describe('earliest possible', () => {
  const chain = () =>
    run({
      tasks: [
        task('A', { loe: null }),
        task('B', { loe: 2, predecessorIds: ['A'] }),
        task('C', { loe: 1, predecessorIds: ['B'] }),
        task('D', { loe: null, predecessorIds: ['A'] }),
      ],
    });

  it('propagates through a chain of dependents', () => {
    const r = chain();
    expect(r.tasks.A!.kind).toBe('none');
    expect(r.tasks.B).toMatchObject({
      kind: 'earliestPossible',
      start: '2026-12-08',
      finish: '2026-12-09',
    });
    expect(r.tasks.C).toMatchObject({ kind: 'earliestPossible', finish: '2026-12-10' });
    expect(r.tasks.C!.reason).toBe('depends on a task with no forecast: A has no estimate');
  });

  it('is none, with its own reason, when the dependent lacks an estimate too', () => {
    expect(chain().tasks.D).toMatchObject({ kind: 'none', reason: 'D has no estimate' });
  });

  it('puts the earliest start of the unknown predecessor into the explanation', () => {
    expect(chain().tasks.B!.why).toContain('A (latest predecessor) has no forecast');
  });
});

describe('progress and Done', () => {
  it('schedules only the remaining days of an in-progress task, from today', () => {
    const r = run({
      today: '2026-12-09',
      tasks: [
        task('A', { status: 'In progress', loe: 5, remaining: 2, actualStart: '2026-12-02' }),
      ],
    });
    expect(dates(r, 'A')).toEqual(['2026-12-02', '2026-12-10']);
    expect(r.tasks.A!.why).toContain('Started Wed 12/2');
  });

  it('treats Blocked like In progress', () => {
    const r = run({
      today: '2026-12-09',
      tasks: [task('A', { status: 'Blocked', loe: 5, remaining: 1, actualStart: '2026-12-02' })],
    });
    expect(dates(r, 'A')).toEqual(['2026-12-02', '2026-12-09']);
  });

  it('keeps the actual dates of a Done task and lets dependents start today', () => {
    const r = run({
      tasks: [
        task('A', { status: 'Done', actualStart: '2026-11-30', actualFinish: '2026-12-03' }),
        task('B', { predecessorIds: ['A'] }),
      ],
    });
    expect(dates(r, 'A')).toEqual(['2026-11-30', '2026-12-03']);
    expect(r.tasks.A!.warnings).toEqual([]);
    expect(dates(r, 'B')[0]).toBe('2026-12-07');
  });

  it('warns about a Done task with no actual finish and falls back to the last calculation', () => {
    const r = run({
      tasks: [task('A', { status: 'Done' })],
      previousFinishes: { A: '2026-12-04' },
    });
    expect(r.tasks.A!.finish).toBe('2026-12-04');
    expect(r.tasks.A!.warnings.join()).toContain('no actual finish');
  });

  it('falls back to the actual start, then to today, with no previous calculation', () => {
    const r = run({
      tasks: [
        task('A', { status: 'Done', actualStart: '2026-12-01' }),
        task('B', { status: 'Done' }),
      ],
    });
    expect(r.tasks.A!.finish).toBe('2026-12-01');
    expect(r.tasks.B!.finish).toBe('2026-12-07');
  });
});

describe('over-allocation and load', () => {
  it('warns when overlapping tasks need more than the owner’s capacity', () => {
    const r = run({ tasks: [task('A', { loe: 2 }), task('B', { loe: 2 })] });
    expect(r.tasks.A!.warnings.join()).toContain('Over-allocated');
    expect(r.tasks.B!.warnings.join()).toContain('Over-allocated');
    expect(r.dailyLoad.avery).toEqual({ '2026-12-07': 2, '2026-12-08': 2 });
  });

  it('does not warn for tasks in sequence or for a single half-time task', () => {
    const seq = run({
      tasks: [task('A', { loe: 2 }), task('B', { loe: 2, predecessorIds: ['A'] })],
    });
    expect(seq.tasks.A!.warnings).toEqual([]);
    const half = run({
      tasks: [task('A', { loe: 2 })],
      members: [{ alias: 'avery', capacity: 0.5 }],
    });
    expect(half.tasks.A!.warnings).toEqual([]);
  });

  it('uses only what is left of the estimate on the finish day', () => {
    const r = run({ tasks: [task('A', { loe: 1.25 })] });
    expect(r.dailyLoad.avery).toEqual({ '2026-12-07': 1, '2026-12-08': 0.25 });
  });

  it('exposes the same schedule through scheduleTasks', () => {
    const s = scheduleTasks(inputOf({ tasks: [task('A')] }));
    expect(s.calcs.get('A')?.out.finish).toBe('2026-12-07');
  });
});
