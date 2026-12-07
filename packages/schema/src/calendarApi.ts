import { z } from 'zod';
import { alias, id } from './common.js';
import { dateString } from './dates.js';
import { blockedWindow, holiday, person, timeOff } from './team.js';

const timeOffType = timeOff.shape.type;
const inOrder = (v: { from: string; to: string }) => v.from <= v.to;
const ORDER = { message: 'The end date must be on or after the start date', path: ['to'] };

/** POST /calendar/time-off. `alias` defaults to the caller; only admins may name someone else. */
export const timeOffInput = z
  .object({
    alias: alias.optional(),
    type: timeOffType,
    from: dateString,
    to: dateString,
    countsAsUnavailable: z.boolean(),
    note: z.string().max(500).default(''),
  })
  .refine(inOrder, ORDER);
export type TimeOffInput = z.input<typeof timeOffInput>;

/** PUT /calendar/time-off/:id. Whose entry it is can't change. */
export const timeOffUpdate = z
  .object({
    type: timeOffType,
    from: dateString,
    to: dateString,
    countsAsUnavailable: z.boolean(),
    note: z.string().max(500).default(''),
  })
  .refine(inOrder, ORDER);

/** PUT /calendar/holidays (admins): the whole list of additions and removals. */
export const holidaysInput = z.object({
  extraHolidays: z
    .array(holiday)
    .refine((hs) => new Set(hs.map((h) => h.date)).size === hs.length, 'Each date can appear once'),
});

/** PUT /calendar/blocked-windows (admins): the whole list. */
export const blockedWindowsInput = z.object({
  blockedWindows: z
    .array(blockedWindow.refine(inOrder, ORDER))
    .refine(
      (ws) => new Set(ws.map((w) => w.id)).size === ws.length,
      'Each window needs its own id',
    ),
});

/**
 * One time-off entry as a particular person may see it. Everyone gets the dates and whether the
 * person is unavailable; `type` and `note` are present only for the person and admins.
 */
export const timeOffView = z.object({
  id,
  alias,
  from: dateString,
  to: dateString,
  countsAsUnavailable: z.boolean(),
  type: timeOffType.optional(),
  note: z.string().optional(),
});
export type TimeOffView = z.infer<typeof timeOffView>;

/** A holiday as shown on the Calendar page: from the provider, or added by an admin. */
export const holidayView = z.object({
  date: dateString,
  name: z.string(),
  /** A provider holiday an admin has removed (people work that day). */
  removed: z.boolean(),
  /** Added by an admin (not from the provider). */
  added: z.boolean(),
});
export type HolidayView = z.infer<typeof holidayView>;

/** GET /calendar */
export const calendarView = z.object({
  timeOff: z.array(timeOffView),
  holidays: z.array(holidayView),
  blockedWindows: z.array(blockedWindow),
});
export type CalendarView = z.infer<typeof calendarView>;

/** POST /people. */
export const personInput = person.extend({
  alias: alias.regex(
    /^[a-z0-9][a-z0-9._-]*$/,
    'Use lowercase letters, numbers, dots, dashes or underscores',
  ),
  name: z.string().min(1).max(200),
  email: z.string().email('Enter a valid email address').max(200),
});
/** PUT /people/:alias. A person may change their own name; admins may change the email too. */
export const personUpdate = z.object({
  name: z.string().min(1).max(200).optional(),
  email: z.string().min(3).max(200).optional(),
});
export type PersonUpdate = z.infer<typeof personUpdate>;
