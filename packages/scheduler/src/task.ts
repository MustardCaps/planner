import { Temporal, toPlainDate, type PlainDate, type Project } from '@planner/schema';
import type { WorkCalendar } from './calendar.js';
import { fmt, percent, plural, unique } from './format.js';
import type { TaskCalc } from './types.js';
import { walkEffort } from './walk.js';

type Task = Project['tasks'][number];
const cmp = Temporal.PlainDate.compare;
const later = (a: PlainDate, b: PlainDate): PlainDate => (cmp(a, b) >= 0 ? a : b);

export interface TaskContext {
  cal: WorkCalendar;
  today: PlainDate;
  projectStart: PlainDate;
  /** Capacity on this project by alias. */
  capacity: ReadonlyMap<string, number>;
  previousFinishes: Readonly<Record<string, string>>;
}

export interface Predecessor {
  code: string;
  calc: TaskCalc;
}

/** A Done task keeps its actual dates. Without an actual finish we fall back, and say so. */
export function scheduleDone(ctx: TaskContext, t: Task): TaskCalc {
  const warnings: string[] = [];
  let finish = t.actualFinish;
  if (!finish) {
    finish = ctx.previousFinishes[t.id] ?? t.actualStart ?? ctx.today.toString();
    warnings.push(`${t.code} is Done but has no actual finish date; using ${fmt(finish)}`);
  }
  const start = t.actualStart ?? finish;
  return {
    out: {
      start,
      finish,
      kind: 'concrete',
      reason: null,
      warnings,
      why: `Done: started ${fmt(start)}, finished ${fmt(finish)}.`,
    },
    owner: t.ownerAlias,
    after: toPlainDate(finish),
    waitingOn: [],
    effort: [],
  };
}

/** Schedules one task that isn't Done, given its predecessors' results. */
export function scheduleOpen(ctx: TaskContext, t: Task, preds: Predecessor[]): TaskCalc {
  const alias = t.ownerAlias;
  const capacity = alias ? ctx.capacity.get(alias) : undefined;
  const effort = t.remaining ?? t.loe; // remaining defaults to the estimate
  const who = alias ?? 'the team';

  // ---- earliest start: the latest of project start, today, and the day after the last predecessor
  const driver = preds
    .filter((p) => p.calc.after)
    .reduce<Predecessor | null>(
      (best, p) => (!best || cmp(p.calc.after!, best.calc.after!) > 0 ? p : best),
      null,
    );
  const base = later(ctx.projectStart, ctx.today);
  const afterPred = driver ? driver.calc.after!.add({ days: 1 }) : null;
  const floor = afterPred ? later(base, afterPred) : base;
  const earliest = ctx.cal.nextWorkingDay(floor, alias) ?? floor;
  const startWhy = explainStart(ctx, earliest, floor, afterPred, driver, who);

  // ---- no forecast: say exactly why
  const problems: string[] = [];
  if (effort === null) problems.push('has no estimate');
  if (!alias) problems.push('has no owner');
  else if (capacity === undefined)
    problems.push(`has an owner (${alias}) who is not on the project`);
  else if (capacity <= 0) problems.push(`has an owner (${alias}) with no capacity on this project`);
  const none = (reason: string): TaskCalc => ({
    out: {
      start: earliest.toString(),
      finish: null,
      kind: 'none',
      reason,
      warnings: [],
      why: `No forecast: ${reason}. ${startWhy}.`,
    },
    owner: alias,
    after: earliest,
    waitingOn: [reason],
    effort: [],
  });
  if (problems.length > 0) return none(`${t.code} ${problems.join(' and ')}`);

  // ---- start
  const warnings: string[] = [];
  let begin = earliest;
  let startPart = startWhy;
  if (t.status === 'Not started' && t.start.mode === 'pinned' && t.start.date) {
    const pinned = toPlainDate(t.start.date);
    if (driver && cmp(pinned, driver.calc.after!) <= 0) {
      warnings.push(
        `Pinned before a predecessor: ${fmt(pinned)} is not after ${driver.code}, which finishes ${fmt(driver.calc.after!)}`,
      );
    }
    begin = ctx.cal.nextWorkingDay(pinned, alias) ?? pinned;
    if (cmp(begin, pinned) !== 0) {
      warnings.push(
        `Pinned start is a non-working day: ${fmt(pinned)} is not a working day for ${who}; work begins ${fmt(begin)}`,
      );
    }
    startPart = `Start is pinned to ${fmt(pinned)}${cmp(begin, pinned) === 0 ? '' : `, so work begins ${fmt(begin)}`}`;
  }
  const inProgress = t.status === 'In progress' || t.status === 'Blocked';
  const start = inProgress && t.actualStart ? toPlainDate(t.actualStart) : begin;
  if (inProgress) {
    startPart = `Started ${fmt(start)}; the remaining ${plural(effort!, 'working day')} are scheduled from ${fmt(begin)}`;
  }

  // ---- finish: walk the owner's working days, adding their capacity each day
  const walk = walkEffort(ctx.cal, alias, capacity!, begin, effort!);
  if (!walk) return none(`${t.code}'s owner ${alias} has no working day within 5 years`);
  let finish = walk.finish;
  let finishPart = `Finish ${fmt(finish)}: ${plural(effort!, 'working day')} of effort at ${percent(capacity!)} capacity`;

  if (t.end.mode === 'pinned' && t.end.date) {
    const pinnedEnd = toPlainDate(t.end.date);
    if (cmp(pinnedEnd, start) < 0) {
      warnings.push(
        `Pinned end is before start: ${fmt(pinnedEnd)} is before ${fmt(start)}, so it is ignored`,
      );
    } else {
      finish = pinnedEnd; // kept as is, even on a non-working day: it's a deadline
      finishPart = `Finish is pinned to ${fmt(pinnedEnd)}`;
      if (cmp(walk.finish, pinnedEnd) > 0) {
        const room = capacity! * ctx.cal.workingDaysIn(begin, pinnedEnd, alias);
        warnings.push(
          `Pinned end is too tight: ${plural(effort!, 'working day')} of effort needs until ${fmt(walk.finish)}, but ${who} can fit ${Number(room.toFixed(2))} by ${fmt(pinnedEnd)}`,
        );
      }
    }
  }

  const waitingOn = unique(preds.flatMap((p) => p.calc.waitingOn));
  const earliestPossible = waitingOn.length > 0;
  return {
    out: {
      start: start.toString(),
      finish: finish.toString(),
      kind: earliestPossible ? 'earliestPossible' : 'concrete',
      reason: earliestPossible
        ? `depends on a task with no forecast: ${waitingOn.join('; ')}`
        : null,
      warnings,
      why: `${earliestPossible ? 'Earliest possible. ' : ''}${startPart}. ${finishPart}.`,
    },
    owner: alias,
    after: finish,
    waitingOn,
    effort: walk.days,
  };
}

function explainStart(
  ctx: TaskContext,
  earliest: PlainDate,
  floor: PlainDate,
  afterPred: PlainDate | null,
  driver: Predecessor | null,
  who: string,
): string {
  let cause: string;
  if (driver && afterPred && cmp(floor, afterPred) === 0) {
    cause =
      driver.calc.out.kind === 'none'
        ? `${driver.code} (latest predecessor) has no forecast and can start no earlier than ${fmt(driver.calc.after!)}`
        : `${driver.code} (latest predecessor) finishes ${fmt(driver.calc.after!)}`;
  } else if (cmp(floor, ctx.today) === 0 && cmp(ctx.today, ctx.projectStart) > 0) {
    cause = `today is ${fmt(ctx.today)}`;
  } else {
    cause = `the project starts ${fmt(ctx.projectStart)}`;
  }
  const roll =
    cmp(earliest, floor) === 0
      ? ''
      : `; that is not a working day for ${who}, so the next is ${fmt(earliest)}`;
  return `Earliest start is ${fmt(earliest)} because ${cause}${roll}`;
}
