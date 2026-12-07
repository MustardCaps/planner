import { toPlainDate, type Project } from '@planner/schema';
import { weeklyLoad, WorkCalendar, type CalendarConfig } from '@planner/scheduler';
import type { Plan } from '@/features/workplan/useSchedule';

export interface PersonLoad {
  alias: string;
  capacity: number;
  /** Working days they can give this project between today and the launch forecast. */
  availableDays: number;
  /** Days of work left on their open tasks. */
  remainingDays: number;
  /** remainingDays ÷ availableDays; null when there is no window to measure against. */
  allocation: number | null;
  missingEstimates: number;
}

export interface Resources {
  /** First and last day of the window, or null when the launch has no forecast. */
  window: { from: string; to: string } | null;
  people: PersonLoad[];
  /** Mondays that start each week of the window. */
  weeks: string[];
  /** Weekly load per person: effort ÷ available days that week (1 = exactly full). */
  weekly: Record<string, Record<string, number>>;
}

const mondayOf = (iso: string) => {
  const d = toPlainDate(iso);
  return d.subtract({ days: d.dayOfWeek - 1 });
};

/** Per-person capacity, effort and weekly load from today to the launch forecast. */
export function resourcesOf(
  project: Project,
  plan: Plan | null,
  today: string,
  calendar: CalendarConfig,
): Resources {
  const cal = new WorkCalendar(calendar);
  const end = plan?.project.launchForecast?.date ?? null;
  const window = end ? { from: today, to: end < today ? today : end } : null;
  const capacity = new Map(project.members.map((m) => [m.alias, m.capacity]));

  const people = project.members.map((m): PersonLoad => {
    const open = project.tasks.filter((t) => t.ownerAlias === m.alias && t.status !== 'Done');
    const estimated = open.filter((t) => (t.remaining ?? t.loe) !== null);
    const remainingDays = estimated.reduce((sum, t) => sum + (t.remaining ?? t.loe ?? 0), 0);
    const availableDays = window
      ? m.capacity * cal.workingDaysIn(toPlainDate(window.from), toPlainDate(window.to), m.alias)
      : 0;
    return {
      alias: m.alias,
      capacity: m.capacity,
      availableDays,
      remainingDays,
      allocation: window && availableDays > 0 ? remainingDays / availableDays : null,
      missingEstimates: open.length - estimated.length,
    };
  });

  const weeks: string[] = [];
  if (window) {
    const last = mondayOf(window.to);
    for (let w = mondayOf(window.from); w.toString() <= last.toString(); w = w.add({ days: 7 }))
      weeks.push(w.toString());
  }
  const weekly = plan?.dailyLoad ? weeklyLoad(plan.dailyLoad, cal, capacity) : {};
  return { window, people, weeks, weekly };
}
