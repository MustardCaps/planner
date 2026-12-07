import type {
  ComputedMilestone,
  ComputedProject,
  ComputedTask,
  PlainDate,
  Project,
} from '@planner/schema';
import type { CalendarConfig } from './calendar.js';

/** The parts of a project the scheduler reads. */
export type SchedulerProject = Pick<
  Project,
  | 'startDate'
  | 'targetLaunch'
  | 'launchMilestoneId'
  | 'members'
  | 'tasks'
  | 'milestones'
  | 'baselines'
  | 'raid'
>;

export interface ScheduleInput {
  project: SchedulerProject;
  calendar: CalendarConfig & {
    /** Shaded on every Gantt; never move a date, but a milestone forecast inside one gets a warning. */
    blockedWindows: readonly { name: string; from: string; to: string }[];
  };
  /** Today's date, YYYY-MM-DD. The scheduler never reads the clock. */
  today: string;
  /** Admin-editable health rule: red when the launch is more than this many working days late. */
  health?: { redAfterWorkingDays: number };
  /** Finish dates from the last calculation, for imported Done tasks that have no actual finish. */
  previousFinishes?: Readonly<Record<string, string>>;
}

/** Effort scheduled per person per day (in working days), for over-allocation and the load heatmap. */
export type DailyLoad = Record<string, Record<string, number>>;

export interface Calculation {
  tasks: Record<string, ComputedTask>;
  milestones: Record<string, ComputedMilestone>;
  project: ComputedProject;
  dailyLoad: DailyLoad;
}

/** Internal: one task's result plus what its dependents and the load calculation need. */
export interface TaskCalc {
  out: ComputedTask;
  owner: string | null;
  /** The date dependents measure from: the finish, or the earliest start when there is no forecast. */
  after: PlainDate | null;
  /** Tasks without a forecast that this date still depends on, e.g. "CP-1.02 has no estimate". */
  waitingOn: string[];
  /** Effort per day this task is scheduled for: [YYYY-MM-DD, working days]. */
  effort: [string, number][];
}
