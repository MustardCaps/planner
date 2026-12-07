import { testProject } from './testProject';
import { describe, expect, it } from 'vitest';
import {
  addMember,
  addMilestone,
  addTask,
  deleteMilestone,
  removeMember,
  setCapacity,
  updateDetails,
  updateMilestone,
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

describe('milestones', () => {
  it('numbers new milestones after the highest', () => {
    const { project, milestoneId } = addMilestone(plan(), ids('m9'));
    expect(project.milestones.at(-1)).toMatchObject({
      id: 'm9',
      code: 'M3',
      name: 'New milestone',
    });
    expect(milestoneId).toBe('m9');
  });

  it('edits one milestone and leaves the others alone', () => {
    const p = updateMilestone(plan(), 'm-beta', { name: 'Beta', confidence: 'High' });
    expect(p.milestones.find((m) => m.id === 'm-beta')).toMatchObject({
      name: 'Beta',
      confidence: 'High',
    });
    expect(p.milestones.find((m) => m.id === 'm-launch')!.name).toBe('Launch');
  });

  it('unlinks tasks and clears the launch milestone when one is deleted', () => {
    const p = deleteMilestone(plan(), 'm-launch');
    expect(p.launchMilestoneId).toBeNull();
    expect(p.tasks.some((t) => t.milestoneIds.includes('m-launch'))).toBe(false);
    expect(p.milestones.map((m) => m.id)).toEqual(['m-beta']);
  });
});

describe('settings edits', () => {
  it('changes project details', () => {
    expect(updateDetails(plan(), { name: 'Portal 2', idPrefix: 'P2' })).toMatchObject({
      name: 'Portal 2',
      idPrefix: 'P2',
    });
  });

  it('adds a member once, and changes capacity', () => {
    const added = addMember(plan(), 'eve', 0.5);
    expect(added.members).toContainEqual({ alias: 'eve', capacity: 0.5 });
    expect(addMember(added, 'eve', 1).members.filter((m) => m.alias === 'eve')).toHaveLength(1);
    expect(setCapacity(added, 'eve', 0.25).members.find((m) => m.alias === 'eve')!.capacity).toBe(
      0.25,
    );
  });

  it('removes a member only when they own no tasks', () => {
    const p = plan();
    expect(removeMember(p, 'blake')).toBe(p); // owns tasks
    const free = addMember(p, 'eve');
    expect(removeMember(free, 'eve').members.some((m) => m.alias === 'eve')).toBe(false);
  });
});
