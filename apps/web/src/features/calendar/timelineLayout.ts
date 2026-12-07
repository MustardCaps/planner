import { Temporal, toPlainDate, type PlainDate, type TimeOffView } from '@planner/schema';

export const WEEKS = 6;
export const DAYS = WEEKS * 7;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The Monday of the week that contains `date`. */
export const mondayOf = (date: string): PlainDate => {
  const d = toPlainDate(date);
  return d.subtract({ days: d.dayOfWeek - 1 });
};

/** "Dec 7": the label above each week. */
export const weekLabel = (start: PlainDate, week: number): string => {
  const d = start.add({ weeks: week });
  return `${MONTHS[d.month - 1]} ${d.day}`;
};

/** Where a date range sits on the timeline, as percentages of its width. Null when it's off screen. */
export function barFor(
  span: { from: string; to: string },
  start: PlainDate,
  days = DAYS,
): { left: number; width: number } | null {
  const offset = (d: string) => start.until(toPlainDate(d), { largestUnit: 'days' }).days;
  const first = Math.max(0, offset(span.from));
  const last = Math.min(days - 1, offset(span.to));
  if (last < first) return null;
  return { left: (first / days) * 100, width: ((last - first + 1) / days) * 100 };
}

/** What a bar says. People who may not see the details get only whether the person is available. */
export function timeOffLabel(
  t: Pick<TimeOffView, 'type' | 'note' | 'countsAsUnavailable'>,
): string {
  if (t.type) return t.note ? `${t.type}: ${t.note}` : t.type;
  return t.countsAsUnavailable ? 'Unavailable' : 'On call';
}

export const sameDay = (a: PlainDate, b: PlainDate) => Temporal.PlainDate.compare(a, b) === 0;
