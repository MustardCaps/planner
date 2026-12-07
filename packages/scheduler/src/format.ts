import { toPlainDate, type PlainDate } from '@planner/schema';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** "Thu 12/10": the short form used in explanations. */
export function fmt(date: PlainDate | string): string {
  const d = typeof date === 'string' ? toPlainDate(date) : date;
  return `${DAYS[d.dayOfWeek - 1]} ${d.month}/${d.day}`;
}

export const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;
export const percent = (fraction: number): string => `${Math.round(fraction * 100)}%`;
export const unique = <T>(xs: readonly T[]): T[] => [...new Set(xs)];
