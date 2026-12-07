import { applyActuals } from '@planner/scheduler';
import type { Project } from '@planner/schema';

export type Task = Project['tasks'][number];
type IdMaker = () => string;
const uuid: IdMaker = () => crypto.randomUUID();

/** "CP-1.03": the project prefix, the workstream number and the next two-digit sequence in it. */
export function nextTaskCode(project: Project, workstreamId: string): string {
  const ws = project.workstreams.find((w) => w.id === workstreamId);
  const used = project.tasks
    .filter((t) => t.workstreamId === workstreamId)
    .map((t) => Number(/\.(\d+)$/.exec(t.code)?.[1] ?? 0));
  const seq = String(Math.max(0, ...used) + 1).padStart(2, '0');
  return `${project.idPrefix}-${ws?.num ?? 0}.${seq}`;
}

export function addWorkstream(
  project: Project,
  name: string,
  newId: IdMaker = uuid,
): { project: Project; workstreamId: string } {
  const workstreamId = newId();
  const num = Math.max(0, ...project.workstreams.map((w) => w.num)) + 1;
  return {
    project: { ...project, workstreams: [...project.workstreams, { id: workstreamId, num, name }] },
    workstreamId,
  };
}

/** A new task at the end of a workstream (the first workstream, or a new "General" one). */
export function addTask(
  project: Project,
  workstreamId: string | null,
  newId: IdMaker = uuid,
): { project: Project; taskId: string } {
  let base = project;
  let ws = workstreamId ?? base.workstreams[0]?.id ?? null;
  if (!ws) ({ project: base, workstreamId: ws } = addWorkstream(base, 'General', newId));
  const task: Task = {
    id: newId(),
    code: nextTaskCode(base, ws),
    name: 'New task',
    workstreamId: ws,
    priority: null,
    status: 'Not started',
    ownerAlias: null,
    alsoInvolved: [],
    milestoneIds: [],
    loe: null,
    remaining: null,
    predecessorIds: [],
    start: { mode: 'auto', date: null },
    end: { mode: 'auto', date: null },
    actualStart: null,
    actualFinish: null,
    notes: '',
  };
  return { project: { ...base, tasks: [...base.tasks, task] }, taskId: task.id };
}

/**
 * Changes one task the way the server will: actual dates follow status changes. Giving a task an
 * owner who isn't on the project yet adds them as a full-time member (Resources manages capacity
 * from Phase 6).
 */
export function updateTask(
  project: Project,
  taskId: string,
  patch: Partial<Task>,
  today: string,
): Project {
  const before = project.tasks.find((t) => t.id === taskId);
  if (!before) return project;
  const [after] = applyActuals([before], [{ ...before, ...patch }], today);
  const owner = after!.ownerAlias;
  const members =
    owner && !project.members.some((m) => m.alias === owner)
      ? [...project.members, { alias: owner, capacity: 1 }]
      : project.members;
  return {
    ...project,
    members,
    tasks: project.tasks.map((t) => (t.id === taskId ? after! : t)),
  };
}

/** Removes a task and any predecessor links that pointed at it. */
export function deleteTask(project: Project, taskId: string): Project {
  return {
    ...project,
    tasks: project.tasks
      .filter((t) => t.id !== taskId)
      .map((t) => ({ ...t, predecessorIds: t.predecessorIds.filter((p) => p !== taskId) })),
    raid: project.raid.map((r) => ({
      ...r,
      relatedTaskIds: r.relatedTaskIds.filter((id) => id !== taskId),
    })),
  };
}

/** Everything that waits, directly or through other tasks, on this one. Can't be its predecessor. */
export function dependentsOf(project: Project, taskId: string): Set<string> {
  const found = new Set<string>();
  const queue = [taskId];
  while (queue.length > 0) {
    const current = queue.pop()!;
    for (const t of project.tasks) {
      if (t.predecessorIds.includes(current) && !found.has(t.id)) {
        found.add(t.id);
        queue.push(t.id);
      }
    }
  }
  return found;
}

/**
 * After a save succeeds while the person kept typing: keep their newer edits, but take the
 * server's actual dates for any task whose actual dates they hadn't touched since we sent it.
 */
export function rebaseOnSaved(draft: Project, sent: Project, saved: Project): Project {
  const sentById = new Map(sent.tasks.map((t) => [t.id, t]));
  const savedById = new Map(saved.tasks.map((t) => [t.id, t]));
  return {
    ...draft,
    revision: saved.revision,
    lastChange: saved.lastChange,
    tasks: draft.tasks.map((t) => {
      const was = sentById.get(t.id);
      const now = savedById.get(t.id);
      if (!was || !now) return t;
      return {
        ...t,
        actualStart: t.actualStart === was.actualStart ? now.actualStart : t.actualStart,
        actualFinish: t.actualFinish === was.actualFinish ? now.actualFinish : t.actualFinish,
      };
    }),
  };
}

type Milestone = Project['milestones'][number];
export type { Milestone };

/** M1, M2, ...: the next number after the highest one used. */
export function nextMilestoneCode(project: Project): string {
  const used = project.milestones.map((m) => Number(/^M(\d+)$/.exec(m.code)?.[1] ?? 0));
  return `M${Math.max(0, ...used) + 1}`;
}

export function addMilestone(
  project: Project,
  newId: IdMaker = uuid,
): { project: Project; milestoneId: string } {
  const milestone: Milestone = {
    id: newId(),
    code: nextMilestoneCode(project),
    name: 'New milestone',
    acceptance: '',
    notes: '',
    ownerAlias: null,
    target: null,
    confidence: null,
  };
  return {
    project: { ...project, milestones: [...project.milestones, milestone] },
    milestoneId: milestone.id,
  };
}

export function updateMilestone(project: Project, id: string, patch: Partial<Milestone>): Project {
  return {
    ...project,
    milestones: project.milestones.map((m) => (m.id === id ? { ...m, ...patch } : m)),
  };
}

/** Removes a milestone, unlinks its tasks, and stops it being the launch milestone. */
export function deleteMilestone(project: Project, id: string): Project {
  return {
    ...project,
    launchMilestoneId: project.launchMilestoneId === id ? null : project.launchMilestoneId,
    milestones: project.milestones.filter((m) => m.id !== id),
    tasks: project.tasks.map((t) => ({
      ...t,
      milestoneIds: t.milestoneIds.filter((m) => m !== id),
    })),
  };
}

export type ProjectDetails = Pick<
  Project,
  'name' | 'description' | 'idPrefix' | 'startDate' | 'targetLaunch' | 'launchMilestoneId'
>;

export const updateDetails = (project: Project, patch: Partial<ProjectDetails>): Project => ({
  ...project,
  ...patch,
});

export const tasksOwnedBy = (project: Project, alias: string): number =>
  project.tasks.filter((t) => t.ownerAlias === alias).length;

export function addMember(project: Project, alias: string, capacity = 1): Project {
  if (project.members.some((m) => m.alias === alias)) return project;
  return { ...project, members: [...project.members, { alias, capacity }] };
}

export function setCapacity(project: Project, alias: string, capacity: number): Project {
  return {
    ...project,
    members: project.members.map((m) => (m.alias === alias ? { ...m, capacity } : m)),
  };
}

/** A member who still owns tasks can't be removed: those tasks would have no one working on them. */
export function removeMember(project: Project, alias: string): Project {
  if (tasksOwnedBy(project, alias) > 0) return project;
  return { ...project, members: project.members.filter((m) => m.alias !== alias) };
}
