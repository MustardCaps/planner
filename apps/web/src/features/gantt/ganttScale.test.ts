import { describe, expect, it } from 'vitest';
import {
  calendarBands,
  chartRange,
  dateAtX,
  makeScale,
  spanOf,
  ticks,
  timeOffBands,
  xOf,
} from './ganttScale';

// Mon 2026-12-07 .. Sun 2026-12-20 at 10 px a day.
const scale = makeScale('2026-12-07', '2026-12-20', 'week');

describe('positions', () => {
  it('places dates and bars by day', () => {
    expect(xOf(scale, '2026-12-07')).toBe(0);
    expect(xOf(scale, '2026-12-10')).toBe(30);
    expect(spanOf(scale, '2026-12-08', '2026-12-10')).toEqual({ x: 10, width: 30 });
  });
  it('gives a one-day task a bar one day wide', () => {
    expect(spanOf(scale, '2026-12-08', '2026-12-08').width).toBe(10);
  });
  it('stretches a small plan so the chart still fills the screen', () => {
    const r = chartRange(['2026-12-10'], '2026-12-06', 100);
    expect(r.from).toBe('2026-11-29');
    expect(r.to).toBe('2027-03-08'); // 100 days counting the first
  });
  it('turns an x position back into a date', () => {
    expect(dateAtX(scale, 34)).toBe('2026-12-10');
    expect(dateAtX(scale, 0)).toBe('2026-12-07');
  });
  it('covers the plan and today with room around', () => {
    expect(chartRange(['2026-12-10', null, '2026-12-20'], '2026-12-06')).toEqual({
      from: '2026-11-29',
      to: '2027-01-10',
    });
  });
});

describe('shading', () => {
  const cal = {
    workWeek: [1, 2, 3, 4, 5],
    holidays: [{ date: '2026-12-09', name: 'Founders day' }],
    blockedWindows: [{ name: 'Code freeze', from: '2026-12-15', to: '2026-12-16' }],
  };
  it('shades each weekend as one stretch, and holidays and blocked windows by name', () => {
    const bands = calendarBands(scale, cal);
    expect(bands.filter((b) => b.kind === 'weekend')).toEqual([
      { x: 50, width: 20, kind: 'weekend', label: 'Weekend' },
      { x: 120, width: 20, kind: 'weekend', label: 'Weekend' },
    ]);
    expect(bands.find((b) => b.kind === 'holiday')).toMatchObject({ x: 20, label: 'Founders day' });
    expect(bands.find((b) => b.kind === 'blocked')).toMatchObject({ x: 80, width: 20 });
  });
  it("shades a person's time off", () => {
    expect(timeOffBands(scale, [{ from: '2026-12-09', to: '2026-12-11' }])).toEqual([
      { x: 20, width: 30 },
    ]);
  });
});

describe('ticks', () => {
  it('labels months, and each Monday at week zoom', () => {
    const t = ticks(makeScale('2026-12-28', '2027-01-10', 'week'), 'week');
    expect(t.months.map((m) => m.label)).toEqual(['Dec 2026', 'Jan 2027']);
    expect(t.marks.map((m) => m.label)).toEqual(['12/28', '1/4']);
  });
  it('labels every day at day zoom and none at month zoom', () => {
    expect(ticks(makeScale('2026-12-07', '2026-12-09', 'day'), 'day').marks).toHaveLength(3);
    expect(ticks(makeScale('2026-12-07', '2026-12-09', 'month'), 'month').marks).toHaveLength(0);
  });
});
