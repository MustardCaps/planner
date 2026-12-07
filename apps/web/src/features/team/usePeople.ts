import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addPerson, listPeople, removePerson, searchDirectory, updatePerson } from '@/api/people';
import { keys } from '@/api/keys';

export function usePeople() {
  return useQuery({ queryKey: keys.people, queryFn: listPeople });
}

/** A team change can move dates, so the project cards are refreshed too. */
function useTeamMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: keys.people });
      await queryClient.invalidateQueries({ queryKey: keys.projects });
    },
  });
}

export const useAddPerson = () => useTeamMutation(addPerson);
export const useRemovePerson = () => useTeamMutation(removePerson);
export const useUpdatePerson = () =>
  useTeamMutation((a: { alias: string; name?: string; email?: string }) =>
    updatePerson(a.alias, {
      ...(a.name !== undefined ? { name: a.name } : {}),
      ...(a.email !== undefined ? { email: a.email } : {}),
    }),
  );

/** Searches the company directory; idle until there is something to search for. */
export function useDirectorySearch(query: string) {
  const q = query.trim();
  return useQuery({
    queryKey: keys.directory(q),
    queryFn: q.length >= 2 ? () => searchDirectory(q) : skipToken,
  });
}
