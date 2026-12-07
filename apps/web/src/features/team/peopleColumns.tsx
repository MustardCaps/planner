import { createColumnHelper } from '@tanstack/react-table';
import type { Person } from '@planner/schema';

const col = createColumnHelper<Person>();

interface Actions {
  canEdit: (p: Person) => boolean;
  canRemove: boolean;
  onEdit: (p: Person) => void;
  onRemove: (p: Person) => void;
}

export const peopleColumns = (a: Actions) => [
  col.accessor('name', { header: 'Name' }),
  col.accessor('alias', { header: 'Alias' }),
  col.accessor('email', { header: 'Email' }),
  col.display({
    id: 'actions',
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row }) => (
      <span className="flex gap-3">
        {a.canEdit(row.original) && (
          <button
            type="button"
            className="text-accent underline"
            onClick={() => a.onEdit(row.original)}
          >
            Edit <span className="sr-only">{row.original.name}</span>
          </button>
        )}
        {a.canRemove && (
          <button
            type="button"
            className="text-red-700 underline"
            onClick={() => a.onRemove(row.original)}
          >
            Remove <span className="sr-only">{row.original.name}</span>
          </button>
        )}
      </span>
    ),
  }),
];
