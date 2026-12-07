import { flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { GroupHeaderRow } from './GroupHeaderRow';
import { HEADER_HEIGHT, TASK_HEIGHT } from './layout';
import { planColumns, type ColumnContext } from './planColumns';
import type { PlanRow, TaskRow } from './rows';
import type { Density } from './useWorkPlanUi';

interface Props {
  rows: PlanRow[];
  density: Density;
  selectedId: string | null;
  collapsed: readonly string[];
  context: ColumnContext;
  onToggleGroup: (key: string) => void;
}

const getRowId = (row: TaskRow) => row.key;

/** The Work Plan grid. Group headers sit between the TanStack rows, one row of the chart each. */
export function PlanGrid({ rows, density, selectedId, collapsed, context, onToggleGroup }: Props) {
  const taskRows = rows.filter((r): r is TaskRow => r.kind === 'task');
  // TanStack Table v8 returns unmemoizable functions; nothing below depends on them being stable.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: taskRows,
    columns: planColumns,
    meta: context,
    // No paging here. Left on, the table resets itself whenever `data` is a new array, which it is
    // on every render, and that makes it re-render forever.
    autoResetAll: false,
    getRowId,
    getCoreRowModel: getCoreRowModel(),
  });
  const width = table.getAllLeafColumns().reduce((sum, c) => sum + c.getSize(), 0);

  return (
    <table className="table-fixed border-collapse text-sm" style={{ width }} aria-label="Work plan">
      <colgroup>
        {table.getAllLeafColumns().map((c) => (
          <col key={c.id} style={{ width: c.getSize() }} />
        ))}
      </colgroup>
      <thead>
        {table.getHeaderGroups().map((hg) => (
          <tr
            key={hg.id}
            style={{ height: HEADER_HEIGHT }}
            className="bg-slate-100 text-left text-xs"
          >
            {hg.headers.map((h) => (
              <th key={h.id} className="px-2 pb-2 align-bottom font-semibold">
                {flexRender(h.column.columnDef.header, h.getContext())}
              </th>
            ))}
          </tr>
        ))}
      </thead>
      <tbody>
        {rows.map((r) =>
          r.kind === 'group' ? (
            <GroupHeaderRow
              key={r.key}
              row={r}
              columns={planColumns.length}
              open={!collapsed.includes(r.key)}
              onToggle={onToggleGroup}
            />
          ) : (
            <tr
              key={r.key}
              style={{ height: TASK_HEIGHT[density] }}
              aria-selected={r.task.id === selectedId}
              className={`border-b border-slate-100 ${r.task.id === selectedId ? 'bg-indigo-50' : 'bg-white'}`}
            >
              {table
                .getRow(r.key)
                .getVisibleCells()
                .map((cell) => (
                  <td key={cell.id} className="overflow-hidden px-2 align-middle">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
            </tr>
          ),
        )}
      </tbody>
    </table>
  );
}
