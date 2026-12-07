import { Temporal, type PlainDate } from '@planner/schema';
import type { Holiday, HolidayProvider } from './types.js';

/** The nth (1-based) given weekday of a month; n = -1 for the last. dayOfWeek: Monday = 1 ... Sunday = 7. */
function nthWeekday(year: number, month: number, dayOfWeek: number, n: number): PlainDate {
  if (n > 0) {
    const first = Temporal.PlainDate.from({ year, month, day: 1 });
    const offset = (dayOfWeek - first.dayOfWeek + 7) % 7;
    return first.add({ days: offset + (n - 1) * 7 });
  }
  const last = Temporal.PlainDate.from({ year, month, day: 1 })
    .add({ months: 1 })
    .subtract({ days: 1 });
  return last.subtract({ days: (last.dayOfWeek - dayOfWeek + 7) % 7 });
}

/** A holiday on a Saturday is observed the Friday before; on a Sunday, the Monday after. */
function observed(d: PlainDate): PlainDate {
  if (d.dayOfWeek === 6) return d.subtract({ days: 1 });
  if (d.dayOfWeek === 7) return d.add({ days: 1 });
  return d;
}

function nominal(year: number): { date: PlainDate; name: string; fixed: boolean }[] {
  const fixed = (month: number, day: number, name: string) => ({
    date: Temporal.PlainDate.from({ year, month, day }),
    name,
    fixed: true,
  });
  const floating = (month: number, dow: number, n: number, name: string) => ({
    date: nthWeekday(year, month, dow, n),
    name,
    fixed: false,
  });
  return [
    fixed(1, 1, "New Year's Day"),
    floating(1, 1, 3, 'Martin Luther King Jr. Day'),
    floating(2, 1, 3, "Presidents' Day"),
    floating(5, 1, -1, 'Memorial Day'),
    fixed(6, 19, 'Juneteenth'),
    fixed(7, 4, 'Independence Day'),
    floating(9, 1, 1, 'Labor Day'),
    floating(10, 1, 2, 'Columbus Day'),
    fixed(11, 11, 'Veterans Day'),
    floating(11, 4, 4, 'Thanksgiving'),
    fixed(12, 25, 'Christmas Day'),
  ];
}

/** United States federal holidays, with weekend holidays moved to the day they are observed. */
export const usFederalHolidays = (): HolidayProvider => ({
  async holidaysForYear(year) {
    // A holiday nominally in a neighbouring year can be observed in this one (Jan 1 on a Saturday).
    const found: Holiday[] = [];
    for (const y of [year - 1, year, year + 1]) {
      for (const h of nominal(y)) {
        const date = h.fixed ? observed(h.date) : h.date;
        if (date.year === year) found.push({ date: date.toString(), name: h.name });
      }
    }
    return found.sort((a, b) => a.date.localeCompare(b.date));
  },
});
