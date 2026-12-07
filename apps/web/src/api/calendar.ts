import { calendarView, timeOffView, type CalendarView, type TimeOffView } from '@planner/schema';
import { z } from 'zod';
import { http } from './client';

export interface TimeOffBody {
  alias?: string | undefined;
  type: 'PTO' | 'On-call' | 'Other';
  from: string;
  to: string;
  countsAsUnavailable: boolean;
  note: string;
}

export async function getCalendar(): Promise<CalendarView> {
  return calendarView.parse((await http.get('/calendar')).data);
}

export async function addTimeOff(body: TimeOffBody): Promise<TimeOffView> {
  const res = await http.post('/calendar/time-off', body);
  return z.object({ timeOff: timeOffView }).parse(res.data).timeOff;
}

export async function updateTimeOff(id: string, body: Omit<TimeOffBody, 'alias'>) {
  const res = await http.put(`/calendar/time-off/${id}`, body);
  return z.object({ timeOff: timeOffView }).parse(res.data).timeOff;
}

export async function deleteTimeOff(id: string): Promise<void> {
  await http.delete(`/calendar/time-off/${id}`);
}

export async function setHolidays(
  extraHolidays: { date: string; name: string; removed: boolean }[],
): Promise<CalendarView> {
  return calendarView.parse((await http.put('/calendar/holidays', { extraHolidays })).data);
}

export async function setBlockedWindows(
  blockedWindows: { id: string; name: string; from: string; to: string; note: string }[],
): Promise<CalendarView> {
  return calendarView.parse((await http.put('/calendar/blocked-windows', { blockedWindows })).data);
}
