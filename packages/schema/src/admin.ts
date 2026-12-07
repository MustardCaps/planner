import { z } from 'zod';
import { alias, forecastKind, id, SCHEMA_VERSION } from './common.js';
import { dateString, instantString } from './dates.js';

export const settingsDoc = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  admins: z.array(alias),
  health: z.object({ redAfterWorkingDays: z.number().int().nonnegative() }),
});
export type SettingsDoc = z.infer<typeof settingsDoc>;
export const defaultSettings = (): SettingsDoc => ({
  schemaVersion: SCHEMA_VERSION,
  admins: [],
  health: { redAfterWorkingDays: 5 },
});

export const forecast = z.object({
  date: dateString.nullable(),
  kind: forecastKind,
  reason: z.string().nullable(),
});
export type Forecast = z.infer<typeof forecast>;

export const healthLevel = z.enum(['green', 'amber', 'red']);
export type HealthLevel = z.infer<typeof healthLevel>;

/** One card's worth of summary per project. A cache; the project file decides who may see it. */
export const indexEntry = z.object({
  id,
  name: z.string(),
  ownerAlias: alias,
  isPrivate: z.boolean(),
  editors: z.array(alias),
  viewers: z.array(alias),
  revision: z.number().int().positive(),
  percentComplete: z.number().nullable().optional(),
  health: healthLevel.nullable().optional(),
  healthReason: z.string().nullable().optional(),
  launchForecast: forecast.nullable().optional(),
  varianceWd: z.number().nullable().optional(),
});
export type IndexEntry = z.infer<typeof indexEntry>;

export const indexDoc = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  asOf: dateString,
  projects: z.array(indexEntry),
});
export type IndexDoc = z.infer<typeof indexDoc>;

export const historyLine = z.object({
  projectId: id,
  revision: z.number().int().positive(),
  by: alias,
  at: instantString,
  via: z.enum(['ui', 'mcp', 'chatbot', 'import']),
  changes: z.array(z.object({ path: z.string(), old: z.unknown(), new: z.unknown() })),
});
export type HistoryLine = z.infer<typeof historyLine>;

/** Scheduler output for one task. For kind `none`, `start` is the earliest start and `finish` is null. */
export const computedTask = z.object({
  start: dateString.nullable(),
  finish: dateString.nullable(),
  kind: forecastKind,
  reason: z.string().nullable(),
  warnings: z.array(z.string()),
  why: z.string(),
});
export type ComputedTask = z.infer<typeof computedTask>;

export const computedMilestone = z.object({
  forecast: dateString.nullable(),
  kind: forecastKind,
  reason: z.string().nullable(),
  variance: z.number().nullable(),
  warnings: z.array(z.string()),
});
export type ComputedMilestone = z.infer<typeof computedMilestone>;

export const computedProject = z.object({
  health: healthLevel.nullable(),
  healthReason: z.string().nullable(),
  /** 0 to 100, weighted by each task's estimate; null when no task has an estimate. */
  percentComplete: z.number().nullable(),
  launchForecast: forecast.nullable(),
  /** Working days between the active baseline's launch and the forecast; positive = late. */
  varianceWd: z.number().nullable(),
});
export type ComputedProject = z.infer<typeof computedProject>;

/** computed/<id>.json: the scheduler's output, a cache. Rebuilt whenever its inputs change. */
export const computedDoc = z.object({
  projectId: id,
  projectRevision: z.number().int().positive(),
  asOf: z.object({
    today: dateString,
    calendarEtag: z.string().nullable(),
    peopleEtag: z.string().nullable(),
    settingsEtag: z.string().nullable().optional(),
    /** Work week and holiday provider, so changing the config recalculates. */
    configKey: z.string().optional(),
  }),
  tasks: z.record(z.string(), computedTask),
  milestones: z.record(z.string(), computedMilestone),
  project: computedProject,
});
export type ComputedDoc = z.infer<typeof computedDoc>;

/** One card on the Projects page. `membership` is the caller's own role in the project, if any. */
export const projectCard = z.object({
  id,
  name: z.string(),
  ownerAlias: alias,
  isPrivate: z.boolean(),
  membership: z.enum(['owner', 'editor', 'viewer']).nullable(),
  percentComplete: z.number().nullable(),
  health: healthLevel.nullable(),
  healthReason: z.string().nullable(),
  launchForecast: forecast.nullable(),
  varianceWd: z.number().nullable(),
});
export type ProjectCard = z.infer<typeof projectCard>;
