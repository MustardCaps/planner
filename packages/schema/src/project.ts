import { z } from 'zod';
import { alias, changeVia, id, SCHEMA_VERSION } from './common.js';
import { dateString, instantString } from './dates.js';

export const taskStatus = z.enum(['Not started', 'In progress', 'Blocked', 'Done']);
export const priority = z.enum(['P0', 'P1', 'P2', 'P3']);
const dateMode = z.object({ mode: z.enum(['auto', 'pinned']), date: dateString.nullable() });

export const task = z.object({
  id,
  code: z.string(),
  name: z.string().min(1),
  workstreamId: id,
  priority: priority.nullable(),
  status: taskStatus,
  ownerAlias: alias.nullable(),
  alsoInvolved: z.array(alias),
  milestoneIds: z.array(id),
  loe: z.number().nonnegative().nullable(),
  remaining: z.number().nonnegative().nullable(),
  predecessorIds: z.array(id),
  start: dateMode,
  end: dateMode,
  actualStart: dateString.nullable(),
  actualFinish: dateString.nullable(),
  notes: z.string(),
});

export const milestone = z.object({
  id,
  code: z.string(),
  name: z.string().min(1),
  acceptance: z.string(),
  notes: z.string(),
  ownerAlias: alias.nullable(),
  target: dateString.nullable(),
  confidence: z.enum(['High', 'Medium', 'Low']).nullable(),
});

export const baseline = z.object({
  id,
  label: z.string().min(1),
  setBy: alias,
  setAt: instantString,
  active: z.boolean(),
  launch: dateString.nullable(),
  items: z.record(
    z.string(),
    z.object({ start: dateString.nullable(), finish: dateString.nullable() }),
  ),
});

export const raidItem = z.object({
  id,
  code: z.string(),
  category: z.enum(['risk-issue', 'decision-assumption', 'external-dependency']),
  type: z.string(),
  description: z.string(),
  probability: z.enum(['Low', 'Medium', 'High']).nullable(),
  impact: z.enum(['Low', 'Medium', 'High']).nullable(),
  mitigation: z.string(),
  ownerAlias: alias.nullable(),
  trigger: z.string(),
  due: dateString.nullable(),
  status: z.string(),
  escalated: z.boolean(),
  relatedTaskIds: z.array(id),
});

const taskRef = z.object({ code: z.string(), name: z.string() });
const raidRef = z.object({
  code: z.string(),
  type: z.string(),
  description: z.string(),
  severity: z.enum(['Low', 'Medium', 'High']).nullable(),
});

/** What a week's status says, worked out from the plan. Shown live in a draft, frozen on publish. */
export const statusFacts = z.object({
  weekOf: dateString,
  health: z.enum(['green', 'amber', 'red']).nullable(),
  healthReason: z.string().nullable(),
  percentComplete: z.number().nullable(),
  launch: z.object({
    forecast: dateString.nullable(),
    kind: z.enum(['concrete', 'earliestPossible', 'none']),
    target: dateString.nullable(),
    varianceWd: z.number().nullable(),
  }),
  milestones: z.array(
    z.object({
      code: z.string(),
      name: z.string(),
      forecast: dateString.nullable(),
      kind: z.enum(['concrete', 'earliestPossible', 'none']),
      variance: z.number().nullable(),
    }),
  ),
  finished: z.array(taskRef),
  started: z.array(taskRef),
  slips: z.array(taskRef.extend({ days: z.number() })),
  newRaid: z.array(raidRef),
  escalatedRaid: z.array(raidRef),
});
export type StatusFacts = z.infer<typeof statusFacts>;

export const statusSections = z.object({
  highlights: z.string(),
  lowlights: z.string(),
  asks: z.string(),
});
export type StatusSections = z.infer<typeof statusSections>;

/** The frozen record of a published week. Server-owned: a request can't set or change it. */
export const statusSnapshot = z.object({
  facts: statusFacts,
  sections: statusSections,
  publishedBy: alias,
  publishedAt: instantString,
});
export type StatusSnapshot = z.infer<typeof statusSnapshot>;

export const weeklyStatus = z.object({
  weekOf: dateString,
  draft: z.boolean(),
  published: z.boolean(),
  sections: statusSections,
  snapshot: statusSnapshot.nullable(),
});
export type WeeklyStatus = z.infer<typeof weeklyStatus>;

/** POST /projects/:id/baselines. Who set it and when are filled in by the server. */
export const baselineInput = z.object({ label: z.string().trim().min(1).max(100) });
export type BaselineInput = z.infer<typeof baselineInput>;
export type Baseline = z.infer<typeof baseline>;

export const change = z.object({ path: z.string(), old: z.unknown(), new: z.unknown() });
export type Change = z.infer<typeof change>;

export const lastChange = z.object({
  revision: z.number().int().positive(),
  by: alias,
  at: instantString,
  via: changeVia,
  changes: z.array(change),
});
export type LastChange = z.infer<typeof lastChange>;

/** projects/<id>.json: only what people enter. Scheduler output lives in computed/<id>.json. */
export const project = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id,
  revision: z.number().int().positive(),
  name: z.string().min(1).max(200),
  description: z.string(),
  idPrefix: z.string().min(1).max(8),
  startDate: dateString,
  targetLaunch: dateString.nullable(),
  launchMilestoneId: id.nullable(),
  ownerAlias: alias,
  isPrivate: z.boolean(),
  editors: z.array(alias),
  viewers: z.array(alias),
  deletedAt: instantString.nullable(),
  lastChange,
  members: z.array(z.object({ alias, capacity: z.number().min(0).max(1) })),
  workstreams: z.array(z.object({ id, num: z.number().int().positive(), name: z.string() })),
  tasks: z.array(task),
  milestones: z.array(milestone),
  baselines: z.array(baseline),
  raid: z.array(raidItem),
  weeklyStatus: z.array(weeklyStatus),
});
export type Project = z.infer<typeof project>;

/** Fields a person may set when editing the plan (PUT /projects/:id). */
export const PLAN_FIELDS = [
  'name',
  'description',
  'idPrefix',
  'startDate',
  'targetLaunch',
  'launchMilestoneId',
  'members',
  'workstreams',
  'tasks',
  'milestones',
  'raid',
  'weeklyStatus',
] as const;
/** Fields only the sharing route may change. */
export const SHARING_FIELDS = ['isPrivate', 'editors', 'viewers', 'ownerAlias'] as const;

export const createProjectInput = z.object({
  name: z.string().min(1).max(200),
  description: z.string().default(''),
  startDate: dateString,
  isPrivate: z.boolean().default(false),
  editors: z.array(alias).default([]),
  viewers: z.array(alias).default([]),
});
export type CreateProjectInput = z.infer<typeof createProjectInput>;

export const sharingInput = z.object({
  isPrivate: z.boolean(),
  editors: z.array(alias),
  viewers: z.array(alias),
  ownerAlias: alias.optional(),
});
export type SharingInput = z.infer<typeof sharingInput>;
