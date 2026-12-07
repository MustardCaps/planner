import { useMutation, useQueryClient } from '@tanstack/react-query';
import { keys } from '@/api/keys';
import { activateBaseline, deleteBaseline, deleteProject, setBaseline } from '@/api/projects';

/**
 * Baseline changes and project deletion. Each sends the ETag the page loaded, so it can only run
 * when nothing is waiting to be saved (the buttons are disabled until then).
 */
export function useBaselines(projectId: string, etag: string) {
  const queryClient = useQueryClient();
  const done = async (r: { project: unknown; etag: string }) => {
    queryClient.setQueryData(keys.project(projectId), (old: object | undefined) => ({
      ...old,
      project: r.project,
      etag: r.etag,
    }));
    await queryClient.invalidateQueries({ queryKey: keys.projects, exact: true });
  };
  return {
    set: useMutation({
      mutationFn: (label: string) => setBaseline(projectId, label, etag),
      onSuccess: done,
    }),
    activate: useMutation({
      mutationFn: (baselineId: string) => activateBaseline(projectId, baselineId, etag),
      onSuccess: done,
    }),
    remove: useMutation({
      mutationFn: (baselineId: string) => deleteBaseline(projectId, baselineId, etag),
      onSuccess: done,
    }),
  };
}

export function useDeleteProject(projectId: string, etag: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => deleteProject(projectId, etag),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.projects }),
  });
}
