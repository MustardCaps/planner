import { Temporal, type HealthLevel, type Project } from '@planner/schema';
import type { WorkCalendar } from './calendar.js';
import { fmt, plural } from './format.js';

type RaidItem = Project['raid'][number];
const CLOSED = new Set(['closed', 'resolved', 'done', 'cancelled', 'canceled']);
const SCORE = { Low: 1, Medium: 2, High: 3 } as const;

export const isOpen = (r: RaidItem): boolean => !CLOSED.has(r.status.trim().toLowerCase());
const isIssue = (r: RaidItem): boolean => r.type.trim().toLowerCase() === 'issue';

/**
 * Severity of a risk or issue. An issue has happened, so its severity is its impact. A risk is
 * impact × probability: High when the product is 6 or more (High×Medium, Medium×High, High×High).
 * Other RAID categories (decisions, assumptions, dependencies) have no severity.
 */
export function severityOf(r: RaidItem): 'Low' | 'Medium' | 'High' | null {
  if (r.category !== 'risk-issue' || !r.impact) return null;
  if (isIssue(r)) return r.impact;
  if (!r.probability) return null;
  const score = SCORE[r.impact] * SCORE[r.probability];
  return score >= 6 ? 'High' : score >= 3 ? 'Medium' : 'Low';
}

export interface HealthFacts {
  today: string;
  targetLaunch: string | null;
  launch: { date: string | null; kind: 'concrete' | 'earliestPossible' | 'none' };
  varianceWd: number | null;
  redAfterWorkingDays: number;
  /** Open (not Done) P0 tasks whose pinned end date has passed. */
  overdueP0Tasks: string[];
  /** Milestones whose target date has passed and whose work isn't finished. */
  overdueMilestones: string[];
  tasksMissingEstimates: number;
  raid: readonly RaidItem[];
}

/** The health rule: first match wins, red before amber before green. Returns the rule that fired. */
export function assessHealth(
  f: HealthFacts,
  cal: WorkCalendar,
): { health: HealthLevel; reason: string } {
  const late =
    f.targetLaunch && f.launch.date
      ? cal.workingDaysBetween(
          Temporal.PlainDate.from(f.targetLaunch),
          Temporal.PlainDate.from(f.launch.date),
        )
      : 0;
  const lateText = `launch forecast ${f.launch.date ? fmt(f.launch.date) : ''} is ${plural(late, 'working day')} after the target ${f.targetLaunch ? fmt(f.targetLaunch) : ''}`;
  const open = f.raid.filter(isOpen);
  const highIssue = open.find((r) => isIssue(r) && severityOf(r) === 'High');
  const highRisk = open.find((r) => !isIssue(r) && severityOf(r) === 'High');

  if (late > f.redAfterWorkingDays)
    return red(`Red: ${lateText} (more than ${f.redAfterWorkingDays})`);
  if (f.overdueP0Tasks.length > 0) return red(`Red: P0 task ${f.overdueP0Tasks[0]} is overdue`);
  if (f.overdueMilestones.length > 0)
    return red(`Red: milestone ${f.overdueMilestones[0]} is overdue`);
  if (highIssue) return red(`Red: open High-severity issue ${highIssue.code}`);

  if (late >= 1) return amber(`Amber: ${lateText}`);
  if (f.varianceWd !== null && f.varianceWd > 0)
    return amber(`Amber: slipping ${plural(f.varianceWd, 'working day')} against the baseline`);
  if (highRisk) return amber(`Amber: open High-severity risk ${highRisk.code}`);
  if (f.tasksMissingEstimates > 0)
    return amber(`Amber: ${plural(f.tasksMissingEstimates, 'task')} missing an estimate`);
  if (f.launch.kind === 'none') return amber('Amber: the launch has no forecast');
  return { health: 'green', reason: 'Green: no health rule fired' };
}

const red = (reason: string) => ({ health: 'red' as const, reason });
const amber = (reason: string) => ({ health: 'amber' as const, reason });
