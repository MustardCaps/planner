import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SharingInput } from '@planner/schema';
import { keys } from '@/api/keys';
import { getProject, saveSharing } from '@/api/projects';

/** One project's document and ETag. With no id it has its own key and never fetches. */
export function useProjectForSharing(id: string | null) {
  return useQuery({
    queryKey: keys.project(id ?? 'none'),
    queryFn: id ? () => getProject(id) : skipToken,
  });
}

export function useSaveSharing(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ input, etag }: { input: SharingInput; etag: string }) =>
      saveSharing(id, input, etag),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.projects }),
  });
}
