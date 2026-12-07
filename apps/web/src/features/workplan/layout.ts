import type { Density } from './useWorkPlanUi';
import type { PlanRow } from './rows';

/** Heights shared by the grid and the Gantt so their rows line up. */
export const HEADER_HEIGHT = 68;
export const GROUP_HEIGHT = 32;
export const TASK_HEIGHT: Record<Density, number> = { compact: 30, full: 46 };

export const heightOf = (row: PlanRow, density: Density): number =>
  row.kind === 'group' ? GROUP_HEIGHT : TASK_HEIGHT[density];

/** The y of each row's top edge (below the header), plus the total height as the last entry. */
export function rowOffsets(rows: readonly PlanRow[], density: Density): number[] {
  const offsets: number[] = [];
  let y = 0;
  for (const row of rows) {
    offsets.push(y);
    y += heightOf(row, density);
  }
  offsets.push(y);
  return offsets;
}
