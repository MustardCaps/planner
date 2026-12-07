import {
  toPlainDate,
  type HistoryLine,
  type Project,
  type StatusFacts,
  type StatusSections,
} from '@planner/schema';
import type { WorkCalendar } from './calendar.js';
import { fmt } from './format.js';
import { isOpen, severityOf } from './health.js';
import type { Calculation } from './types.js';

type RaidItem = Project['raid'][number];
type Tasks = Record<string, { finish: string | null }>;

export interface Slip {
  code: string;
  name: string;
  /** Working days later than the active baseline said. */
  days: number;
}

/** Tasks forecast to finish later than the active baseline said, worst first. */
export function slipsOf(
  project: Pick<Project, 'tasks' | 'baselines'>,
  tasks: Tasks,
  cal: WorkCalendar,
): Slip[] {
  const baseline = project.baselines.find((b) => b.active);
  if (!baseline) return [];
  return project.tasks
    .flatMap((t): Slip[] => {
      const was = baseline.items[t.id]?.finish;
      const now = tasks[t.id]?.finish;
      if (t.status === 'Done' || !was || !now || now <= was) return [];
      return [
        {
          code: t.code,
          name: t.name,
          days: cal.workingDaysBetween(toPlainDate(was), toPlainDate(now)),
        },
      ];
    })
    .sort((a, b) => b.days - a.days);
}

/** The Monday of the week a date falls in, as YYYY-MM-DD. */
export function mondayOf(date: string): string {
  const d = toPlainDate(date);
  return d.subtract({ days: d.dayOfWeek - 1 }).toString();
}

export const endOfWeek = (weekOf: string): string =>
  toPlainDate(weekOf).add({ days: 6 }).toString();

const within = (date: string | null, from: string, to: string) =>
  date !== null && date >= from && date <= to;

const raidRef = (r: RaidItem) => ({
  code: r.code,
  type: r.type,
  description: r.description,
  severity: severityOf(r),
});

/**
 * What happened in one week (Monday to Sunday), from the plan as it stands. New and escalated
 * RAID items come from History, because the items themselves don't record when they were added.
 */
export function statusFacts(
  project: Pick<Project, 'tasks' | 'milestones' | 'baselines' | 'raid' | 'targetLaunch'>,
  calc: Pick<Calculation, 'tasks' | 'milestones' | 'project'>,
  cal: WorkCalendar,
  weekOf: string,
  history: readonly HistoryLine[],
): StatusFacts {
  const to = endOfWeek(weekOf);
  const inWeek = history.filter((h) => within(h.at.slice(0, 10), weekOf, to));
  const changes = inWeek.flatMap((h) => h.changes);
  const addedIds = new Set(
    changes.flatMap((c) => {
      const m = /^raid\[([^\]]+)\]$/.exec(c.path);
      return m && c.old === null && c.new !== null ? [m[1]!] : [];
    }),
  );
  const escalatedIds = new Set(
    changes.flatMap((c) => {
      const m = /^raid\[([^\]]+)\]\.escalated$/.exec(c.path);
      return m && c.new === true ? [m[1]!] : [];
    }),
  );
  const p = calc.project;
  return {
    weekOf,
    health: p.health,
    healthReason: p.healthReason,
    percentComplete: p.percentComplete,
    launch: {
      forecast: p.launchForecast?.date ?? null,
      kind: p.launchForecast?.kind ?? 'none',
      target: project.targetLaunch,
      varianceWd: p.varianceWd,
    },
    milestones: project.milestones.map((m) => {
      const f = calc.milestones[m.id];
      return {
        code: m.code,
        name: m.name,
        forecast: f?.forecast ?? null,
        kind: f?.kind ?? 'none',
        variance: f?.variance ?? null,
      };
    }),
    finished: project.tasks
      .filter((t) => within(t.actualFinish, weekOf, to))
      .map((t) => ({ code: t.code, name: t.name })),
    started: project.tasks
      .filter((t) => within(t.actualStart, weekOf, to))
      .map((t) => ({ code: t.code, name: t.name })),
    slips: slipsOf(project, calc.tasks, cal),
    newRaid: project.raid.filter((r) => addedIds.has(r.id)).map(raidRef),
    escalatedRaid: project.raid
      .filter((r) => isOpen(r) && (escalatedIds.has(r.id) || (r.escalated && addedIds.has(r.id))))
      .map(raidRef),
  };
}

const list = (items: string[]) => items.join('\n');

/** The first text of a new draft: facts as plain lines, for the person to edit. */
export function draftSections(f: StatusFacts): StatusSections {
  const highlights = [
    ...f.finished.map((t) => `Finished ${t.code} ${t.name}`),
    ...f.started.map((t) => `Started ${t.code} ${t.name}`),
  ];
  const lowlights = [
    ...f.slips.map((s) => `${s.code} ${s.name} is ${s.days} working days later than the baseline`),
    ...f.newRaid.map(
      (r) =>
        `New ${r.type.toLowerCase()} ${r.code}${r.severity ? ` (${r.severity})` : ''}: ${r.description}`,
    ),
    ...f.escalatedRaid.map((r) => `Escalated ${r.code}: ${r.description}`),
  ];
  if (f.launch.forecast && f.launch.target && f.launch.forecast > f.launch.target)
    lowlights.unshift(
      `Launch forecast ${fmt(f.launch.forecast)} is after the target ${fmt(f.launch.target)}`,
    );
  return { highlights: list(highlights), lowlights: list(lowlights), asks: '' };
}
