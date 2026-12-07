import { toPlainDate, type ComputedMilestone, type ComputedTask } from '@planner/schema';
import { assessHealth } from './health.js';
import { blockedWindowsHit, forecastFor } from './milestones.js';
import { projectPercentComplete } from './percent.js';
import { scheduleTasks } from './schedule.js';
import type { Calculation, ScheduleInput } from './types.js';

/**
 * Everything the app shows that comes from the plan: task dates, milestone and launch forecasts,
 * variance against the active baseline, progress, health, and the load per person per day.
 */
export function calculate(input: ScheduleInput): Calculation {
  const { project, calendar, today } = input;
  const { calcs, load, cal } = scheduleTasks(input);
  const baseline = project.baselines.find((b) => b.active) ?? null;
  const variance = (baselineDate: string | null | undefined, date: string | null) =>
    baselineDate && date
      ? cal.workingDaysBetween(toPlainDate(baselineDate), toPlainDate(date))
      : null;

  const tasks: Record<string, ComputedTask> = {};
  for (const [id, c] of calcs) tasks[id] = c.out;

  const milestones: Record<string, ComputedMilestone> = {};
  for (const m of project.milestones) {
    const linked = project.tasks.filter((t) => t.milestoneIds.includes(m.id));
    const f = forecastFor(linked, calcs, 'no linked tasks');
    milestones[m.id] = {
      forecast: f.date,
      kind: f.kind,
      reason: f.reason,
      variance: variance(baseline?.items[m.id]?.finish, f.date),
      warnings: blockedWindowsHit(f.date, calendar.blockedWindows),
    };
  }

  const launchMilestone = project.milestones.find((m) => m.id === project.launchMilestoneId);
  const launchForecast = launchMilestone
    ? {
        date: milestones[launchMilestone.id]!.forecast,
        kind: milestones[launchMilestone.id]!.kind,
        reason: milestones[launchMilestone.id]!.reason,
      }
    : forecastFor(project.tasks, calcs, 'the project has no tasks');
  const varianceWd = variance(baseline?.launch, launchForecast.date);

  const isDone = (milestoneId: string) => {
    const linked = project.tasks.filter((t) => t.milestoneIds.includes(milestoneId));
    return linked.length > 0 && linked.every((t) => t.status === 'Done');
  };
  const open = project.tasks.filter((t) => t.status !== 'Done');
  const { health, reason } = assessHealth(
    {
      today,
      targetLaunch: project.targetLaunch,
      launch: launchForecast,
      varianceWd,
      redAfterWorkingDays: input.health?.redAfterWorkingDays ?? 5,
      overdueP0Tasks: open
        .filter(
          (t) => t.priority === 'P0' && t.end.mode === 'pinned' && t.end.date && t.end.date < today,
        )
        .map((t) => t.code),
      overdueMilestones: project.milestones
        .filter((m) => m.target && m.target < today && !isDone(m.id))
        .map((m) => m.code),
      tasksMissingEstimates: open.filter((t) => (t.remaining ?? t.loe) === null).length,
      raid: project.raid,
    },
    cal,
  );

  return {
    tasks,
    milestones,
    project: {
      health,
      healthReason: reason,
      percentComplete: projectPercentComplete(project.tasks),
      launchForecast,
      varianceWd,
    },
    dailyLoad: load,
  };
}
