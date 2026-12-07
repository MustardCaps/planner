import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getAdminSettings,
  listTrash,
  rebuildIndex,
  restoreProject,
  saveAdminSettings,
} from '@/api/admin';
import { keys } from '@/api/keys';

/** Both are admins-only on the server; a non-admin just gets a 403. */
export function useAdminSettings(enabled: boolean) {
  return useQuery({
    queryKey: keys.adminSettings,
    queryFn: getAdminSettings,
    enabled,
    retry: false,
  });
}

export function useSaveAdminSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { admins: string[]; redAfterWorkingDays: number; etag: string | null }) =>
      saveAdminSettings(v, v.etag),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: keys.adminSettings });
      // Admins and the health rule change what people see, so refresh the rest too.
      await queryClient.invalidateQueries({ queryKey: keys.me });
      await queryClient.invalidateQueries({ queryKey: keys.projects });
    },
  });
}

export function useTrash(enabled: boolean) {
  return useQuery({ queryKey: keys.trash, queryFn: listTrash, enabled, retry: false });
}

export function useRestoreProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: restoreProject,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: keys.trash });
      await queryClient.invalidateQueries({ queryKey: keys.projects });
    },
  });
}

export function useRebuildIndex() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: rebuildIndex,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.projects }),
  });
}
