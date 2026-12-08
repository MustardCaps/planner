import { isOpen, severityOf } from '@planner/scheduler';
import type { ComputedDoc, HistoryLine, Project, ProjectCard } from '@planner/schema';

/** What GET /projects/:id returns. */
export interface Loaded {
  project: Project;
  computed: ComputedDoc;
}
export interface Filters {
  status?: string | undefined;
  owner?: string | undefined;
  workstream?: string | undefined;
  milestone?: string | undefined;
  includeDone?: boolean | undefined;
}

const same = (a: string | null | undefined, b: string) =>
  (a ?? '').trim().toLowerCase() === b.trim().toLowerCase();
const RANK = { High: 3, Medium: 2, Low: 1 } as const;

export const cardView = (c: ProjectCard) => ({
  id: c.id,
  name: c.name,
  owner: c.ownerAlias,
  yourRole: c.membership,
  private: c.isPrivate,
  health: c.health,
  healthReason: c.healthReason,
  percentComplete: c.percentComplete,
  launchForecast: c.launchForecast,
  varianceWorkingDays: c.varianceWd,
});

function codeOf(p: Project, id: string): string {
  return p.tasks.find((t) => t.id === id)?.code ?? id;
}

export function taskRow({ project: p, computed: c }: Loaded, t: Project['tasks'][number]) {
  const s = c.tasks[t.id];
  return {
    code: t.code,
    name: t.name,
    workstream: p.workstreams.find((w) => w.id === t.workstreamId)?.name ?? null,
    status: t.status,
    owner: t.ownerAlias,
    priority: t.priority,
    estimateDays: t.loe,
    remainingDays: t.remaining,
    start: s?.start ?? null,
    finish: s?.finish ?? null,
    forecast: s?.kind ?? 'none',
    reason: s?.reason ?? null,
    waitsOn: t.predecessorIds.map((id) => codeOf(p, id)),
    milestones: t.milestoneIds.flatMap((id) => p.milestones.find((m) => m.id === id)?.code ?? []),
    warnings: s?.warnings ?? [],
  };
}

export function workPlan(l: Loaded, f: Filters) {
  const ws = f.workstream;
  const ms = f.milestone;
  return l.project.tasks
    .filter((t) => f.includeDone || f.status || t.status !== 'Done')
    .filter((t) => !f.status || same(t.status, f.status))
    .filter((t) => !f.owner || same(t.ownerAlias, f.owner))
    .filter((t) => {
      if (!ws) return true;
      const w = l.project.workstreams.find((x) => x.id === t.workstreamId);
      return !!w && (w.id === ws || same(w.name, ws));
    })
    .filter(
      (t) =>
        !ms ||
        t.milestoneIds.some((id) => {
          const m = l.project.milestones.find((x) => x.id === id);
          return !!m && (m.id === ms || same(m.code, ms) || same(m.name, ms));
        }),
    )
    .map((t) => taskRow(l, t));
}

export function taskDetail(l: Loaded, ref: string) {
  const t =
    l.project.tasks.find((x) => x.id === ref) ?? l.project.tasks.find((x) => same(x.code, ref));
  if (!t) return null;
  return {
    ...taskRow(l, t),
    why: l.computed.tasks[t.id]?.why ?? '',
    alsoInvolved: t.alsoInvolved,
    pinnedStart: t.start.mode === 'pinned' ? t.start.date : null,
    pinnedEnd: t.end.mode === 'pinned' ? t.end.date : null,
    actualStart: t.actualStart,
    actualFinish: t.actualFinish,
    notes: t.notes,
    requiredBy: l.project.tasks.filter((x) => x.predecessorIds.includes(t.id)).map((x) => x.code),
    relatedRaid: l.project.raid.filter((r) => r.relatedTaskIds.includes(t.id)).map((r) => r.code),
  };
}

export function milestonesView({ project: p, computed: c }: Loaded) {
  return p.milestones.map((m) => {
    const f = c.milestones[m.id];
    return {
      code: m.code,
      name: m.name,
      owner: m.ownerAlias,
      target: m.target,
      baseline: p.baselines.find((b) => b.active)?.items[m.id]?.finish ?? null,
      forecast: f?.forecast ?? null,
      forecastKind: f?.kind ?? 'none',
      reason: f?.reason ?? null,
      varianceWorkingDays: f?.variance ?? null,
      confidence: m.confidence,
      acceptance: m.acceptance,
      warnings: f?.warnings ?? [],
    };
  });
}

export function resourcesView({ project: p, computed: c }: Loaded) {
  return p.members.map((m) => {
    const open = p.tasks.filter((t) => t.ownerAlias === m.alias && t.status !== 'Done');
    const finishes = open.flatMap((t) => c.tasks[t.id]?.finish ?? []).sort();
    return {
      person: m.alias,
      capacity: m.capacity,
      openTasks: open.length,
      remainingDays: open.reduce((n, t) => n + (t.remaining ?? t.loe ?? 0), 0),
      tasksWithoutEstimate: open.filter((t) => t.loe === null && t.remaining === null).length,
      lastFinish: finishes.at(-1) ?? null,
      warnings: open.flatMap((t) => (c.tasks[t.id]?.warnings ?? []).map((w) => `${t.code}: ${w}`)),
    };
  });
}

export function raidView(
  p: Project,
  f: { category?: string | undefined; includeClosed?: boolean | undefined },
) {
  return p.raid
    .filter((r) => !f.category || r.category === f.category)
    .filter((r) => f.includeClosed || isOpen(r))
    .map((r) => ({
      code: r.code,
      category: r.category,
      type: r.type,
      description: r.description,
      severity: severityOf(r),
      probability: r.probability,
      impact: r.impact,
      status: r.status,
      owner: r.ownerAlias,
      due: r.due,
      mitigation: r.mitigation,
      trigger: r.trigger,
      escalated: r.escalated,
      relatedTasks: r.relatedTaskIds.map((id) => codeOf(p, id)),
    }));
}

export function summaryView(l: Loaded) {
  const { project: p, computed: c } = l;
  const byStatus: Record<string, number> = {};
  for (const t of p.tasks) byStatus[t.status] = (byStatus[t.status] ?? 0) + 1;
  const baseline = p.baselines.find((b) => b.active);
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    owner: p.ownerAlias,
    health: c.project.health,
    healthReason: c.project.healthReason,
    percentComplete: c.project.percentComplete,
    launch: {
      target: p.targetLaunch,
      forecast: c.project.launchForecast,
      baseline: baseline ? { label: baseline.label, launch: baseline.launch } : null,
      varianceWorkingDays: c.project.varianceWd,
    },
    tasksByStatus: byStatus,
    milestones: milestonesView(l).map((m) => ({
      code: m.code,
      name: m.name,
      target: m.target,
      forecast: m.forecast,
      varianceWorkingDays: m.varianceWorkingDays,
    })),
    topRisks: raidView(p, {})
      .filter((r) => r.severity)
      .sort((a, b) => RANK[b.severity!] - RANK[a.severity!])
      .slice(0, 5),
    warnings: p.tasks.flatMap((t) => (c.tasks[t.id]?.warnings ?? []).map((w) => `${t.code}: ${w}`)),
  };
}

export function weeklyView(p: Project, weekOf?: string) {
  const weeks = [...p.weeklyStatus].sort((a, b) => b.weekOf.localeCompare(a.weekOf));
  return (weekOf ? weeks.filter((w) => w.weekOf === weekOf) : weeks.slice(0, 4)).map((w) => ({
    weekOf: w.weekOf,
    state: w.published ? 'published' : 'draft',
    sections: w.sections,
    publishedBy: w.snapshot?.publishedBy ?? null,
    publishedAt: w.snapshot?.publishedAt ?? null,
    facts: w.snapshot?.facts ?? null,
  }));
}

/** History lines at or after `since` (a date or an instant), newest first. */
export function changesSince(name: string, lines: HistoryLine[], since: string) {
  return lines
    .filter((l) => l.at >= since)
    .map((l) => ({
      project: name,
      projectId: l.projectId,
      revision: l.revision,
      at: l.at,
      by: l.by,
      via: l.via,
      changes: l.changes,
    }));
}
