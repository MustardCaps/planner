import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { Project } from '@planner/schema';
import { useEffect } from 'react';
import { ConflictError } from '@/api/client';
import { keys } from '@/api/keys';
import { planFieldsOf, savePlan } from '@/api/projects';
import { usePlanDraft } from './usePlanDraft';

const DELAY_MS = 800;

interface Send {
  sent: Project;
  etag: string;
  version: number;
}

/** What to send next, or null when there is nothing unsaved (or the draft belongs to another project). */
function pending(projectId: string): Send | null {
  const s = usePlanDraft.getState();
  if (s.projectId !== projectId || !s.draft || !s.baseEtag || s.error === 'conflict') return null;
  return { sent: s.draft, etag: s.baseEtag, version: s.version };
}

function useSaveMutation(projectId: string, queryClient: QueryClient) {
  return useMutation({
    mutationFn: (send: Send) => savePlan(projectId, planFieldsOf(send.sent), send.etag),
    onSuccess: async (stored, send) => {
      const draft = usePlanDraft.getState();
      draft.saved(send.version, send.sent, stored.project, stored.etag);
      queryClient.setQueryData(keys.project(projectId), (old: object | undefined) => ({
        ...old,
        project: stored.project,
        etag: stored.etag,
      }));
      await queryClient.invalidateQueries({ queryKey: keys.projects, exact: true });
    },
    onError: (e) =>
      usePlanDraft.getState().fail(e instanceof ConflictError ? 'conflict' : 'failed'),
  });
}

/**
 * Saves the draft shortly after the last edit, one save at a time. If more edits arrive during a
 * save, the next save follows it.
 */
export function useAutosave(projectId: string) {
  const queryClient = useQueryClient();
  const { mutate, isPending } = useSaveMutation(projectId, queryClient);
  const version = usePlanDraft((s) => s.version);
  const error = usePlanDraft((s) => s.error);

  useEffect(() => {
    if (isPending || error !== null) return;
    const timer = setTimeout(() => {
      const next = pending(projectId);
      if (next) mutate(next);
    }, DELAY_MS);
    return () => clearTimeout(timer);
  }, [projectId, version, error, isPending, mutate]);

  return {
    saving: isPending,
    /** The Save button after a failed autosave. */
    saveNow: () => {
      const next = pending(projectId);
      if (!next) return;
      usePlanDraft.setState({ error: null });
      mutate(next);
    },
  };
}
