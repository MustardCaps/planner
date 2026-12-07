import { toPlainDate } from '@planner/schema';
import { describe, expect, it } from 'vitest';
import { barFor, mondayOf, timeOffLabel, weekLabel } from './timelineLayout';

const start = toPlainDate('2026-12-07'); // a Monday

describe('timeline layout', () => {
  it('finds the Monday of any week, including Sundays', () => {
    expect(mondayOf('2026-12-09').toString()).toBe('2026-12-07');
    expect(mondayOf('2026-12-13').toString()).toBe('2026-12-07'); // Sunday
    expect(mondayOf('2026-12-07').toString()).toBe('2026-12-07');
  });

  it('labels each week with its Monday', () => {
    expect(weekLabel(start, 0)).toBe('Dec 7');
    expect(weekLabel(start, 4)).toBe('Jan 4');
  });

  it('places a range as percentages of the 42-day window', () => {
    const bar = barFor({ from: '2026-12-14', to: '2026-12-18' }, start)!;
    expect(bar.left).toBeCloseTo((7 / 42) * 100);
    expect(bar.width).toBeCloseTo((5 / 42) * 100);
  });

  it('clips a range that runs off either end, and drops one that is off screen', () => {
    expect(barFor({ from: '2026-11-01', to: '2026-12-08' }, start)).toEqual({
      left: 0,
      width: (2 / 42) * 100,
    });
    const late = barFor({ from: '2027-01-15', to: '2027-03-01' }, start)!;
    expect(late.left + late.width).toBeCloseTo(100);
    expect(barFor({ from: '2026-11-01', to: '2026-12-06' }, start)).toBeNull();
    expect(barFor({ from: '2027-02-01', to: '2027-02-05' }, start)).toBeNull();
  });

  it('shows only availability to people who may not see the details', () => {
    expect(timeOffLabel({ countsAsUnavailable: true })).toBe('Unavailable');
    expect(timeOffLabel({ countsAsUnavailable: false })).toBe('On call');
  });

  it('shows the type and note to people who may', () => {
    expect(timeOffLabel({ type: 'PTO', note: 'Dentist', countsAsUnavailable: true })).toBe(
      'PTO: Dentist',
    );
    expect(timeOffLabel({ type: 'On-call', note: '', countsAsUnavailable: false })).toBe('On-call');
  });
});
