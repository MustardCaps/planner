import { z } from 'zod';
import { Temporal, type Instant, type PlainDate } from './temporal.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** `YYYY-MM-DD` string that is a real calendar date. Stored and sent as a string. */
export const dateString = z.string().refine((s) => {
  if (!DATE_RE.test(s)) return false;
  try {
    return Temporal.PlainDate.from(s, { overflow: 'reject' }).toString() === s;
  } catch {
    return false;
  }
}, 'Expected a date like 2026-12-31');

/** ISO 8601 UTC moment, e.g. `2026-12-06T23:57:50.586Z`. */
export const instantString = z.string().refine((s) => {
  if (!s.endsWith('Z')) return false;
  try {
    Temporal.Instant.from(s);
    return true;
  } catch {
    return false;
  }
}, 'Expected an ISO 8601 UTC time like 2026-12-06T23:57:50Z');

export const toPlainDate = (s: string): PlainDate => Temporal.PlainDate.from(s);
export const fromPlainDate = (d: PlainDate): string => d.toString();
export const toInstant = (s: string): Instant => Temporal.Instant.from(s);
export const fromInstant = (i: Instant): string => i.toString();
