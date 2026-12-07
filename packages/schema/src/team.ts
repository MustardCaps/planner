import { z } from 'zod';
import { alias, id, SCHEMA_VERSION } from './common.js';
import { dateString } from './dates.js';

export const person = z.object({ alias, name: z.string().min(1), email: z.string() });
export const peopleDoc = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  people: z.array(person),
});
export type Person = z.infer<typeof person>;
export type PeopleDoc = z.infer<typeof peopleDoc>;

export const timeOff = z.object({
  id,
  alias,
  type: z.enum(['PTO', 'On-call', 'Other']),
  from: dateString,
  to: dateString,
  countsAsUnavailable: z.boolean(),
  note: z.string(),
});
export const holiday = z.object({
  date: dateString,
  name: z.string(),
  removed: z.boolean().default(false),
});
export const blockedWindow = z.object({
  id,
  name: z.string(),
  from: dateString,
  to: dateString,
  note: z.string(),
});

export const calendarDoc = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  timeOff: z.array(timeOff),
  extraHolidays: z.array(holiday),
  blockedWindows: z.array(blockedWindow),
});
export type CalendarDoc = z.infer<typeof calendarDoc>;
