import { z } from 'zod';
import { alias, id } from './common.js';
import { dateString, instantString } from './dates.js';
import { raidItem, statusSections, taskStatus } from './project.js';
import { timeOff } from './team.js';

/**
 * One change to a plan or the team calendar, in the one format the MCP write tools and
 * `propose_change` share, so a preview and a direct write mean the same thing. A task or RAID item
 * is named by its id or its code (such as `CP-1.01`).
 */
const reference = z.string().trim().min(1).max(64);
const text = (max: number) => z.string().max(max);

export const mutation = z.discriminatedUnion('tool', [
  z.object({
    tool: z.literal('update_task'),
    projectId: id,
    task: reference,
    status: taskStatus.optional(),
    remaining: z.number().nonnegative().nullable().optional(),
    ownerAlias: alias.nullable().optional(),
    notes: text(5000).optional(),
  }),
  z.object({
    tool: z.literal('add_task'),
    projectId: id,
    name: z.string().trim().min(1).max(200),
    /** A workstream's id or name. Defaults to the first one (a "General" workstream is made if none). */
    workstream: reference.optional(),
    ownerAlias: alias.nullable().optional(),
    loe: z.number().nonnegative().nullable().optional(),
    predecessors: z.array(reference).max(50).optional(),
    notes: text(5000).optional(),
  }),
  z.object({
    tool: z.literal('add_dependency'),
    projectId: id,
    task: reference,
    /** The task that must finish first. */
    predecessor: reference,
  }),
  z.object({
    tool: z.literal('add_raid_item'),
    projectId: id,
    category: raidItem.shape.category,
    type: text(100).default(''),
    description: z.string().trim().min(1).max(2000),
    probability: raidItem.shape.probability.optional(),
    impact: raidItem.shape.impact.optional(),
    mitigation: text(2000).optional(),
    ownerAlias: alias.nullable().optional(),
    trigger: text(500).optional(),
    due: dateString.nullable().optional(),
    status: text(50).optional(),
    escalated: z.boolean().optional(),
  }),
  z.object({
    tool: z.literal('update_raid_item'),
    projectId: id,
    raid: reference,
    type: text(100).optional(),
    description: z.string().trim().min(1).max(2000).optional(),
    probability: raidItem.shape.probability.optional(),
    impact: raidItem.shape.impact.optional(),
    mitigation: text(2000).optional(),
    ownerAlias: alias.nullable().optional(),
    trigger: text(500).optional(),
    due: dateString.nullable().optional(),
    status: text(50).optional(),
    escalated: z.boolean().optional(),
  }),
  z.object({
    tool: z.literal('add_time_off'),
    /** Defaults to the caller; only admins may name someone else. */
    alias: alias.optional(),
    type: timeOff.shape.type,
    from: dateString,
    to: dateString,
    countsAsUnavailable: z.boolean().default(true),
    note: text(500).default(''),
  }),
  z.object({
    tool: z.literal('set_baseline'),
    projectId: id,
    label: z.string().trim().min(1).max(100),
  }),
  z.object({
    tool: z.literal('draft_weekly_status'),
    projectId: id,
    /** The Monday that starts the week. */
    weekOf: dateString,
    sections: statusSections.partial().optional(),
  }),
]);
export type Mutation = z.infer<typeof mutation>;
export type MutationInput = z.input<typeof mutation>;

/** What a mutation changes: one project, or the team calendar (time off can move many projects). */
export type MutationTarget = { kind: 'project'; projectId: string } | { kind: 'calendar' };
export const targetOf = (m: Mutation): MutationTarget =>
  m.tool === 'add_time_off' ? { kind: 'calendar' } : { kind: 'project', projectId: m.projectId };

/** One date the scheduler moved because of a change, with the scheduler's reason for the new one. */
export const movedDate = z.object({
  projectId: id,
  projectName: z.string(),
  kind: z.enum(['task', 'milestone', 'launch']),
  code: z.string(),
  name: z.string(),
  /** `start` and `finish` for tasks; `forecast` for milestones and the launch. */
  field: z.enum(['start', 'finish', 'forecast']),
  from: dateString.nullable(),
  to: dateString.nullable(),
  why: z.string().nullable(),
});
export type MovedDate = z.infer<typeof movedDate>;

/** What a write or a preview reports back: the field changes and every date that moved. */
export const mutationOutcome = z.object({
  summary: z.string(),
  changes: z.array(z.object({ path: z.string(), old: z.unknown(), new: z.unknown() })),
  moved: z.array(movedDate),
  warnings: z.array(z.string()),
});
export type MutationOutcome = z.infer<typeof mutationOutcome>;

/** previews/<id>.json: a proposed change, stored so Apply (Phase 10) can check it hasn't gone stale. */
export const previewDoc = z.object({
  id,
  mutation,
  target: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('project'), projectId: id, revision: z.number().int().positive() }),
    z.object({ kind: z.literal('calendar'), etag: z.string().nullable() }),
  ]),
  /** The scheduling inputs the shown dates were worked out from. */
  inputs: z.object({
    today: dateString,
    calendarEtag: z.string().nullable(),
    peopleEtag: z.string().nullable(),
    /** The revision of every project whose dates are shown. */
    projectRevisions: z.record(z.string(), z.number().int().positive()),
  }),
  user: alias,
  outcome: mutationOutcome,
  createdAt: instantString,
  expiresAt: instantString,
  /** Set when Apply takes the preview, so it can only be applied once. */
  appliedAt: instantString.optional(),
});
export type PreviewDoc = z.infer<typeof previewDoc>;
