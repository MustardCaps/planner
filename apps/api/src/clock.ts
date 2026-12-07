import { Temporal } from '@planner/schema';

/** The only place that reads the time. Tests inject a fixed clock. */
export interface Clock {
  /** Today's date in the configured time zone, as YYYY-MM-DD. */
  today(): string;
  /** The current moment as an ISO 8601 UTC string. */
  now(): string;
}

export function systemClock(timeZone: string): Clock {
  return {
    today: () => Temporal.Now.plainDateISO(timeZone).toString(),
    now: () => Temporal.Now.instant().toString(),
  };
}

export function fixedClock(
  today: string,
  now = `${today}T12:00:00Z`,
): Clock & { set(today: string): void } {
  let t = today;
  return {
    today: () => t,
    now: () => (t === today ? now : `${t}T12:00:00Z`),
    set(next: string) {
      t = next;
    },
  };
}
