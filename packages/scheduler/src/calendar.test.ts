import { toPlainDate } from '@planner/schema';
import { describe, expect, it } from 'vitest';
import { WorkCalendar } from './calendar.js';

const d = toPlainDate;
const monFri = { workWeek: [1, 2, 3, 4, 5], holidays: [], timeOff: [] };

describe('WorkCalendar', () => {
  it('treats weekends as non-working with a Monday to Friday week', () => {
    const cal = new WorkCalendar(monFri);
    expect(cal.isWorkingDay(d('2026-12-04'))).toBe(true); // Friday
    expect(cal.isWorkingDay(d('2026-12-05'))).toBe(false); // Saturday
    expect(cal.isWorkingDay(d('2026-12-06'))).toBe(false); // Sunday
    expect(cal.isWorkingDay(d('2026-12-07'))).toBe(true); // Monday
  });

  it('supports other work weeks, including one that works Sunday', () => {
    const cal = new WorkCalendar({ ...monFri, workWeek: [0, 1, 2, 3, 4] }); // Sun to Thu
    expect(cal.isWorkingDay(d('2026-12-06'))).toBe(true); // Sunday
    expect(cal.isWorkingDay(d('2026-12-04'))).toBe(false); // Friday
  });

  it('skips holidays for everyone', () => {
    const cal = new WorkCalendar({ ...monFri, holidays: ['2026-12-25'] });
    expect(cal.isWorkingDay(d('2026-12-25'))).toBe(false);
    expect(cal.nextWorkingDay(d('2026-12-25'))?.toString()).toBe('2026-12-28');
  });

  it("removes only that person's days for time off that counts as unavailable", () => {
    const cal = new WorkCalendar({
      ...monFri,
      timeOff: [
        { alias: 'avery', from: '2026-12-08', to: '2026-12-09', countsAsUnavailable: true },
        { alias: 'avery', from: '2026-12-10', to: '2026-12-10', countsAsUnavailable: false },
      ],
    });
    expect(cal.isWorkingDay(d('2026-12-08'), 'avery')).toBe(false);
    expect(cal.isWorkingDay(d('2026-12-08'), 'blake')).toBe(true);
    expect(cal.isWorkingDay(d('2026-12-08'))).toBe(true);
    expect(cal.isWorkingDay(d('2026-12-10'), 'avery')).toBe(true); // on-call but available
  });

  it('finds the next working day on or after a date', () => {
    const cal = new WorkCalendar(monFri);
    expect(cal.nextWorkingDay(d('2026-12-07'))?.toString()).toBe('2026-12-07');
    expect(cal.nextWorkingDay(d('2026-12-05'))?.toString()).toBe('2026-12-07');
  });

  it('gives up after five years when someone never works', () => {
    const cal = new WorkCalendar({
      ...monFri,
      timeOff: [
        { alias: 'avery', from: '2000-01-01', to: '2099-12-31', countsAsUnavailable: true },
      ],
    });
    expect(cal.nextWorkingDay(d('2026-12-07'), 'avery')).toBeNull();
    expect(
      new WorkCalendar({ ...monFri, workWeek: [] }).nextWorkingDay(d('2026-12-07')),
    ).toBeNull();
  });

  it('counts working days between two dates, signed, not counting the first day', () => {
    const cal = new WorkCalendar({ ...monFri, holidays: ['2026-12-09'] });
    expect(cal.workingDaysBetween(d('2026-12-07'), d('2026-12-07'))).toBe(0);
    expect(cal.workingDaysBetween(d('2026-12-07'), d('2026-12-11'))).toBe(3); // 8, 10, 11 (9 is a holiday)
    expect(cal.workingDaysBetween(d('2026-12-11'), d('2026-12-07'))).toBe(-3);
    expect(cal.workingDaysBetween(d('2026-12-04'), d('2026-12-07'))).toBe(1); // over a weekend
  });

  it('counts a person’s working days in an inclusive range', () => {
    const cal = new WorkCalendar({
      ...monFri,
      timeOff: [
        { alias: 'avery', from: '2026-12-08', to: '2026-12-08', countsAsUnavailable: true },
      ],
    });
    expect(cal.workingDaysIn(d('2026-12-07'), d('2026-12-11'), 'avery')).toBe(4);
    expect(cal.workingDaysIn(d('2026-12-07'), d('2026-12-11'))).toBe(5);
  });
});
