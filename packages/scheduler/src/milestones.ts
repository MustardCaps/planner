import {
  Temporal,
  toPlainDate,
  type Forecast,
  type PlainDate,
  type Project,
} from '@planner/schema';
import { fmt, unique } from './format.js';
import type { TaskCalc } from './types.js';

type Task = Project['tasks'][number];
const cmp = Temporal.PlainDate.compare;

/**
 * The forecast for a set of tasks (a milestone's linked tasks, or all tasks for the launch):
 * the latest finish. If some task has no forecast the result is "earliest possible" as long as at
 * least one task has a date; if none has a date there is no forecast, and the reason names them.
 */
export function forecastFor(
  tasks: readonly Task[],
  calcs: ReadonlyMap<string, TaskCalc>,
  noTasksReason: string,
): Forecast {
  const linked = tasks.flatMap((t) => {
    const calc = calcs.get(t.id);
    return calc ? [{ task: t, calc }] : [];
  });
  if (linked.length === 0) return { date: null, kind: 'none', reason: noTasksReason };

  const dated = linked.filter((l) => l.calc.out.finish);
  const undated = linked.filter((l) => !l.calc.out.finish);
  const holding = unique([
    ...undated.flatMap((l) => l.calc.waitingOn),
    ...dated.flatMap((l) => l.calc.waitingOn),
  ]);

  if (dated.length === 0) {
    return {
      date: null,
      kind: 'none',
      reason: `no linked task has a forecast: ${holding.join('; ')}`,
    };
  }
  const dates: PlainDate[] = [
    ...dated.map((l) => toPlainDate(l.calc.out.finish!)),
    ...undated.flatMap((l) => (l.calc.after ? [l.calc.after] : [])),
  ];
  const latest = dates.reduce((a, b) => (cmp(a, b) >= 0 ? a : b));
  if (holding.length === 0) return { date: latest.toString(), kind: 'concrete', reason: null };
  return {
    date: latest.toString(),
    kind: 'earliestPossible',
    reason: `depends on a task with no forecast: ${holding.join('; ')}`,
  };
}

/** Names of blocked windows (e.g. a code freeze) that contain a date. */
export function blockedWindowsHit(
  date: string | null,
  windows: readonly { name: string; from: string; to: string }[],
): string[] {
  if (!date) return [];
  return windows
    .filter((w) => date >= w.from && date <= w.to)
    .map(
      (w) => `Forecast lands in the blocked window "${w.name}" (${fmt(w.from)} to ${fmt(w.to)})`,
    );
}
