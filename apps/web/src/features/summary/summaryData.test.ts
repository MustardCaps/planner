import { describe, expect, it } from 'vitest';
import { testProject } from '@/features/workplan/testProject';
import type { Plan } from '@/features/workplan/useSchedule';
import { slipsSince, tasksWithWarnings, topRisks } from './summaryData';

const calendar = { workWeek: [1, 2, 3, 4, 5], holidays: [], timeOff: [] };
const project = testProject();
const plan = (finishes: Record<string, string>, warnings: Record<string, string[]> = {}) =>
  ({
    tasks: Object.fromEntries(
      project.tasks.map((t) => [
        t.id,
        {
          start: null,
          finish: finishes[t.code] ?? '2026-12-10',
          kind: 'concrete',
          reason: null,
          warnings: warnings[t.code] ?? [],
          why: '',
        },
      ]),
    ),
    milestones: {},
    project: {},
  }) as unknown as Plan;
const withBaseline = (finishes: Record<string, string>) => ({
  ...project,
  baselines: [
    {
      id: 'b1',
      label: 'Approved',
      setBy: 'avery',
      setAt: '2026-12-01T10:00:00Z',
      active: true,
      launch: null,
      items: Object.fromEntries(
        project.tasks.map((t) => [t.id, { start: null, finish: finishes[t.code] ?? '2026-12-10' }]),
      ),
    },
  ],
});

describe('slipsSince', () => {
  it('lists tasks later than the baseline, in working days, worst first', () => {
    const p = withBaseline({ 'CP-1.02': '2026-12-10', 'CP-2.02': '2026-12-10' });
    const slips = slipsSince(
      p,
      plan({ 'CP-1.02': '2026-12-14', 'CP-2.02': '2026-12-11' }),
      calendar,
    );
    expect(slips.map((s) => [s.code, s.days])).toEqual([
      ['CP-1.02', 2], // Thu 12/10 to Mon 12/14: Fri and Mon
      ['CP-2.02', 1],
    ]);
  });

  it('ignores done tasks, earlier tasks, and a plan with no active baseline', () => {
    const p = withBaseline({});
    const done = {
      ...p,
      tasks: p.tasks.map((t) => (t.code === 'CP-1.02' ? { ...t, status: 'Done' as const } : t)),
    };
    expect(
      slipsSince(done, plan({ 'CP-1.02': '2026-12-20', 'CP-2.02': '2026-12-01' }), calendar),
    ).toEqual([]);
    expect(slipsSince(project, plan({ 'CP-1.02': '2026-12-20' }), calendar)).toEqual([]);
  });
});

describe('topRisks and warnings', () => {
  it('ranks open risks by severity and leaves out closed ones and decisions', () => {
    const raid = (over: object) => ({
      id: 'r',
      code: 'R1',
      category: 'risk-issue' as const,
      type: 'Risk',
      description: '',
      probability: 'High' as const,
      impact: 'High' as const,
      mitigation: '',
      ownerAlias: null,
      trigger: '',
      due: null,
      status: 'Open',
      escalated: false,
      relatedTaskIds: [],
      ...over,
    });
    const p = {
      ...project,
      raid: [
        raid({ id: 'a', code: 'R1', probability: 'Low', impact: 'Low' }),
        raid({ id: 'b', code: 'R2' }),
        raid({ id: 'c', code: 'R3', status: 'Closed' }),
        raid({ id: 'd', code: 'D1', category: 'decision-assumption' }),
      ],
    };
    expect(topRisks(p).map((r) => r.item.code)).toEqual(['R2', 'R1']);
  });

  it('finds tasks with warnings', () => {
    const found = tasksWithWarnings(project, plan({}, { 'CP-2.02': ['over-allocated'] }));
    expect(found.map((f) => f.task.code)).toEqual(['CP-2.02']);
  });
});
