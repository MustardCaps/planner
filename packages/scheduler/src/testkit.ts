import type { Project } from '@planner/schema';
import { calculate } from './calculate.js';
import type { Calculation, ScheduleInput } from './types.js';

type Task = Project['tasks'][number];
type Milestone = Project['milestones'][number];

/** Mon 2026-12-07 is the default start and "today". Fri 12/11, Mon 12/14, Fri 12/25 (a holiday if set). */
export const MONDAY = '2026-12-07';

export function task(code: string, over: Partial<Task> = {}): Task {
  return {
    id: code,
    code,
    name: `Task ${code}`,
    workstreamId: 'w1',
    priority: null,
    status: 'Not started',
    ownerAlias: 'avery',
    alsoInvolved: [],
    milestoneIds: [],
    loe: 1,
    remaining: null,
    predecessorIds: [],
    start: { mode: 'auto', date: null },
    end: { mode: 'auto', date: null },
    actualStart: null,
    actualFinish: null,
    notes: '',
    ...over,
  };
}

export function milestone(id: string, over: Partial<Milestone> = {}): Milestone {
  return {
    id,
    code: id,
    name: `Milestone ${id}`,
    acceptance: '',
    notes: '',
    ownerAlias: null,
    target: null,
    confidence: null,
    ...over,
  };
}

export interface Setup {
  tasks?: Task[];
  milestones?: Milestone[];
  members?: { alias: string; capacity: number }[];
  today?: string;
  startDate?: string;
  targetLaunch?: string | null;
  launchMilestoneId?: string | null;
  baselines?: Project['baselines'];
  raid?: Project['raid'];
  workWeek?: number[];
  holidays?: string[];
  timeOff?: ScheduleInput['calendar']['timeOff'];
  blockedWindows?: ScheduleInput['calendar']['blockedWindows'];
  health?: ScheduleInput['health'];
  previousFinishes?: Record<string, string>;
}

export function inputOf(s: Setup = {}): ScheduleInput {
  return {
    project: {
      startDate: s.startDate ?? MONDAY,
      targetLaunch: s.targetLaunch ?? null,
      launchMilestoneId: s.launchMilestoneId ?? null,
      members: s.members ?? [{ alias: 'avery', capacity: 1 }],
      tasks: s.tasks ?? [],
      milestones: s.milestones ?? [],
      baselines: s.baselines ?? [],
      raid: s.raid ?? [],
    },
    calendar: {
      workWeek: s.workWeek ?? [1, 2, 3, 4, 5],
      holidays: s.holidays ?? [],
      timeOff: s.timeOff ?? [],
      blockedWindows: s.blockedWindows ?? [],
    },
    today: s.today ?? MONDAY,
    ...(s.health ? { health: s.health } : {}),
    ...(s.previousFinishes ? { previousFinishes: s.previousFinishes } : {}),
  };
}

export const run = (s: Setup = {}): Calculation => calculate(inputOf(s));
