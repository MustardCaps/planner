import { flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table';
import type { Person } from '@planner/schema';
import { peopleColumns } from './peopleColumns';

interface Props {
  people: Person[];
  me: { alias: string; isAdmin: boolean };
  onEdit: (p: Person) => void;
  onRemove: (p: Person) => void;
}

export function PeopleTable({ people, me, onEdit, onRemove }: Props) {
  // TanStack Table v8 returns unmemoizable functions; nothing below depends on them being stable.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: people,
    columns: peopleColumns({
      canEdit: (p) => me.isAdmin || p.alias === me.alias,
      canRemove: me.isAdmin,
      onEdit,
      onRemove,
    }),
    getCoreRowModel: getCoreRowModel(),
  });
  return (
    <table className="w-full text-left text-sm">
      <thead className="border-b border-slate-200 text-slate-600">
        {table.getHeaderGroups().map((g) => (
          <tr key={g.id}>
            {g.headers.map((h) => (
              <th key={h.id} className="px-3 py-2 font-medium">
                {flexRender(h.column.columnDef.header, h.getContext())}
              </th>
            ))}
          </tr>
        ))}
      </thead>
      <tbody>
        {table.getRowModel().rows.map((row) => (
          <tr key={row.id} className="border-b border-slate-100">
            {row.getVisibleCells().map((cell) => (
              <td key={cell.id} className="px-3 py-2">
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
