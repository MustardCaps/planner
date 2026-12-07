import { flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table';
import type { RaidCategory, RaidItem } from './raidEdits';
import { plainColumns, riskColumns, type RaidContext } from './raidColumns';

interface Props {
  category: RaidCategory;
  items: RaidItem[];
  context: RaidContext;
  label: string;
}

export function RaidTable({ category, items, context, label }: Props) {
  // TanStack Table v8 returns unmemoizable functions; nothing below depends on them being stable.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: items,
    columns: category === 'risk-issue' ? riskColumns : plainColumns,
    meta: context,
    autoResetAll: false,
    getRowId: (r) => r.id,
    getCoreRowModel: getCoreRowModel(),
  });
  return (
    <div className="overflow-x-auto rounded border border-slate-200 bg-white">
      <table className="w-full table-fixed border-collapse text-sm" aria-label={label}>
        <colgroup>
          {table.getAllLeafColumns().map((c) => (
            <col key={c.id} style={{ width: c.getSize() }} />
          ))}
        </colgroup>
        <thead>
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id} className="bg-slate-100 text-left text-xs">
              {hg.headers.map((h) => (
                <th key={h.id} className="px-2 py-2 font-semibold">
                  {flexRender(h.column.columnDef.header, h.getContext())}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id} className="border-t border-slate-100 align-top">
              {row.getVisibleCells().map((cell) => (
                <td key={cell.id} className="px-2 py-2">
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
