import { formatShortDate } from '@planner/scheduler';
import type { Project } from '@planner/schema';
import type { Plan } from './useSchedule';
import type { Filters, GroupBy } from './useWorkPlanUi';

export type Task = Project['tasks'][number];

export interface GroupRow {
  kind: 'group';
  key: string;
  label: string;
  /** "2 tasks · 0 done · finish 11/25" */
  summary: string;
}
export interface TaskRow {
  kind: 'task';
  /** Unique even when a task shows under several milestones. */
  key: string;
  task: Task;
}
export type PlanRow = GroupRow | TaskRow;

export function filterTasks(tasks: readonly Task[], f: Filters, plan: Plan | null): Task[] {
  return tasks.filter((t) => {
    if (f.owner && (f.owner === '-' ? t.ownerAlias : t.ownerAlias !== f.owner)) return false;
    if (f.status && t.status !== f.status) return false;
    if (f.priority && (f.priority === '-' ? t.priority : t.priority !== f.priority)) return false;
    if (f.workstream && t.workstreamId !== f.workstream) return false;
    if (f.warningsOnly && !(plan?.tasks[t.id]?.warnings.length ?? 0)) return false;
    return true;
  });
}

interface Group {
  key: string;
  label: string;
  tasks: Task[];
}

function groupsOf(
  tasks: readonly Task[],
  by: GroupBy,
  project: Project,
  nameOf: (alias: string) => string,
): Group[] {
  if (by === 'none') return [{ key: 'all', label: 'All tasks', tasks: [...tasks] }];
  if (by === 'workstream') {
    return [...project.workstreams]
      .sort((a, b) => a.num - b.num)
      .map((w) => ({
        key: `ws:${w.id}`,
        label: `${w.num}. ${w.name}`,
        tasks: tasks.filter((t) => t.workstreamId === w.id),
      }));
  }
  if (by === 'owner') {
    const aliases = [...new Set(tasks.map((t) => t.ownerAlias).filter((a): a is string => !!a))];
    const named = aliases
      .map((a) => ({ alias: a, name: nameOf(a) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return [
      ...named.map(({ alias, name }) => ({
        key: `owner:${alias}`,
        label: name,
        tasks: tasks.filter((t) => t.ownerAlias === alias),
      })),
      { key: 'owner:-', label: 'Unassigned', tasks: tasks.filter((t) => !t.ownerAlias) },
    ];
  }
  return [
    ...project.milestones.map((m) => ({
      key: `ms:${m.id}`,
      label: `${m.code} ${m.name}`,
      tasks: tasks.filter((t) => t.milestoneIds.includes(m.id)),
    })),
    {
      key: 'ms:-',
      label: 'No milestone',
      tasks: tasks.filter(
        (t) => !t.milestoneIds.some((id) => project.milestones.some((m) => m.id === id)),
      ),
    },
  ];
}

export function groupSummary(tasks: readonly Task[], plan: Plan | null): string {
  const done = tasks.filter((t) => t.status === 'Done').length;
  const finishes = tasks.flatMap((t) => plan?.tasks[t.id]?.finish ?? []);
  const last = finishes.length ? finishes.reduce((a, b) => (a > b ? a : b)) : null;
  const count = `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}`;
  return `${count} · ${done} done · ${last ? `finish ${shortDate(last)}` : 'no finish yet'}`;
}

/** "11/25": month and day, without the weekday. */
const shortDate = (iso: string) => formatShortDate(iso).split(' ')[1]!;

/**
 * The visible rows in order: a header per group, then its tasks unless the group is collapsed.
 * Empty groups are left out, except while grouping by workstream with no filters on, where
 * an empty workstream is still worth seeing.
 */
export function buildRows(
  tasks: readonly Task[],
  by: GroupBy,
  project: Project,
  plan: Plan | null,
  collapsed: readonly string[],
  nameOf: (alias: string) => string,
  keepEmptyWorkstreams: boolean,
): PlanRow[] {
  const rows: PlanRow[] = [];
  for (const g of groupsOf(tasks, by, project, nameOf)) {
    if (g.tasks.length === 0 && !(keepEmptyWorkstreams && by === 'workstream')) continue;
    rows.push({ kind: 'group', key: g.key, label: g.label, summary: groupSummary(g.tasks, plan) });
    if (collapsed.includes(g.key)) continue;
    for (const task of g.tasks) rows.push({ kind: 'task', key: `${g.key}/${task.id}`, task });
  }
  return rows;
}
