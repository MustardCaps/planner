import { toPlainDate, type PlainDate } from '@planner/schema';

export type Zoom = 'day' | 'week' | 'month';
export const PX_PER_DAY: Record<Zoom, number> = { day: 28, week: 10, month: 3.5 };

/** Maps dates to x positions: the chart starts at `origin` and every day is `pxPerDay` wide. */
export interface Scale {
  origin: PlainDate;
  days: number;
  pxPerDay: number;
}

export const dayIndex = (scale: Scale, date: string): number =>
  scale.origin.until(toPlainDate(date), { largestUnit: 'days' }).days;

export const xOf = (scale: Scale, date: string): number => dayIndex(scale, date) * scale.pxPerDay;

export const widthOf = (scale: Scale): number => scale.days * scale.pxPerDay;

/** The bar for work from `start` to `finish`, both days included. */
export function spanOf(scale: Scale, start: string, finish: string) {
  const x = xOf(scale, start);
  return { x, width: Math.max(scale.pxPerDay, xOf(scale, finish) + scale.pxPerDay - x) };
}

/** The date under an x position. */
export const dateAtX = (scale: Scale, x: number): string =>
  scale.origin.add({ days: Math.floor(x / scale.pxPerDay) }).toString();

export function makeScale(from: string, to: string, zoom: Zoom): Scale {
  const origin = toPlainDate(from);
  const days = origin.until(toPlainDate(to), { largestUnit: 'days' }).days + 1;
  return { origin, days: Math.max(1, days), pxPerDay: PX_PER_DAY[zoom] };
}

/** Moves a date by whole days. */
export const shiftDate = (date: string, days: number): string =>
  toPlainDate(date).add({ days }).toString();

/** Fewest days the chart spans at each zoom, so a small plan still fills a wide screen. */
export const MIN_DAYS: Record<Zoom, number> = { day: 90, week: 200, month: 600 };

/** The dates the chart should cover: the whole plan, today, room either side, and at least `minDays`. */
export function chartRange(
  dates: readonly (string | null | undefined)[],
  today: string,
  minDays = 0,
) {
  const all = [...dates, today].filter((d): d is string => !!d).sort();
  const from = shiftDate(all[0]!, -7);
  const to = shiftDate(all.at(-1)!, 21);
  const span = toPlainDate(from).until(toPlainDate(to), { largestUnit: 'days' }).days + 1;
  return { from, to: span < minDays ? shiftDate(from, minDays - 1) : to };
}

export interface Band {
  x: number;
  width: number;
  kind: 'weekend' | 'holiday' | 'blocked';
  label: string;
}

export interface CalendarShading {
  workWeek: readonly number[];
  holidays: readonly { date: string; name: string }[];
  blockedWindows: readonly { name: string; from: string; to: string }[];
}

/** Shaded stretches behind every row: days off for the team, holidays, and blocked windows. */
export function calendarBands(scale: Scale, cal: CalendarShading): Band[] {
  const holidays = new Map(cal.holidays.map((h) => [h.date, h.name]));
  const bands: Band[] = [];
  for (let i = 0; i < scale.days; i += 1) {
    const day = scale.origin.add({ days: i });
    const key = day.toString();
    const holiday = holidays.get(key);
    const weekend = !cal.workWeek.includes(day.dayOfWeek % 7);
    if (!holiday && !weekend) continue;
    const kind = holiday ? 'holiday' : 'weekend';
    const last = bands.at(-1);
    const x = i * scale.pxPerDay;
    if (!holiday && last?.kind === 'weekend' && last.x + last.width === x) {
      last.width += scale.pxPerDay;
    } else {
      bands.push({ x, width: scale.pxPerDay, kind, label: holiday ?? 'Weekend' });
    }
  }
  for (const w of cal.blockedWindows) {
    const x = xOf(scale, w.from);
    bands.push({ x, width: xOf(scale, w.to) + scale.pxPerDay - x, kind: 'blocked', label: w.name });
  }
  return bands;
}

/** Stretches of a person's unavailable time, for shading their task rows. */
export function timeOffBands(scale: Scale, ranges: readonly { from: string; to: string }[]) {
  return ranges.map((r) => {
    const x = xOf(scale, r.from);
    return { x, width: xOf(scale, r.to) + scale.pxPerDay - x };
  });
}

export interface Ticks {
  months: { x: number; width: number; label: string }[];
  /** Day numbers, or each week's Monday; empty at month zoom. */
  marks: { x: number; label: string }[];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function ticks(scale: Scale, zoom: Zoom): Ticks {
  const months: Ticks['months'] = [];
  const marks: Ticks['marks'] = [];
  for (let i = 0; i < scale.days; i += 1) {
    const day = scale.origin.add({ days: i });
    const x = i * scale.pxPerDay;
    const last = months.at(-1);
    if (last && day.day !== 1) last.width += scale.pxPerDay;
    else months.push({ x, width: scale.pxPerDay, label: `${MONTHS[day.month - 1]} ${day.year}` });
    if (zoom === 'day') marks.push({ x, label: String(day.day) });
    else if (zoom === 'week' && day.dayOfWeek === 1)
      marks.push({ x, label: `${day.month}/${day.day}` });
  }
  return { months, marks };
}
