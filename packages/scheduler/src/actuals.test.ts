import { describe, expect, it } from 'vitest';
import type { Project } from '@planner/schema';
import { applyActuals } from './actuals.js';

type Task = Project['tasks'][number];
const task = (over: Partial<Task> = {}): Task => ({
  id: 't1',
  code: 'X-1.01',
  name: 'T',
  workstreamId: 'w',
  priority: null,
  status: 'Not started',
  ownerAlias: 'avery',
  alsoInvolved: [],
  milestoneIds: [],
  loe: 2,
  remaining: null,
  predecessorIds: [],
  start: { mode: 'auto', date: null },
  end: { mode: 'auto', date: null },
  actualStart: null,
  actualFinish: null,
  notes: '',
  ...over,
});
const TODAY = '2026-12-07';
const apply = (before: Task, after: Task) => applyActuals([before], [after], TODAY)[0]!;

describe('applyActuals', () => {
  it('sets the actual start when a task leaves Not started', () => {
    expect(apply(task(), task({ status: 'In progress' }))).toMatchObject({
      actualStart: TODAY,
      actualFinish: null,
    });
  });

  it('keeps an actual start that is already there', () => {
    const t = apply(
      task({ actualStart: '2026-12-01' }),
      task({ status: 'Blocked', actualStart: '2026-12-01' }),
    );
    expect(t.actualStart).toBe('2026-12-01');
  });

  it('sets the actual finish, and the start if empty, when moving to Done', () => {
    expect(apply(task(), task({ status: 'Done' }))).toMatchObject({
      actualStart: TODAY,
      actualFinish: TODAY,
    });
    const started = task({ status: 'In progress', actualStart: '2026-12-02' });
    expect(apply(started, { ...started, status: 'Done' })).toMatchObject({
      actualStart: '2026-12-02',
      actualFinish: TODAY,
    });
  });

  it('clears the actual finish when a Done task is reopened', () => {
    const done = task({ status: 'Done', actualStart: '2026-12-01', actualFinish: '2026-12-04' });
    expect(apply(done, { ...done, status: 'In progress' })).toMatchObject({
      actualStart: '2026-12-01',
      actualFinish: null,
    });
  });

  it('leaves a date alone when it was edited in the same save', () => {
    const started = task({ status: 'In progress', actualStart: '2026-12-02' });
    const t = apply(started, { ...started, status: 'Done', actualFinish: '2026-12-04' });
    expect(t.actualFinish).toBe('2026-12-04');
  });

  it('does nothing when the status did not change, and treats a new task as Not started', () => {
    const t = task({ status: 'In progress', actualStart: '2026-12-02' });
    expect(apply(t, { ...t, name: 'Renamed' })).toEqual({ ...t, name: 'Renamed' });
    expect(applyActuals([], [task({ status: 'In progress' })], TODAY)[0]!.actualStart).toBe(TODAY);
  });
});
