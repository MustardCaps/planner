import type { HistoryLine, Project } from '@planner/schema';

export interface HistoryFilters {
  by: string;
  via: string;
  /** The part of the plan: "tasks", "milestones", "raid", … or "" for all. */
  area: string;
  text: string;
}
export const NO_HISTORY_FILTERS: HistoryFilters = { by: '', via: '', area: '', text: '' };

export interface ChangeRow {
  key: string;
  revision: number;
  byAlias: string;
  by: string;
  at: string;
  via: string;
  area: string;
  /** What changed, e.g. "Task CP-1.02 · Estimate". */
  what: string;
  old: string;
  next: string;
}

const AREAS: Record<string, string> = {
  tasks: 'Task',
  milestones: 'Milestone',
  raid: 'RAID item',
  workstreams: 'Workstream',
  members: 'Member',
  baselines: 'Baseline',
  weeklyStatus: 'Weekly status',
};
const FIELDS: Record<string, string> = {
  loe: 'Estimate',
  remaining: 'Remaining',
  ownerAlias: 'Owner',
  predecessorIds: 'Predecessors',
  milestoneIds: 'Milestones',
  isPrivate: 'Private',
  idPrefix: 'ID prefix',
  startDate: 'Start date',
  targetLaunch: 'Target launch',
  launchMilestoneId: 'Launch milestone',
};

const titleCase = (s: string) => s.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

/** A value as one short line of text. */
export function showValue(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  const json = JSON.stringify(v);
  return json.length > 120 ? `${json.slice(0, 117)}…` : json;
}

/** "tasks[abc].loe" → area "tasks", what "Task CP-1.02 · Estimate", using the project's current names. */
export function describePath(path: string, project: Project | undefined) {
  if (path === '') return { area: 'project', what: 'The project' };
  const m = /^([A-Za-z]+)(?:\[([^\]]+)\])?(?:\.(.+))?$/.exec(path);
  if (!m) return { area: 'project', what: path };
  const [, head = '', id, field] = m;
  const label = AREAS[head];
  if (!label) return { area: 'project', what: FIELDS[path] ?? titleCase(path) };
  const record = id
    ? (
        project?.[head as 'tasks'] as { id: string; code?: string; name?: string }[] | undefined
      )?.find((x) => x.id === id)
    : undefined;
  const name = record?.code ?? record?.name ?? (id ? `${id.slice(0, 8)}…` : '');
  const what = [
    `${label}${name ? ` ${name}` : ''}`,
    field ? (FIELDS[field] ?? titleCase(field)) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return { area: head, what };
}

/** One row per field change, newest first. */
export function historyRows(
  lines: readonly HistoryLine[],
  project: Project | undefined,
  nameOf: (alias: string) => string,
): ChangeRow[] {
  return [...lines]
    .sort((a, b) => b.revision - a.revision)
    .flatMap((line) =>
      (line.changes.length > 0 ? line.changes : [{ path: '', old: null, new: null }]).map(
        (c, i): ChangeRow => ({
          key: `${line.revision}-${i}`,
          revision: line.revision,
          byAlias: line.by,
          by: nameOf(line.by),
          at: line.at,
          via: line.via,
          ...describePath(c.path, project),
          old: showValue(c.old),
          next: showValue(c.new),
        }),
      ),
    );
}

export function filterRows(rows: readonly ChangeRow[], f: HistoryFilters): ChangeRow[] {
  const text = f.text.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!f.by || r.byAlias === f.by) &&
      (!f.via || r.via === f.via) &&
      (!f.area || r.area === f.area) &&
      (!text || `${r.what} ${r.old} ${r.next}`.toLowerCase().includes(text)),
  );
}
