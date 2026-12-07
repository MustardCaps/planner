import type { Project } from '@planner/schema';

type Task = Project['tasks'][number];

/** (LOE − remaining) / LOE as a fraction from 0 to 1; 1 when Done. Null when there is no estimate. */
export function taskPercentComplete(t: Task): number | null {
  if (t.status === 'Done') return 1;
  if (!t.loe) return null;
  const remaining = Math.min(t.loe, Math.max(0, t.remaining ?? t.loe));
  return (t.loe - remaining) / t.loe;
}

/** Project progress, 0 to 100: each task counts in proportion to its estimate. Null with no estimates. */
export function projectPercentComplete(tasks: readonly Task[]): number | null {
  let total = 0;
  let done = 0;
  for (const t of tasks) {
    if (!t.loe) continue;
    total += t.loe;
    done += t.loe * (taskPercentComplete(t) ?? 0);
  }
  return total > 0 ? Math.round((done / total) * 100) : null;
}
