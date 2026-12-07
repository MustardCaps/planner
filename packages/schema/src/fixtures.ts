import { toPlainDate } from './dates.js';
import type { Person } from './team.js';
import type { Project } from './project.js';

/** Invented demo people. Used by tests and `npm run seed`; nothing here is real. */
export const demoPeople: Person[] = [
  { alias: 'avery', name: 'Avery Lin', email: 'avery@example.test' },
  { alias: 'blake', name: 'Blake Moreno', email: 'blake@example.test' },
  { alias: 'casey', name: 'Casey Ford', email: 'casey@example.test' },
  { alias: 'dana', name: 'Dana Reyes', email: 'dana@example.test' },
];

type Task = Project['tasks'][number];
const task = (
  code: string,
  name: string,
  ws: number,
  ownerAlias: string,
  loe: number,
  over: Partial<Task> = {},
): Task => ({
  id: `t-${code}`,
  code,
  name,
  workstreamId: `ws${ws}`,
  priority: null,
  status: 'Not started',
  ownerAlias,
  alsoInvolved: [],
  milestoneIds: [],
  loe,
  remaining: null,
  predecessorIds: [],
  start: { mode: 'auto', date: null },
  end: { mode: 'auto', date: null },
  actualStart: null,
  actualFinish: null,
  notes: '',
  ...over,
});
const after = (...codes: string[]) => codes.map((c) => `t-${c}`);

/**
 * The "Customer Portal" demo plan: four people (Casey works half time), three workstreams, two
 * milestones, a Done task, an In progress task and a dependency chain to launch. Plan fields only:
 * save it onto a project with `PUT /projects/:id`.
 */
export function customerPortalPlan(
  startDate: string,
): Pick<
  Project,
  | 'description'
  | 'startDate'
  | 'targetLaunch'
  | 'launchMilestoneId'
  | 'members'
  | 'workstreams'
  | 'tasks'
  | 'milestones'
> {
  return {
    description: 'Demo project (invented): a self-service portal for customers.',
    startDate,
    targetLaunch: toPlainDate(startDate).add({ weeks: 6 }).toString(),
    launchMilestoneId: 'm-launch',
    members: [
      { alias: 'avery', capacity: 1 },
      { alias: 'blake', capacity: 1 },
      { alias: 'casey', capacity: 0.5 },
      { alias: 'dana', capacity: 1 },
    ],
    workstreams: [
      { id: 'ws1', num: 1, name: 'Design' },
      { id: 'ws2', num: 2, name: 'Build' },
      { id: 'ws3', num: 3, name: 'Launch' },
    ],
    milestones: [
      {
        id: 'm-beta',
        code: 'M1',
        name: 'Beta ready',
        acceptance: 'Dashboard and notifications work end to end.',
        notes: '',
        ownerAlias: 'avery',
        target: toPlainDate(startDate).add({ weeks: 4 }).toString(),
        confidence: 'Medium',
      },
      {
        id: 'm-launch',
        code: 'M2',
        name: 'Launch',
        acceptance: 'Security review passed; checklist complete.',
        notes: '',
        ownerAlias: 'avery',
        target: toPlainDate(startDate).add({ weeks: 6 }).toString(),
        confidence: 'Medium',
      },
    ],
    tasks: [
      task('CP-1.00', 'Kickoff meeting', 1, 'avery', 1, { status: 'Done' }),
      task('CP-1.01', 'Research and wireframes', 1, 'blake', 5, {
        status: 'In progress',
        remaining: 2,
        actualStart: startDate,
      }),
      task('CP-1.02', 'Visual design', 1, 'blake', 6, {
        predecessorIds: after('CP-1.01'),
        milestoneIds: ['m-beta'],
        priority: 'P1',
      }),
      task('CP-2.01', 'Sign-in and accounts', 2, 'avery', 8, { predecessorIds: after('CP-1.01') }),
      task('CP-2.02', 'Dashboard screens', 2, 'dana', 10, { predecessorIds: after('CP-1.02') }),
      task('CP-2.03', 'Billing integration', 2, 'casey', 5, { predecessorIds: after('CP-2.01') }),
      task('CP-2.04', 'Notifications', 2, 'dana', 4, {
        predecessorIds: after('CP-2.02'),
        milestoneIds: ['m-beta'],
      }),
      task('CP-3.01', 'Security review', 3, 'avery', 3, {
        predecessorIds: after('CP-2.01', 'CP-2.03'),
        priority: 'P0',
      }),
      task('CP-3.02', 'Load test', 3, 'casey', 3, { predecessorIds: after('CP-2.04') }),
      task('CP-3.03', 'Launch checklist', 3, 'blake', 2, {
        predecessorIds: after('CP-3.01', 'CP-3.02'),
        milestoneIds: ['m-launch'],
      }),
    ],
  };
}
