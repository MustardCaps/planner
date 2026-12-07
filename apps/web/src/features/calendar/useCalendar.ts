import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addTimeOff,
  deleteTimeOff,
  getCalendar,
  setBlockedWindows,
  setHolidays,
  updateTimeOff,
  type TimeOffBody,
} from '@/api/calendar';
import { keys } from '@/api/keys';

export function useCalendar() {
  return useQuery({ queryKey: keys.calendar, queryFn: getCalendar });
}

/** A calendar change can move dates, so the project cards are refreshed too. */
function useCalendarMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: keys.calendar });
      await queryClient.invalidateQueries({ queryKey: keys.projects });
    },
  });
}

export const useAddTimeOff = () => useCalendarMutation(addTimeOff);
export const useDeleteTimeOff = () => useCalendarMutation(deleteTimeOff);
export const useUpdateTimeOff = () =>
  useCalendarMutation((a: { id: string; body: Omit<TimeOffBody, 'alias'> }) =>
    updateTimeOff(a.id, a.body),
  );
export const useSetHolidays = () => useCalendarMutation(setHolidays);
export const useSetBlockedWindows = () => useCalendarMutation(setBlockedWindows);
