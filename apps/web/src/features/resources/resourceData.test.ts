import { calculate } from '@planner/scheduler';
import { describe, expect, it } from 'vitest';
import { testProject } from '@/features/workplan/testProject';
import { resourcesOf } from './resourceData';

const calendar = { workWeek: [1, 2, 3, 4, 5], holidays: [], timeOff: [], blockedWindows: [] };
const TODAY = '2026-12-07'; // a Monday

describe('resourcesOf', () => {
  it('measures effort against the days available before the launch forecast', () => {
    const project = testProject();
    const plan = calculate({ project, calendar, today: TODAY });
    const r = resourcesOf(project, plan, TODAY, calendar);
    expect(r.window?.from).toBe(TODAY);
    expect(r.window?.to).toBe(plan.project.launchForecast?.date);
    const blake = r.people.find((p) => p.alias === 'blake')!;
    expect(blake.availableDays).toBeGreaterThan(0);
    expect(blake.remainingDays).toBeGreaterThan(0);
    expect(blake.allocation).toBeCloseTo(blake.remainingDays / blake.availableDays);
    expect(r.weeks[0]).toBe(TODAY);
    expect(r.weekly['blake']).toBeDefined();
  });

  it('has no window when the launch has no forecast', () => {
    const project = testProject({ tasks: [] });
    const plan = calculate({ project, calendar, today: TODAY });
    const r = resourcesOf(project, plan, TODAY, calendar);
    expect(r.window).toBeNull();
    expect(r.people.every((p) => p.allocation === null)).toBe(true);
    expect(r.weeks).toEqual([]);
  });

  it('counts open tasks with no estimate, and ignores Done ones', () => {
    const base = testProject();
    const tasks = base.tasks.map((t, i) =>
      i === 0
        ? { ...t, ownerAlias: 'blake', status: 'In progress' as const, loe: null, remaining: null }
        : { ...t, ownerAlias: t.ownerAlias === 'blake' ? 'avery' : t.ownerAlias },
    );
    const project = { ...base, tasks };
    const plan = calculate({ project, calendar, today: TODAY });
    const blake = resourcesOf(project, plan, TODAY, calendar).people.find(
      (p) => p.alias === 'blake',
    )!;
    expect(blake.missingEstimates).toBe(1);
    expect(blake.remainingDays).toBe(0);
  });

  it('shows over 100% when two full-capacity tasks overlap', () => {
    const base = testProject();
    const mk = (id: string, code: string) => ({
      ...base.tasks[0]!,
      id,
      code,
      ownerAlias: 'blake',
      status: 'Not started' as const,
      loe: 5,
      remaining: null,
      predecessorIds: [],
      start: { mode: 'auto' as const, date: null },
      end: { mode: 'auto' as const, date: null },
      actualStart: null,
      actualFinish: null,
      milestoneIds: [],
    });
    const project = { ...base, tasks: [mk('x1', 'T-1'), mk('x2', 'T-2')] };
    const plan = calculate({ project, calendar, today: TODAY });
    const r = resourcesOf(project, plan, TODAY, calendar);
    expect(r.weekly['blake']![TODAY]).toBeGreaterThan(1);
    expect(plan.tasks['x1']!.warnings.join()).toMatch(/Over-allocated/);
  });
});
