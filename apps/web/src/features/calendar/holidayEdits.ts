import type { HolidayView } from '@planner/schema';

export interface Extra {
  date: string;
  name: string;
  removed: boolean;
}

/** The admins' additions and removals, which is all the server stores. */
export const extrasOf = (holidays: HolidayView[]): Extra[] =>
  holidays
    .filter((h) => h.removed || h.added)
    .map((h) => ({ date: h.date, name: h.name, removed: h.removed }));

const without = (extras: Extra[], date: string) => extras.filter((e) => e.date !== date);

/** Mark a holiday as a working day. */
export const withRemoved = (extras: Extra[], h: Pick<HolidayView, 'date' | 'name'>): Extra[] => [
  ...without(extras, h.date),
  { date: h.date, name: h.name, removed: true },
];

export const withAdded = (extras: Extra[], date: string, name: string): Extra[] => [
  ...without(extras, date),
  { date, name, removed: false },
];

/** Undo a removal, or delete an addition. */
export const withoutExtra = without;
