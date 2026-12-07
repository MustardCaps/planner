import {
  isOpen,
  severityOf,
  slipsOf,
  WorkCalendar,
  type CalendarConfig,
  type Slip,
} from '@planner/scheduler';
import type { Project } from '@planner/schema';
import type { Plan } from '@/features/workplan/useSchedule';

export type { Slip } from '@planner/scheduler';

/** Tasks forecast to finish later than the active baseline said, worst first. */
export function slipsSince(project: Project, plan: Plan | null, calendar: CalendarConfig): Slip[] {
  return plan ? slipsOf(project, plan.tasks, new WorkCalendar(calendar)) : [];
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
