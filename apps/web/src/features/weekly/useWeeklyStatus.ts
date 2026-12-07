import { useMutation, useQueryClient } from '@tanstack/react-query';
import { keys } from '@/api/keys';
import { publishWeeklyStatus } from '@/api/projects';

/** Publishing sends the ETag the page loaded, so it can only run once everything is saved. */
export function usePublishStatus(projectId: string, etag: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (weekOf: string) => publishWeeklyStatus(projectId, weekOf, etag),
    onSuccess: (r) => {
      queryClient.setQueryData(keys.project(projectId), (old: object | undefined) => ({
        ...old,
        project: r.project,
        etag: r.etag,
      }));
      void queryClient.invalidateQueries({ queryKey: keys.history(projectId) });
    },
  });
}
