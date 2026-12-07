import { describe, expect, it } from 'vitest';
import { extrasOf, withAdded, withRemoved, withoutExtra } from './holidayEdits';

const h = (date: string, name: string, removed = false, added = false) => ({
  date,
  name,
  removed,
  added,
});

describe('holiday edits', () => {
  it('keeps only the additions and removals', () => {
    expect(
      extrasOf([
        h('2026-12-25', 'Christmas'),
        h('2026-12-24', 'Day off', false, true),
        h('2026-07-03', 'Independence', true),
      ]),
    ).toEqual([
      { date: '2026-12-24', name: 'Day off', removed: false },
      { date: '2026-07-03', name: 'Independence', removed: true },
    ]);
  });

  it('removes, adds and undoes without duplicating a date', () => {
    let extras = withRemoved([], { date: '2026-12-25', name: 'Christmas' });
    extras = withAdded(extras, '2026-12-24', 'Day off');
    expect(extras).toHaveLength(2);
    expect(withAdded(extras, '2026-12-25', 'Our own name')).toContainEqual({
      date: '2026-12-25',
      name: 'Our own name',
      removed: false,
    });
    expect(
      withAdded(extras, '2026-12-25', 'x').filter((e) => e.date === '2026-12-25'),
    ).toHaveLength(1);
    expect(withoutExtra(extras, '2026-12-25')).toEqual([
      { date: '2026-12-24', name: 'Day off', removed: false },
    ]);
  });
});
