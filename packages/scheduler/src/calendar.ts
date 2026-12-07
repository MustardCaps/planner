import { Temporal, type PlainDate } from '@planner/schema';

/** How far ahead we look for a working day before giving up on a person. */
export const HORIZON_YEARS = 5;

export interface CalendarConfig {
  /** Days of the week that are work days: 0 = Sunday, 1 = Monday, ... 6 = Saturday. */
  workWeek: readonly number[];
  /** Company holidays as YYYY-MM-DD. */
  holidays: readonly string[];
  /** Time off; only entries that count as unavailable take a person's days away. */
  timeOff: readonly { alias: string; from: string; to: string; countsAsUnavailable: boolean }[];
}

/** Working-day arithmetic for the team and for each person. Pure: it only reads its config. */
export class WorkCalendar {
  private readonly weekdays: ReadonlySet<number>;
  private readonly holidays: ReadonlySet<string>;
  private readonly off = new Map<string, [string, string][]>();

  constructor(config: CalendarConfig) {
    this.weekdays = new Set(config.workWeek);
    this.holidays = new Set(config.holidays);
    for (const t of config.timeOff) {
      if (!t.countsAsUnavailable) continue;
      const list = this.off.get(t.alias) ?? [];
      list.push([t.from, t.to]);
      this.off.set(t.alias, list);
    }
  }

  /** Is this a working day for the team, or for one person when an alias is given? */
  isWorkingDay(day: PlainDate, alias?: string | null): boolean {
    if (!this.weekdays.has(day.dayOfWeek % 7)) return false; // Temporal: Sunday is 7
    const key = day.toString();
    if (this.holidays.has(key)) return false;
    if (alias) {
      for (const [from, to] of this.off.get(alias) ?? [])
        if (key >= from && key <= to) return false;
    }
    return true;
  }

  /** The first working day on or after `from`, or null if there is none within the horizon. */
  nextWorkingDay(from: PlainDate, alias?: string | null): PlainDate | null {
    const limit = from.add({ years: HORIZON_YEARS });
    for (let d = from; Temporal.PlainDate.compare(d, limit) <= 0; d = d.add({ days: 1 })) {
      if (this.isWorkingDay(d, alias)) return d;
    }
    return null;
  }

  /**
   * Working days (team calendar) from `from` to `to`, not counting `from` itself but counting `to`.
   * Negative when `to` is earlier. Same day is 0.
   */
  workingDaysBetween(from: PlainDate, to: PlainDate): number {
    const cmp = Temporal.PlainDate.compare(from, to);
    if (cmp === 0) return 0;
    const [early, late] = cmp < 0 ? [from, to] : [to, from];
    let n = 0;
    for (
      let d = early.add({ days: 1 });
      Temporal.PlainDate.compare(d, late) <= 0;
      d = d.add({ days: 1 })
    ) {
      if (this.isWorkingDay(d)) n += 1;
    }
    return cmp < 0 ? n : -n;
  }

  /** Working days for one person (or the team) in the inclusive range. */
  workingDaysIn(from: PlainDate, to: PlainDate, alias?: string | null): number {
    let n = 0;
    for (let d = from; Temporal.PlainDate.compare(d, to) <= 0; d = d.add({ days: 1 })) {
      if (this.isWorkingDay(d, alias)) n += 1;
    }
    return n;
  }
}
