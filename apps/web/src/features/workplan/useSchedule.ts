import { calculate, CycleError, type CalendarConfig, type Calculation } from '@planner/scheduler';
import type { CalendarView, ComputedDoc, Project } from '@planner/schema';
import { useMemo } from 'react';

export type Plan = Pick<Calculation, 'tasks' | 'milestones' | 'project'> & {
  /** Effort per person per day; only present once the browser has calculated the plan itself. */
  dailyLoad?: Calculation['dailyLoad'];
};

export interface ScheduleResult {
  /** Dates for every task and milestone; null until the calendar has loaded. */
  plan: Plan | null;
  /** Set when the plan can't be scheduled (a dependency loop). The last server result is shown. */
  error: string | null;
}

interface Inputs {
  project: Project | undefined;
  calendar: CalendarView | undefined;
  workWeek: readonly number[] | undefined;
  today: string | undefined;
  /** The server's last result: shown while the calendar loads, or if the plan can't be scheduled. */
  server: ComputedDoc | null;
}

/** The working calendar the scheduler needs, from what `GET /calendar` and the settings give us. */
export function calendarConfigOf(
  calendar: CalendarView,
  workWeek: readonly number[],
): CalendarConfig {
  return {
    workWeek,
    holidays: calendar.holidays.filter((h) => !h.removed).map((h) => h.date),
    timeOff: calendar.timeOff.map((t) => ({
      alias: t.alias,
      from: t.from,
      to: t.to,
      countsAsUnavailable: t.countsAsUnavailable,
    })),
  };
}

/**
 * Runs the same scheduler as the server, in the browser, so every edit shows its new dates at once.
 * `useMemo` is deliberate: the schedule is a pure function of these inputs and is too much work to
 * repeat on every render (hover, selection, scrolling).
 */
export function useSchedule({
  project,
  calendar,
  workWeek,
  today,
  server,
}: Inputs): ScheduleResult {
  return useMemo(() => {
    if (!project || !calendar || !workWeek || !today) return { plan: server, error: null };
    try {
      const previousFinishes = Object.fromEntries(
        Object.entries(server?.tasks ?? {}).flatMap(([id, t]) =>
          t.finish ? [[id, t.finish]] : [],
        ),
      );
      const plan = calculate({
        project,
        calendar: {
          ...calendarConfigOf(calendar, workWeek),
          blockedWindows: calendar.blockedWindows,
        },
        today,
        previousFinishes,
      });
      return { plan, error: null };
    } catch (e) {
      if (e instanceof CycleError) return { plan: server, error: e.message };
      throw e;
    }
  }, [project, calendar, workWeek, today, server]);
}
