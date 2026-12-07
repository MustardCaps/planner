import { Temporal, type PlainDate } from '@planner/schema';
import { HORIZON_YEARS, type WorkCalendar } from './calendar.js';

/** Floating-point slack when comparing amounts of effort. */
export const EPS = 1e-9;

export interface Walk {
  finish: PlainDate;
  /** Effort on each working day used: [YYYY-MM-DD, working days]. */
  days: [string, number][];
}

/**
 * Walks forward over a person's working days from `from`, giving the task up to `capacity` each day
 * until `effort` is used up. Null if they have no working day within the horizon, so it always ends.
 * A task with no effort left finishes on the first working day.
 */
export function walkEffort(
  cal: WorkCalendar,
  alias: string | null,
  capacity: number,
  from: PlainDate,
  effort: number,
): Walk | null {
  const limit = from.add({ years: HORIZON_YEARS });
  const days: [string, number][] = [];
  let left = effort;
  for (let d = from; Temporal.PlainDate.compare(d, limit) <= 0; d = d.add({ days: 1 })) {
    if (!cal.isWorkingDay(d, alias)) continue;
    if (left <= EPS) return { finish: d, days };
    const used = Math.min(capacity, left);
    days.push([d.toString(), used]);
    left -= used;
    if (left <= EPS) return { finish: d, days };
  }
  return null;
}
