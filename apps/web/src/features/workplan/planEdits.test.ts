import { testProject } from './testProject';
import { describe, expect, it } from 'vitest';
import {
  addTask,
  addWorkstream,
  deleteTask,
  dependentsOf,
  nextTaskCode,
  rebaseOnSaved,
  updateTask,
} from './planEdits';

const ids =
  (...list: string[]) =>
  () =>
    list.shift()!;
const plan = () => testProject();

describe('adding', () => {
  it('numbers a new task after the last one in its workstream', () => {
    const p = plan();
    expect(nextTaskCode(p, 'ws1')).toBe('CP-1.03'); // CP-1.00 to CP-1.02 exist
    expect(nextTaskCode(p, 'ws3')).toBe('CP-3.04');
  });

  it('creates a General workstream when there are none', () => {
    const empty = { ...plan(), workstreams: [], tasks: [], idPrefix: 'X' };
    const { project, taskId } = addTask(empty, null, ids('ws1', 't1'));
    expect(project.workstreams).toEqual([{ id: 'ws1', num: 1, name: 'General' }]);
    expect(project.tasks[0]).toMatchObject({ id: taskId, code: 'X-1.01', workstreamId: 'ws1' });
  });

  it('gives each new workstream the next number', () => {
    const p = plan();
    const { project } = addWorkstream(p, 'Rollout', ids('w9'));
    expect(project.workstreams.at(-1)).toMatchObject({ id: 'w9', name: 'Rollout' });
    expect(project.workstreams.at(-1)!.num).toBe(Math.max(...p.workstreams.map((w) => w.num)) + 1);
  });
});

describe('updating', () => {
  it('records actual dates the way the server does', () => {
    const p = plan();
    const t = p.tasks.find((x) => x.status === 'Not started')!;
    const next = updateTask(p, t.id, { status: 'Done' }, '2026-12-08');
    const done = next.tasks.find((x) => x.id === t.id)!;
    expect(done.actualStart).toBe('2026-12-08');
    expect(done.actualFinish).toBe('2026-12-08');
  });

  it('adds a new owner to the project as a full-time member', () => {
    const p = plan();
    const t = p.tasks[0]!;
    const next = updateTask(p, t.id, { ownerAlias: 'newbie' }, '2026-12-08');
    expect(next.members).toContainEqual({ alias: 'newbie', capacity: 1 });
  });
});

describe('deleting and dependencies', () => {
  it('removes links to a deleted task', () => {
    const p = plan();
    const withDeps = p.tasks.find((t) => t.predecessorIds.length > 0)!;
    const gone = withDeps.predecessorIds[0]!;
    const next = deleteTask(p, gone);
    expect(next.tasks.some((t) => t.id === gone)).toBe(false);
    expect(next.tasks.every((t) => !t.predecessorIds.includes(gone))).toBe(true);
  });

  it('finds everything downstream so a loop cannot be made', () => {
    const p = plan();
    const head = p.tasks.find((t) => p.tasks.some((o) => o.predecessorIds.includes(t.id)))!;
    const downstream = dependentsOf(p, head.id);
    expect(downstream.size).toBeGreaterThan(0);
    expect(downstream.has(head.id)).toBe(false);
  });
});

describe('rebaseOnSaved', () => {
  it("takes the server's actual dates but keeps newer edits", () => {
    const p = plan();
    const t = p.tasks[0]!;
    const sent = {
      ...p,
      tasks: p.tasks.map((x) => (x.id === t.id ? { ...x, status: 'Done' as const } : x)),
    };
    const saved = {
      ...sent,
      revision: 5,
      tasks: sent.tasks.map((x) =>
        x.id === t.id ? { ...x, actualStart: '2026-12-08', actualFinish: '2026-12-08' } : x,
      ),
    };
    const draft = { ...sent, name: 'Typed after sending' };
    const rebased = rebaseOnSaved(draft, sent, saved);
    expect(rebased.name).toBe('Typed after sending');
    expect(rebased.revision).toBe(5);
    expect(rebased.tasks.find((x) => x.id === t.id)!.actualFinish).toBe('2026-12-08');
  });
});
