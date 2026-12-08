import type { ComputedDoc, MovedDate, Project } from '@planner/schema';

type Calc = Pick<ComputedDoc, 'tasks' | 'milestones' | 'project'>;
const LIMIT = 200;

/**
 * Every date that differs between two scheduler runs of the same project, with the scheduler's
 * reason for the new date. Tasks and milestones that exist in only one run aren't "moved".
 */
export function movedDates(project: Project, before: Calc, after: Calc): MovedDate[] {
  const out: MovedDate[] = [];
  const base = { projectId: project.id, projectName: project.name };
  for (const t of project.tasks) {
    const b = before.tasks[t.id];
    const a = after.tasks[t.id];
    if (!b || !a) continue;
    for (const field of ['start', 'finish'] as const) {
      if (b[field] !== a[field])
        out.push({
          ...base,
          kind: 'task',
          code: t.code,
          name: t.name,
          field,
          from: b[field],
          to: a[field],
          why: a.why || null,
        });
    }
  }
  for (const m of project.milestones) {
    const b = before.milestones[m.id];
    const a = after.milestones[m.id];
    if (b && a && b.forecast !== a.forecast)
      out.push({
        ...base,
        kind: 'milestone',
        code: m.code,
        name: m.name,
        field: 'forecast',
        from: b.forecast,
        to: a.forecast,
        why: a.reason,
      });
  }
  const bl = before.project.launchForecast;
  const al = after.project.launchForecast;
  if (bl && al && bl.date !== al.date)
    out.push({
      ...base,
      kind: 'launch',
      code: '',
      name: 'Launch',
      field: 'forecast',
      from: bl.date,
      to: al.date,
      why: al.reason,
    });
  return out.slice(0, LIMIT);
}
