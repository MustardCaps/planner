import { toPlainDate } from '@planner/schema';
import { WorkCalendar } from './calendar.js';
import { topologicalOrder } from './graph.js';
import { dailyLoadOf, warnOverAllocation } from './load.js';
import { scheduleDone, scheduleOpen, type Predecessor } from './task.js';
import type { DailyLoad, ScheduleInput, TaskCalc } from './types.js';

export interface TaskSchedule {
  calcs: Map<string, TaskCalc>;
  load: DailyLoad;
  capacity: Map<string, number>;
  cal: WorkCalendar;
}

/**
 * Schedules every task in dependency order. Throws CycleError (naming the tasks) on a loop.
 * Pure and deterministic: the same input always gives the same dates.
 */
export function scheduleTasks(input: ScheduleInput): TaskSchedule {
  const { project } = input;
  const cal = new WorkCalendar(input.calendar);
  const capacity = new Map(project.members.map((m) => [m.alias, m.capacity]));
  const ctx = {
    cal,
    today: toPlainDate(input.today),
    projectStart: toPlainDate(project.startDate),
    capacity,
    previousFinishes: input.previousFinishes ?? {},
  };
  const byId = new Map(project.tasks.map((t) => [t.id, t]));
  const calcs = new Map<string, TaskCalc>();

  for (const id of topologicalOrder(project.tasks)) {
    const t = byId.get(id)!;
    if (t.status === 'Done') {
      calcs.set(id, scheduleDone(ctx, t));
      continue;
    }
    const preds: Predecessor[] = t.predecessorIds.flatMap((p) => {
      const pt = byId.get(p);
      const calc = calcs.get(p);
      return pt && calc ? [{ code: pt.code, calc }] : [];
    });
    calcs.set(id, scheduleOpen(ctx, t, preds));
  }

  const load = dailyLoadOf(calcs.values());
  warnOverAllocation(calcs, load, capacity);
  return { calcs, load, capacity, cal };
}
