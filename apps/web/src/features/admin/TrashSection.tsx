import { usePeopleNames } from '@/features/workplan/usePeopleNames';
import { useRestoreProject, useTrash } from './useAdmin';

/** Deleted projects, newest first. Restoring puts one back with its History. */
export function TrashSection() {
  const trash = useTrash(true);
  const restore = useRestoreProject();
  const { nameOf } = usePeopleNames();
  if (trash.isError) return <p role="alert">Could not load the trash.</p>;
  if (!trash.data) return <p>Loading…</p>;
  if (trash.data.length === 0)
    return (
      <p className="rounded border border-dashed border-slate-300 p-4 text-slate-600">
        The trash is empty.
      </p>
    );
  return (
    <table className="w-full rounded border border-slate-200 bg-white text-sm" aria-label="Trash">
      <thead>
        <tr className="bg-slate-100 text-left text-xs">
          {['Project', 'Owner', 'Deleted', 'By', ''].map((h) => (
            <th key={h} className="px-3 py-2 font-semibold">
              {h || <span className="sr-only">Actions</span>}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {trash.data.map((t) => (
          <tr key={t.id} className="border-t border-slate-100">
            <td className="px-3 py-2 font-medium">{t.name}</td>
            <td className="px-3 py-2">{nameOf(t.ownerAlias)}</td>
            <td className="px-3 py-2">{t.deletedAt.slice(0, 10)}</td>
            <td className="px-3 py-2">{nameOf(t.deletedBy)}</td>
            <td className="px-3 py-2 text-right">
              <button
                type="button"
                disabled={restore.isPending}
                onClick={() => restore.mutate(t.id)}
                aria-label={`Restore ${t.name}`}
                className="rounded border border-slate-300 bg-white px-3 py-1"
              >
                Restore
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
