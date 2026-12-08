import { customerPortalPlan, SCHEMA_VERSION, type Project } from '@planner/schema';
import { describe, expect, it } from 'vitest';
import { applyToProject } from './mutationApply.js';

const base = (): Project => ({
  schemaVersion: SCHEMA_VERSION,
  id: 'p',
  revision: 1,
  name: 'Customer Portal',
  idPrefix: 'CP',
  ownerAlias: 'avery',
  isPrivate: false,
  editors: [],
  viewers: [],
  deletedAt: null,
  lastChange: { revision: 1, by: 'avery', at: '2026-12-07T12:00:00Z', via: 'ui', changes: [] },
  baselines: [],
  raid: [],
  weeklyStatus: [],
  ...customerPortalPlan('2026-12-07'),
});
let n = 0;
const id = () => `new-${(n += 1)}`;
const task = (p: Project, code: string) => p.tasks.find((t) => t.code === code)!;

describe('applying a mutation to a copy of the plan', () => {
  it('finds tasks by code in any case, and changes only the fields given', () => {
    const p = base();
    const next = applyToProject(
      p,
      { tool: 'update_task', projectId: 'p', task: 'cp-1.02', notes: 'hi' },
      id,
    );
    expect(task(next, 'CP-1.02')).toEqual({ ...task(p, 'CP-1.02'), notes: 'hi' });
    expect(p).toEqual(base()); // the original is untouched
  });

  it('adds an owner who is not yet on the project as a full-time member', () => {
    const next = applyToProject(
      base(),
      { tool: 'update_task', projectId: 'p', task: 'CP-1.02', ownerAlias: 'eli' },
      id,
    );
    expect(next.members).toContainEqual({ alias: 'eli', capacity: 1 });
  });

  it('numbers a new task after the last one in its workstream, and makes a General workstream if there are none', () => {
    const added = applyToProject(
      base(),
      {
        tool: 'add_task',
        projectId: 'p',
        name: 'Pen test',
        workstream: 'build',
        loe: 2,
        predecessors: ['CP-2.01'],
      },
      id,
    );
    expect(task(added, 'CP-2.05')).toMatchObject({
      name: 'Pen test',
      loe: 2,
      remaining: 2,
      status: 'Not started',
    });
    expect(task(added, 'CP-2.05').predecessorIds).toEqual(['t-CP-2.01']);
    const empty = applyToProject(
      { ...base(), workstreams: [], tasks: [] },
      { tool: 'add_task', projectId: 'p', name: 'First' },
      id,
    );
    expect(empty.workstreams).toMatchObject([{ num: 1, name: 'General' }]);
    expect(empty.tasks[0]!.code).toBe('CP-1.01');
  });

  it('refuses unknown references, repeats and loops with a clear message', () => {
    const p = base();
    const run = (m: Parameters<typeof applyToProject>[1]) => () => applyToProject(p, m, id);
    expect(run({ tool: 'update_task', projectId: 'p', task: 'ZZ-1', status: 'Done' })).toThrow(
      'No task "ZZ-1"',
    );
    expect(run({ tool: 'add_task', projectId: 'p', name: 'x', workstream: 'nope' })).toThrow(
      'No workstream',
    );
    expect(
      run({ tool: 'add_dependency', projectId: 'p', task: 'CP-1.01', predecessor: 'CP-1.01' }),
    ).toThrow('itself');
    expect(
      run({ tool: 'add_dependency', projectId: 'p', task: 'CP-1.02', predecessor: 'CP-1.01' }),
    ).toThrow('already depends');
    expect(
      run({ tool: 'add_dependency', projectId: 'p', task: 'CP-1.01', predecessor: 'CP-3.03' }),
    ).toThrow('loop');
    expect(
      run({ tool: 'update_raid_item', projectId: 'p', raid: 'R-1', status: 'Closed' }),
    ).toThrow('No RAID item');
  });

  it('numbers RAID items by category and fills defaults', () => {
    let p = applyToProject(
      base(),
      { tool: 'add_raid_item', projectId: 'p', category: 'risk-issue', type: '', description: 'a' },
      id,
    );
    p = applyToProject(
      p,
      {
        tool: 'add_raid_item',
        projectId: 'p',
        category: 'risk-issue',
        type: 'Issue',
        description: 'b',
      },
      id,
    );
    p = applyToProject(
      p,
      {
        tool: 'add_raid_item',
        projectId: 'p',
        category: 'external-dependency',
        type: '',
        description: 'c',
      },
      id,
    );
    expect(p.raid.map((r) => [r.code, r.type, r.status])).toEqual([
      ['R-1', 'Risk', 'Open'],
      ['R-2', 'Issue', 'Open'],
      ['X-1', 'Dependency', 'Open'],
    ]);
  });

  it('adds a weekly draft once, edits it, and refuses a published week', () => {
    let p = applyToProject(
      base(),
      {
        tool: 'draft_weekly_status',
        projectId: 'p',
        weekOf: '2026-12-07',
        sections: { highlights: 'Good' },
      },
      id,
    );
    expect(p.weeklyStatus[0]).toMatchObject({
      draft: true,
      sections: { highlights: 'Good', lowlights: '', asks: '' },
    });
    p = applyToProject(
      p,
      {
        tool: 'draft_weekly_status',
        projectId: 'p',
        weekOf: '2026-12-07',
        sections: { asks: 'Help' },
      },
      id,
    );
    expect(p.weeklyStatus).toHaveLength(1);
    expect(p.weeklyStatus[0]!.sections).toEqual({
      highlights: 'Good',
      lowlights: '',
      asks: 'Help',
    });
    const published = {
      ...p,
      weeklyStatus: [{ ...p.weeklyStatus[0]!, published: true, draft: false }],
    };
    expect(() =>
      applyToProject(
        published,
        { tool: 'draft_weekly_status', projectId: 'p', weekOf: '2026-12-07' },
        id,
      ),
    ).toThrow('already published');
  });
});
