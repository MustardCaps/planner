import type { HistoryLine, Project } from '@planner/schema';
import { describe, expect, it } from 'vitest';
import { WorkCalendar } from './calendar.js';
import { calculate } from './calculate.js';
import { draftSections, mondayOf, slipsOf, statusFacts } from './status.js';
import { inputOf, milestone, MONDAY, task } from './testkit.js';

const cal = new WorkCalendar({ workWeek: [1, 2, 3, 4, 5], holidays: [], timeOff: [] });
const raid = (
  id: string,
  over: Partial<Project['raid'][number]> = {},
): Project['raid'][number] => ({
  id,
  code: id.toUpperCase(),
  category: 'risk-issue',
  type: 'Risk',
  description: `About ${id}`,
  probability: 'High',
  impact: 'High',
  mitigation: '',
  ownerAlias: null,
  trigger: '',
  due: null,
  status: 'Open',
  escalated: false,
  relatedTaskIds: [],
  ...over,
});
const line = (revision: number, at: string, changes: HistoryLine['changes']): HistoryLine => ({
  projectId: 'p',
  revision,
  by: 'avery',
  at,
  via: 'ui',
  changes,
});

function factsFor(
  over: Parameters<typeof inputOf>[0],
  history: HistoryLine[] = [],
  weekOf = MONDAY,
) {
  const input = inputOf(over);
  const calc = calculate(input);
  const project = { ...input.project, baselines: input.project.baselines } as Pick<
    Project,
    'tasks' | 'milestones' | 'baselines' | 'raid' | 'targetLaunch'
  >;
  return statusFacts(project, calc, cal, weekOf, history);
}

describe('mondayOf', () => {
  it('finds the Monday of any day of the week', () => {
    expect(mondayOf('2026-12-07')).toBe('2026-12-07');
    expect(mondayOf('2026-12-09')).toBe('2026-12-07');
    expect(mondayOf('2026-12-13')).toBe('2026-12-07'); // a Sunday belongs to the week before it ends
    expect(mondayOf('2026-12-14')).toBe('2026-12-14');
  });
});

describe('statusFacts', () => {
  it('lists tasks finished and started inside the week, Monday to Sunday', () => {
    const f = factsFor({
      tasks: [
        task('A', { status: 'Done', actualStart: '2026-11-30', actualFinish: '2026-12-07' }),
        task('B', { status: 'In progress', actualStart: '2026-12-13' }),
        task('C', { status: 'Done', actualStart: '2026-12-01', actualFinish: '2026-12-06' }),
        task('D', { status: 'In progress', actualStart: '2026-12-14' }),
      ],
    });
    expect(f.finished.map((t) => t.code)).toEqual(['A']);
    expect(f.started.map((t) => t.code)).toEqual(['B']);
  });

  it('reports milestones and the launch with their variance', () => {
    const f = factsFor({
      tasks: [task('A', { milestoneIds: ['M1'], loe: 3 })],
      milestones: [milestone('M1', { name: 'Beta' })],
      launchMilestoneId: 'M1',
      targetLaunch: '2026-12-10',
    });
    expect(f.milestones).toEqual([
      { code: 'M1', name: 'Beta', forecast: '2026-12-09', kind: 'concrete', variance: null },
    ]);
    expect(f.launch).toMatchObject({
      forecast: '2026-12-09',
      kind: 'concrete',
      target: '2026-12-10',
    });
    expect(f.health).toBe('green');
  });

  it('finds slips against the active baseline, worst first', () => {
    const baselines = [
      {
        id: 'b',
        label: 'Plan',
        setBy: 'avery',
        setAt: '2026-12-01T00:00:00Z',
        active: true,
        launch: null,
        items: {
          A: { start: null, finish: '2026-12-07' },
          B: { start: null, finish: '2026-12-08' },
        },
      },
    ];
    const f = factsFor({
      tasks: [task('A', { loe: 3 }), task('B', { loe: 5, predecessorIds: ['A'] })],
      baselines,
    });
    expect(f.slips.map((s) => [s.code, s.days])).toEqual([
      ['B', 6],
      ['A', 2],
    ]);
    expect(slipsOf({ tasks: [], baselines }, {}, cal)).toEqual([]);
  });

  it('takes new and escalated RAID items from History, only inside the week', () => {
    const items = [
      raid('r1'),
      raid('r2'),
      raid('r3', { escalated: true }),
      raid('r4'),
      raid('r5', { status: 'Closed', escalated: true }),
    ];
    const history = [
      line(2, '2026-12-08T10:00:00Z', [{ path: 'raid[r1]', old: null, new: {} }]),
      line(3, '2026-12-09T10:00:00Z', [{ path: 'raid[r3].escalated', old: false, new: true }]),
      line(4, '2026-12-01T10:00:00Z', [{ path: 'raid[r2]', old: null, new: {} }]), // last week
      line(5, '2026-12-10T10:00:00Z', [{ path: 'raid[r5].escalated', old: false, new: true }]), // closed since
      line(6, '2026-12-10T11:00:00Z', [
        { path: 'raid[r4].status', old: 'Open', new: 'Mitigating' },
      ]),
    ];
    const f = factsFor({ raid: items }, history);
    expect(f.newRaid.map((r) => r.code)).toEqual(['R1']);
    expect(f.newRaid[0]).toMatchObject({ severity: 'High', type: 'Risk' });
    expect(f.escalatedRaid.map((r) => r.code)).toEqual(['R3']);
  });
});

describe('draftSections', () => {
  it('turns the facts into plain lines to edit', () => {
    const f = factsFor(
      {
        tasks: [
          task('A', { status: 'Done', actualStart: '2026-12-07', actualFinish: '2026-12-08' }),
          task('B', { status: 'In progress', actualStart: '2026-12-09' }),
        ],
        raid: [raid('r1')],
        targetLaunch: '2026-12-01',
        milestones: [milestone('M1')],
        launchMilestoneId: 'M1',
      },
      [line(2, '2026-12-08T10:00:00Z', [{ path: 'raid[r1]', old: null, new: {} }])],
    );
    const s = draftSections(f);
    expect(s.highlights).toBe('Finished A Task A\nStarted A Task A\nStarted B Task B');
    expect(s.lowlights).toContain('New risk R1 (High): About r1');
    expect(s.asks).toBe('');
  });

  it('is empty when nothing happened', () => {
    expect(draftSections(factsFor({}))).toEqual({ highlights: '', lowlights: '', asks: '' });
  });
});
