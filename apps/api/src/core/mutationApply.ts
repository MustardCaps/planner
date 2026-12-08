import type { Mutation, Project } from '@planner/schema';
import { HttpError } from '../errors.js';

type Task = Project['tasks'][number];
type Raid = Project['raid'][number];
type Plan = Exclude<Mutation, { tool: 'add_time_off' | 'set_baseline' }>;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const bad = (message: string) => new HttpError(400, message);

/** A task by its id or its code (`CP-1.01`). */
export function findTask(p: Project, ref: string): Task {
  const t = p.tasks.find((x) => x.id === ref) ?? p.tasks.find((x) => same(x.code, ref));
  if (!t) throw bad(`No task "${ref}" in this project`);
  return t;
}

function findRaid(p: Project, ref: string): Raid {
  const r = p.raid.find((x) => x.id === ref) ?? p.raid.find((x) => same(x.code, ref));
  if (!r) throw bad(`No RAID item "${ref}" in this project`);
  return r;
}

/** "CP-1.03": the project prefix, the workstream number and the next two-digit sequence in it. */
function nextTaskCode(p: Project, workstreamId: string): string {
  const ws = p.workstreams.find((w) => w.id === workstreamId);
  const used = p.tasks
    .filter((t) => t.workstreamId === workstreamId)
    .map((t) => Number(/\.(\d+)$/.exec(t.code)?.[1] ?? 0));
  return `${p.idPrefix}-${ws?.num ?? 0}.${String(Math.max(0, ...used) + 1).padStart(2, '0')}`;
}

const RAID_KINDS = {
  'risk-issue': { prefix: 'R', type: 'Risk' },
  'decision-assumption': { prefix: 'D', type: 'Decision' },
  'external-dependency': { prefix: 'X', type: 'Dependency' },
} as const;

function nextRaidCode(p: Project, category: Raid['category']): string {
  const { prefix } = RAID_KINDS[category];
  const used = p.raid
    .filter((r) => r.category === category)
    .map((r) => Number(new RegExp(`^${prefix}-(\\d+)$`).exec(r.code)?.[1] ?? 0));
  return `${prefix}-${Math.max(0, ...used) + 1}`;
}

/** Only the fields that were given, so an omitted field leaves the stored value alone. */
function given<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** Is `target` reachable from `from` by following predecessor links? (Used to refuse loops early.) */
function waitsOn(p: Project, from: string, target: string): boolean {
  const seen = new Set<string>();
  const stack = [from];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (id === target) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...(p.tasks.find((t) => t.id === id)?.predecessorIds ?? []));
  }
  return false;
}

/**
 * Applies a plan mutation to a copy of the project. Pure: ids come from `newId`. Plan edits only;
 * actual dates follow status changes when the result is saved (or previewed). Throws a 400 for a
 * reference that doesn't exist or a change that would do nothing.
 */
export function applyToProject(p: Project, m: Plan, newId: () => string): Project {
  switch (m.tool) {
    case 'update_task': {
      const t = findTask(p, m.task);
      const patch = given({
        status: m.status,
        remaining: m.remaining,
        ownerAlias: m.ownerAlias,
        notes: m.notes,
      });
      if (Object.keys(patch).length === 0) throw bad('Nothing to change: give a field to update');
      const owner = patch.ownerAlias;
      const members =
        owner && !p.members.some((x) => x.alias === owner)
          ? [...p.members, { alias: owner, capacity: 1 }]
          : p.members;
      return {
        ...p,
        members,
        tasks: p.tasks.map((x) => (x.id === t.id ? { ...x, ...patch } : x)),
      };
    }
    case 'add_task': {
      let base = p;
      let ws = m.workstream
        ? p.workstreams.find((w) => w.id === m.workstream || same(w.name, m.workstream!))
        : p.workstreams[0];
      if (m.workstream && !ws) throw bad(`No workstream "${m.workstream}" in this project`);
      if (!ws) {
        ws = { id: newId(), num: 1, name: 'General' };
        base = { ...p, workstreams: [ws] };
      }
      const predecessorIds = (m.predecessors ?? []).map((r) => findTask(p, r).id);
      const task: Task = {
        id: newId(),
        code: nextTaskCode(base, ws.id),
        name: m.name,
        workstreamId: ws.id,
        priority: null,
        status: 'Not started',
        ownerAlias: m.ownerAlias ?? null,
        alsoInvolved: [],
        milestoneIds: [],
        loe: m.loe ?? null,
        remaining: m.loe ?? null,
        predecessorIds: [...new Set(predecessorIds)],
        start: { mode: 'auto', date: null },
        end: { mode: 'auto', date: null },
        actualStart: null,
        actualFinish: null,
        notes: m.notes ?? '',
      };
      const owner = task.ownerAlias;
      const members =
        owner && !base.members.some((x) => x.alias === owner)
          ? [...base.members, { alias: owner, capacity: 1 }]
          : base.members;
      return { ...base, members, tasks: [...base.tasks, task] };
    }
    case 'add_dependency': {
      const t = findTask(p, m.task);
      const pre = findTask(p, m.predecessor);
      if (t.id === pre.id) throw bad('A task cannot depend on itself');
      if (t.predecessorIds.includes(pre.id)) throw bad(`${t.code} already depends on ${pre.code}`);
      if (waitsOn(p, pre.id, t.id))
        throw bad(`${pre.code} already waits on ${t.code}, so that would make a loop`);
      return {
        ...p,
        tasks: p.tasks.map((x) =>
          x.id === t.id ? { ...x, predecessorIds: [...x.predecessorIds, pre.id] } : x,
        ),
      };
    }
    case 'add_raid_item': {
      const item: Raid = {
        id: newId(),
        code: nextRaidCode(p, m.category),
        category: m.category,
        type: m.type || RAID_KINDS[m.category].type,
        description: m.description,
        probability: m.probability ?? null,
        impact: m.impact ?? null,
        mitigation: m.mitigation ?? '',
        ownerAlias: m.ownerAlias ?? null,
        trigger: m.trigger ?? '',
        due: m.due ?? null,
        status: m.status ?? 'Open',
        escalated: m.escalated ?? false,
        relatedTaskIds: [],
      };
      return { ...p, raid: [...p.raid, item] };
    }
    case 'update_raid_item': {
      const r = findRaid(p, m.raid);
      const patch = given({
        type: m.type,
        description: m.description,
        probability: m.probability,
        impact: m.impact,
        mitigation: m.mitigation,
        ownerAlias: m.ownerAlias,
        trigger: m.trigger,
        due: m.due,
        status: m.status,
        escalated: m.escalated,
      });
      if (Object.keys(patch).length === 0) throw bad('Nothing to change: give a field to update');
      return { ...p, raid: p.raid.map((x) => (x.id === r.id ? { ...x, ...patch } : x)) };
    }
    case 'draft_weekly_status': {
      const existing = p.weeklyStatus.find((w) => w.weekOf === m.weekOf);
      const sections = { highlights: '', lowlights: '', asks: '', ...given(m.sections ?? {}) };
      if (existing?.published) throw new HttpError(409, 'That week is already published');
      return {
        ...p,
        weeklyStatus: existing
          ? p.weeklyStatus.map((w) =>
              w.weekOf === m.weekOf
                ? { ...w, sections: { ...w.sections, ...given(m.sections ?? {}) } }
                : w,
            )
          : [
              ...p.weeklyStatus,
              { weekOf: m.weekOf, draft: true, published: false, sections, snapshot: null },
            ],
      };
    }
  }
}
