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
  health: z.enum(['green', 'amber', 'red']).nullable().optional(),
  healthReason: z.string().nullable().optional(),
  launchForecast: z
    .object({ date: dateString.nullable(), kind: forecastKind, reason: z.string().nullable() })
    .nullable()
    .optional(),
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

/** computed/<id>.json: the scheduler's output, a cache. Phase 2 fills in tasks/milestones/project. */
export const computedDoc = z.object({
  projectId: id,
  projectRevision: z.number().int().positive(),
  asOf: z.object({
    today: dateString,
    calendarEtag: z.string().nullable(),
    peopleEtag: z.string().nullable(),
  }),
  tasks: z.record(z.string(), z.unknown()),
  milestones: z.record(z.string(), z.unknown()),
  project: z.object({
    health: z.enum(['green', 'amber', 'red']).nullable(),
    healthReason: z.string().nullable(),
    percentComplete: z.number().nullable(),
    launchForecast: z
      .object({ date: dateString.nullable(), kind: forecastKind, reason: z.string().nullable() })
      .nullable(),
    varianceWd: z.number().nullable(),
  }),
});
export type ComputedDoc = z.infer<typeof computedDoc>;

/** One card on the Projects page. `membership` is the caller's own role in the project, if any. */
export const projectCard = z.object({
  id,
  name: z.string(),
  ownerAlias: alias,
  isPrivate: z.boolean(),
  membership: z.enum(['owner', 'editor', 'viewer']).nullable(),
});
export type ProjectCard = z.infer<typeof projectCard>;
