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
