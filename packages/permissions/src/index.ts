import { PLAN_FIELDS, SHARING_FIELDS } from '@planner/schema';

export interface Actor {
  alias: string;
  isAdmin: boolean;
}

/** The sharing-related part of a project (from the project file, never from the index). */
export interface Shareable {
  ownerAlias: string;
  isPrivate: boolean;
  editors: readonly string[];
  viewers: readonly string[];
}

export type Role = 'admin' | 'owner' | 'editor' | 'viewer' | 'none';

export function roleOn(actor: Actor, p: Shareable): Role {
  if (actor.isAdmin) return 'admin';
  if (p.ownerAlias === actor.alias) return 'owner';
  if (p.editors.includes(actor.alias)) return 'editor';
  if (p.viewers.includes(actor.alias)) return 'viewer';
  return 'none';
}

/** Not private: every signed-in person. Private: owner, editors, viewers, admins. */
export const canView = (actor: Actor, p: Shareable): boolean =>
  !p.isPrivate || roleOn(actor, p) !== 'none';

export const canEditPlan = (actor: Actor, p: Shareable): boolean => {
  const r = roleOn(actor, p);
  return r === 'admin' || r === 'owner' || r === 'editor';
};

export const canChangeSharing = (actor: Actor, p: Shareable): boolean => {
  const r = roleOn(actor, p);
  return r === 'admin' || r === 'owner';
};

export const canDelete = canChangeSharing;
export const canRestoreOrReindex = (actor: Actor): boolean => actor.isAdmin;
export const canCreateProject = (_actor: Actor): boolean => true;

/** Time off: the person for their own entries, admins for anyone. */
export const canEditTimeOff = (actor: Actor, entryAlias: string): boolean =>
  actor.isAdmin || actor.alias === entryAlias;

/** Dates and availability are visible to all; type and note only to the person and admins. */
export const canSeeTimeOffDetail = canEditTimeOff;

export const canEditHolidaysAndWindows = (actor: Actor): boolean => actor.isAdmin;

/** Names the first changed field a request may not touch, or null when the body is allowed. */
export function forbiddenPlanBodyField(
  stored: Record<string, unknown>,
  body: Record<string, unknown>,
): string | null {
  for (const field of SHARING_FIELDS) {
    if (field in body && JSON.stringify(body[field]) !== JSON.stringify(stored[field]))
      return field;
  }
  return null;
}

/** Copy of a request body with server-owned fields replaced by the stored values. */
export function applyPlanFields<T extends Record<string, unknown>>(
  stored: T,
  body: Record<string, unknown>,
): T {
  const next: Record<string, unknown> = { ...stored };
  for (const field of PLAN_FIELDS) if (field in body) next[field] = body[field];
  return next as T;
}

/**
 * A published weekly status is frozen and server-owned. A request may add or edit drafts, but it
 * can't publish one, change a published one, or drop it. Returns the field name to refuse, or null.
 */
export function forbiddenStatusChange(stored: unknown, body: unknown): string | null {
  if (!Array.isArray(body)) return null;
  const was = Array.isArray(stored) ? (stored as Record<string, unknown>[]) : [];
  const now = body as Record<string, unknown>[];
  for (const entry of was) {
    if (entry.published !== true) continue;
    const same = now.find((e) => e.weekOf === entry.weekOf);
    if (!same || JSON.stringify(same) !== JSON.stringify(entry))
      return 'weeklyStatus (published snapshot)';
  }
  const newlyPublished = now.some(
    (e) => e.published === true && !was.some((w) => w.weekOf === e.weekOf && w.published === true),
  );
  return newlyPublished ? 'weeklyStatus (published snapshot)' : null;
}
