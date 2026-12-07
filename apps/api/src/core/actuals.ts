import type { Project } from '@planner/schema';

type Task = Project['tasks'][number];

/**
 * Records actual dates from status changes, using today's date. People can also correct the dates
 * by hand: a date that was edited in the same save is left as typed.
 * - Leaving Not started sets the actual start if it's empty.
 * - Moving to Done sets the actual finish, and the actual start too if it's empty.
 * - Reopening a Done task clears the actual finish.
 */
export function applyActuals(
  before: readonly Task[],
  after: readonly Task[],
  today: string,
): Task[] {
  const prev = new Map(before.map((t) => [t.id, t]));
  return after.map((t) => {
    const old = prev.get(t.id);
    const oldStatus = old?.status ?? 'Not started';
    if (t.status === oldStatus) return t;
    const finishEdited = t.actualFinish !== (old?.actualFinish ?? null);
    let { actualStart, actualFinish } = t;
    if (oldStatus === 'Not started' && !actualStart) actualStart = today;
    if (t.status === 'Done') {
      actualStart ??= today;
      if (!finishEdited) actualFinish = today;
    } else if (oldStatus === 'Done' && !finishEdited) {
      actualFinish = null;
    }
    return { ...t, actualStart, actualFinish };
  });
}
