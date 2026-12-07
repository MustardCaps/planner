import { toPlainDate } from '@planner/schema';
import type { WorkCalendar } from './calendar.js';
import { fmt, percent, plural } from './format.js';
import type { DailyLoad, TaskCalc } from './types.js';
import { EPS } from './walk.js';

/** Total effort per person per day, from every scheduled task. */
export function dailyLoadOf(calcs: Iterable<TaskCalc>): DailyLoad {
  const load: DailyLoad = {};
  for (const c of calcs) {
    if (!c.owner) continue;
    const days = (load[c.owner] ??= {});
    for (const [date, amount] of c.effort) days[date] = (days[date] ?? 0) + amount;
  }
  return load;
}

/**
 * Warns on each task that shares a day with enough other work to exceed its owner's capacity.
 * Within one project only, and warn only: nothing is levelled or moved.
 */
export function warnOverAllocation(
  calcsById: ReadonlyMap<string, TaskCalc>,
  load: DailyLoad,
  capacity: ReadonlyMap<string, number>,
): void {
  for (const calc of calcsById.values()) {
    if (!calc.owner) continue;
    const cap = capacity.get(calc.owner) ?? 0;
    const over = calc.effort
      .map(([date]) => date)
      .filter((date) => (load[calc.owner!]?.[date] ?? 0) > cap + EPS);
    if (over.length === 0) continue;
    const first = over[0]!;
    const last = over[over.length - 1]!;
    calc.out.warnings.push(
      `Over-allocated: ${calc.owner} has more work than their ${percent(cap)} capacity on ${plural(over.length, 'day')} (${fmt(first)}${first === last ? '' : ` to ${fmt(last)}`})`,
    );
  }
}

/**
 * Weekly load for the Resources heatmap: effort scheduled that week ÷ (capacity × their working
 * days that week). Keyed by the Monday that starts the week, as YYYY-MM-DD.
 */
export function weeklyLoad(
  load: DailyLoad,
  cal: WorkCalendar,
  capacity: ReadonlyMap<string, number>,
): Record<string, Record<string, number>> {
  const result: Record<string, Record<string, number>> = {};
  for (const [alias, days] of Object.entries(load)) {
    const cap = capacity.get(alias) ?? 0;
    const effortByWeek = new Map<string, number>();
    for (const [date, amount] of Object.entries(days)) {
      const d = toPlainDate(date);
      const monday = d.subtract({ days: d.dayOfWeek - 1 }).toString();
      effortByWeek.set(monday, (effortByWeek.get(monday) ?? 0) + amount);
    }
    const weeks: Record<string, number> = {};
    for (const [monday, effort] of effortByWeek) {
      const start = toPlainDate(monday);
      const available = cap * cal.workingDaysIn(start, start.add({ days: 6 }), alias);
      weeks[monday] = available > 0 ? effort / available : effort > 0 ? Infinity : 0;
    }
    result[alias] = weeks;
  }
  return result;
}
