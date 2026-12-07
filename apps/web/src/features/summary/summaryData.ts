import { isOpen, severityOf, WorkCalendar, type CalendarConfig } from '@planner/scheduler';
import { toPlainDate, type Project } from '@planner/schema';
import type { Plan } from '@/features/workplan/useSchedule';

export interface Slip {
  code: string;
  name: string;
  /** Working days later than the active baseline said. */
  days: number;
}

/** Tasks forecast to finish later than the active baseline said, worst first. */
export function slipsSince(project: Project, plan: Plan | null, calendar: CalendarConfig): Slip[] {
  const baseline = project.baselines.find((b) => b.active);
  if (!baseline || !plan) return [];
  const cal = new WorkCalendar(calendar);
  return project.tasks
    .flatMap((t): Slip[] => {
      const was = baseline.items[t.id]?.finish;
      const now = plan.tasks[t.id]?.finish;
      if (t.status === 'Done' || !was || !now || now <= was) return [];
      return [
        {
          code: t.code,
          name: t.name,
          days: cal.workingDaysBetween(toPlainDate(was), toPlainDate(now)),
        },
      ];
    })
    .sort((a, b) => b.days - a.days);
}

const RANK = { High: 3, Medium: 2, Low: 1 } as const;

/** Open risks and issues, most severe first. */
export function topRisks(project: Project, limit = 5) {
  return project.raid
    .flatMap((r) => {
      const severity = severityOf(r);
      return severity && isOpen(r) ? [{ item: r, severity }] : [];
    })
    .sort((a, b) => RANK[b.severity] - RANK[a.severity])
    .slice(0, limit);
}

/** Tasks the scheduler has something to say about. */
export function tasksWithWarnings(project: Project, plan: Plan | null) {
  return project.tasks.flatMap((t) => {
    const warnings = plan?.tasks[t.id]?.warnings ?? [];
    return warnings.length > 0 ? [{ task: t, warnings }] : [];
  });
}
