import { useQuery } from '@tanstack/react-query';
import { getHistory } from '@/api/projects';
import { keys } from '@/api/keys';

/** Every recorded change to a project, oldest first. */
export function useHistory(projectId: string, enabled = true) {
  return useQuery({
    queryKey: keys.history(projectId),
    queryFn: () => getHistory(projectId),
    enabled,
  });
}
