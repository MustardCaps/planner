import type { Baseline, Project } from '@planner/schema';
import type { Calculation } from '@planner/scheduler';
import { HttpError } from '../errors.js';

/** What a baseline records: the launch forecast and every task's and milestone's dates right now. */
export function snapshotOf(calc: Calculation): Pick<Baseline, 'launch' | 'items'> {
  const items: Baseline['items'] = {};
  for (const [id, t] of Object.entries(calc.tasks))
    items[id] = { start: t.start, finish: t.finish };
  for (const [id, m] of Object.entries(calc.milestones))
    items[id] = { start: null, finish: m.forecast };
  return { launch: calc.project.launchForecast?.date ?? null, items };
}

/** A new baseline becomes the active one. */
export function withNewBaseline(
  project: Project,
  made: Pick<Baseline, 'id' | 'label' | 'setBy' | 'setAt' | 'launch' | 'items'>,
): Baseline[] {
  return [...project.baselines.map((b) => ({ ...b, active: false })), { ...made, active: true }];
}

function find(project: Project, id: string): Baseline {
  const found = project.baselines.find((b) => b.id === id);
  if (!found) throw new HttpError(404, 'Baseline not found');
  return found;
}

export function withActiveBaseline(project: Project, id: string): Baseline[] {
  find(project, id);
  return project.baselines.map((b) => ({ ...b, active: b.id === id }));
}

export function withoutBaseline(project: Project, id: string): Baseline[] {
  find(project, id);
  return project.baselines.filter((b) => b.id !== id);
}
