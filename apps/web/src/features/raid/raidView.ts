import { isOpen, severityOf } from '@planner/scheduler';
import type { RaidCategory, RaidItem } from './raidEdits';

export interface RaidFilters {
  type: string;
  /** Show closed and resolved items too. */
  showClosed: boolean;
}

const RANK = { High: 3, Medium: 2, Low: 1 } as const;
const rankOf = (r: RaidItem) => {
  const s = severityOf(r);
  return s ? RANK[s] : 0;
};

/** One sub-tab's items: filtered by type and open/closed, most severe first, then by code. */
export function visibleRaid(
  items: readonly RaidItem[],
  category: RaidCategory,
  filters: RaidFilters,
): RaidItem[] {
  return items
    .filter((r) => r.category === category)
    .filter((r) => !filters.type || r.type === filters.type)
    .filter((r) => filters.showClosed || isOpen(r))
    .sort(
      (a, b) => rankOf(b) - rankOf(a) || a.code.localeCompare(b.code, undefined, { numeric: true }),
    );
}
