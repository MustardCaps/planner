import type { Calculation } from '@planner/scheduler';
import { describe, expect, it } from 'vitest';
import { buildRows, filterTasks, groupSummary } from './rows';
import { testProject } from './testProject';
import { NO_FILTERS } from './useWorkPlanUi';

const project = testProject();
const name = (a: string) => a.toUpperCase();
const plan = {
  tasks: Object.fromEntries(
    project.tasks.map((t, i) => [
      t.id,
      {
        start: '2026-12-07',
        finish: `2026-12-${String(10 + i).padStart(2, '0')}`,
        kind: 'concrete',
        reason: null,
        warnings: t.code === 'CP-2.02' ? ['over-allocated'] : [],
        why: '',
      },
    ]),
  ),
  milestones: {},
  project: {},
} as unknown as Pick<Calculation, 'tasks' | 'milestones' | 'project'>;

describe('filterTasks', () => {
  it('keeps only matching tasks', () => {
    expect(filterTasks(project.tasks, { ...NO_FILTERS, owner: 'blake' }, plan)).toHaveLength(3);
    expect(filterTasks(project.tasks, { ...NO_FILTERS, status: 'Done' }, plan)).toHaveLength(1);
    expect(filterTasks(project.tasks, { ...NO_FILTERS, priority: 'P0' }, plan)).toHaveLength(1);
    expect(filterTasks(project.tasks, { ...NO_FILTERS, workstream: 'ws3' }, plan)).toHaveLength(3);
    expect(filterTasks(project.tasks, { ...NO_FILTERS, warningsOnly: true }, plan)).toHaveLength(1);
  });
  it('can ask for tasks with no owner or no priority', () => {
    expect(filterTasks(project.tasks, { ...NO_FILTERS, owner: '-' }, plan)).toHaveLength(0);
    expect(
      filterTasks(project.tasks, { ...NO_FILTERS, priority: '-' }, plan).length,
    ).toBeGreaterThan(0);
  });
});

describe('buildRows', () => {
  it('groups by workstream with a summary line', () => {
    const rows = buildRows(project.tasks, 'workstream', project, plan, [], name, false);
    const headers = rows.filter((r) => r.kind === 'group');
    expect(headers.map((h) => h.label)).toEqual(['1. Design', '2. Build', '3. Launch']);
    expect(headers[0]!.summary).toBe('3 tasks · 1 done · finish 12/12');
  });

  it('hides the tasks of a collapsed group but keeps its header', () => {
    const rows = buildRows(project.tasks, 'workstream', project, plan, ['ws:ws1'], name, false);
    expect(rows.filter((r) => r.kind === 'task')).toHaveLength(7);
    expect(rows[0]).toMatchObject({ kind: 'group', key: 'ws:ws1' });
  });

  it('shows a task under each milestone it is linked to, with unique keys', () => {
    const rows = buildRows(project.tasks, 'milestone', project, plan, [], name, false);
    const keys = rows.map((r) => r.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(rows.filter((r) => r.kind === 'group').map((g) => g.label)).toEqual([
      'M1 Beta ready',
      'M2 Launch',
      'No milestone',
    ]);
  });

  it('groups by owner, naming people and putting unassigned last', () => {
    const tasks = [...project.tasks, { ...project.tasks[0]!, id: 'x', ownerAlias: null }];
    const rows = buildRows(tasks, 'owner', project, plan, [], name, false);
    const labels = rows.filter((r) => r.kind === 'group').map((g) => g.label);
    expect(labels[0]).toBe('AVERY');
    expect(labels.at(-1)).toBe('Unassigned');
  });

  it('has no group rows when not grouping', () => {
    const rows = buildRows(project.tasks, 'none', project, plan, [], name, false);
    expect(rows.filter((r) => r.kind === 'group')).toHaveLength(1);
  });

  it('keeps an empty workstream only when asked to', () => {
    const p = {
      ...project,
      workstreams: [...project.workstreams, { id: 'ws9', num: 9, name: 'Empty' }],
    };
    const labels = (keep: boolean) =>
      buildRows(p.tasks, 'workstream', p, plan, [], name, keep)
        .filter((r) => r.kind === 'group')
        .map((g) => g.label);
    expect(labels(true)).toContain('9. Empty');
    expect(labels(false)).not.toContain('9. Empty');
  });
});

describe('groupSummary', () => {
  it('says when nothing has a finish', () => {
    expect(groupSummary([], null)).toBe('0 tasks · 0 done · no finish yet');
  });
});
