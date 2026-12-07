import { describe, expect, it } from 'vitest';
import { testProject } from '@/features/workplan/testProject';
import { deleteTask } from '@/features/workplan/planEdits';
import { addRaid, deleteRaid, nextRaidCode, updateRaid } from './raidEdits';
import { visibleRaid } from './raidView';

const withItems = () => {
  let p = testProject();
  p = addRaid(
    p,
    'risk-issue',
    { description: 'Vendor late', probability: 'Low', impact: 'Low' },
    () => 'a',
  );
  p = addRaid(
    p,
    'risk-issue',
    { description: 'Key person leaves', probability: 'High', impact: 'High' },
    () => 'b',
  );
  p = addRaid(
    p,
    'risk-issue',
    { type: 'Issue', description: 'Env down', impact: 'High' },
    () => 'c',
  );
  p = addRaid(p, 'decision-assumption', { description: 'Use SSO' }, () => 'd');
  return p;
};

describe('RAID edits', () => {
  it('numbers codes per category', () => {
    const p = withItems();
    expect(p.raid.map((r) => r.code)).toEqual(['R-1', 'R-2', 'R-3', 'D-1']);
    expect(nextRaidCode(p, 'external-dependency')).toBe('X-1');
    expect(nextRaidCode(deleteRaid(p, 'a'), 'risk-issue')).toBe('R-4');
  });

  it('starts each item with the category defaults', () => {
    const p = addRaid(testProject(), 'external-dependency', {}, () => 'x');
    expect(p.raid[0]).toMatchObject({ type: 'Dependency', status: 'Open', escalated: false });
  });

  it('updates and deletes one item', () => {
    const p = updateRaid(withItems(), 'a', { status: 'Closed' });
    expect(p.raid.find((r) => r.id === 'a')!.status).toBe('Closed');
    expect(deleteRaid(p, 'a').raid.map((r) => r.id)).toEqual(['b', 'c', 'd']);
  });

  it('forgets a deleted task', () => {
    const base = testProject();
    const taskId = base.tasks[0]!.id;
    const p = addRaid(base, 'risk-issue', { relatedTaskIds: [taskId] }, () => 'a');
    expect(deleteTask(p, taskId).raid[0]!.relatedTaskIds).toEqual([]);
  });
});

describe('visibleRaid', () => {
  it('lists a category most severe first, hiding closed items', () => {
    const p = updateRaid(withItems(), 'a', { status: 'Closed' });
    const f = { type: '', showClosed: false };
    expect(visibleRaid(p.raid, 'risk-issue', f).map((r) => r.id)).toEqual(['b', 'c']);
    expect(visibleRaid(p.raid, 'risk-issue', { ...f, showClosed: true }).map((r) => r.id)).toEqual([
      'b',
      'c',
      'a',
    ]);
  });

  it('filters by type', () => {
    const p = withItems();
    const r = visibleRaid(p.raid, 'risk-issue', { type: 'Issue', showClosed: false });
    expect(r.map((x) => x.id)).toEqual(['c']);
  });
});
