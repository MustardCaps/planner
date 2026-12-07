import { describe, expect, it } from 'vitest';
import { Temporal, resolveTemporal } from './temporal.js';
import { dateString, instantString, fromPlainDate, toPlainDate } from './dates.js';

describe('temporal shim', () => {
  it('uses the built-in Temporal when the runtime has one', () => {
    const builtIn = { marker: 'native' };
    expect(resolveTemporal({ Temporal: builtIn })).toBe(builtIn);
  });

  it('falls back to the polyfill when there is none', () => {
    expect(resolveTemporal({}).PlainDate.from('2026-12-06').toString()).toBe('2026-12-06');
  });

  it('exports a working Temporal', () => {
    expect(Temporal.PlainDate.from('2026-02-28').add({ days: 1 }).toString()).toBe('2026-03-01');
  });
});

describe('date schemas', () => {
  it('accepts real dates and rejects impossible or malformed ones', () => {
    expect(dateString.safeParse('2026-12-31').success).toBe(true);
    expect(dateString.safeParse('2026-02-30').success).toBe(false);
    expect(dateString.safeParse('2026-2-3').success).toBe(false);
    expect(dateString.safeParse('2026-12-31T10:00:00Z').success).toBe(false);
  });

  it('accepts UTC instants only', () => {
    expect(instantString.safeParse('2026-12-06T23:57:50.586Z').success).toBe(true);
    expect(instantString.safeParse('2026-12-06T23:57:50+02:00').success).toBe(false);
    expect(instantString.safeParse('yesterday').success).toBe(false);
  });

  it('round-trips between strings and PlainDate', () => {
    expect(fromPlainDate(toPlainDate('2026-12-06'))).toBe('2026-12-06');
  });
});
