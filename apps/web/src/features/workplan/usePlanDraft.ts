import type { Project } from '@planner/schema';
import { create } from 'zustand';
import { rebaseOnSaved } from './planEdits';

export type SaveError = 'conflict' | 'failed' | null;

interface PlanDraftState {
  projectId: string | null;
  /** The plan with the person's unsaved edits; null when everything is saved. */
  draft: Project | null;
  /** The ETag the draft started from. Saves use this, so a refetch never hides someone else's change. */
  baseEtag: string | null;
  /** Counts edits, so a save can tell whether more arrived while it was in flight. */
  version: number;
  error: SaveError;
  edit: (
    projectId: string,
    base: { project: Project; etag: string },
    change: (p: Project) => Project,
  ) => void;
  /** A save landed. Clears the draft, or keeps newer edits on top of what the server stored. */
  saved: (version: number, sent: Project, stored: Project, etag: string) => void;
  fail: (error: Exclude<SaveError, null>) => void;
  discard: () => void;
}

/** UI-only edit buffer for the Work Plan (the server's copy stays in TanStack Query). */
export const usePlanDraft = create<PlanDraftState>((set, get) => ({
  projectId: null,
  draft: null,
  baseEtag: null,
  version: 0,
  error: null,
  edit: (projectId, base, change) => {
    const s = get();
    const mine = s.projectId === projectId && s.draft !== null;
    const current = mine ? s.draft! : base.project;
    const next = change(current);
    if (next === current) return;
    set({
      projectId,
      draft: next,
      baseEtag: mine ? s.baseEtag : base.etag,
      version: s.version + 1,
      error: s.error === 'conflict' ? 'conflict' : null,
    });
  },
  saved: (version, sent, stored, etag) => {
    const s = get();
    if (!s.draft) return;
    if (s.version === version) set({ draft: null, baseEtag: null, error: null });
    else set({ draft: rebaseOnSaved(s.draft, sent, stored), baseEtag: etag, error: null });
  },
  fail: (error) => set({ error }),
  discard: () => set({ projectId: null, draft: null, baseEtag: null, error: null }),
}));
