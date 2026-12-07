import { useState } from 'react';
import { usePeopleNames } from '@/features/workplan/usePeopleNames';
import type { PlanEditor } from '@/features/workplan/usePlanEditor';
import { HistoryFilterBar } from './HistoryFilterBar';
import { filterRows, historyRows, NO_HISTORY_FILTERS, type HistoryFilters } from './historyView';
import { useHistory } from './useHistory';

const when = (iso: string) => iso.replace('T', ' ').slice(0, 16);

/** The audit log: every field change since the project was created. Anyone who can see the project sees it. */
export function HistoryTab({ editor }: { editor: PlanEditor }) {
  const { people, nameOf } = usePeopleNames();
  const history = useHistory(editor.project?.id ?? '', !!editor.project);
  const [filters, setFilters] = useState<HistoryFilters>(NO_HISTORY_FILTERS);

  if (history.isError) return <p role="alert">Could not load the history.</p>;
  if (!history.data) return <p>Loading…</p>;

  const rows = historyRows(history.data, editor.project, nameOf);
  const shown = filterRows(rows, filters);
  const authors = people.filter((p) => history.data.some((h) => h.by === p.alias));
  const areas = [...new Set(rows.map((r) => r.area))].sort();

  return (
    <div className="space-y-3">
      <HistoryFilterBar
        filters={filters}
        onChange={(patch) => setFilters((f) => ({ ...f, ...patch }))}
        authors={authors}
        areas={areas}
      />
      {shown.length === 0 ? (
        <p className="rounded border border-dashed border-slate-300 p-6 text-slate-600">
          No changes match.
        </p>
      ) : (
        <div className="overflow-x-auto rounded border border-slate-200 bg-white">
          <table className="w-full text-sm" aria-label="History">
            <thead>
              <tr className="bg-slate-100 text-left text-xs">
                {['When', 'Who', 'How', 'What', 'Was', 'Now'].map((h) => (
                  <th key={h} className="px-3 py-2 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.key} className="border-t border-slate-100 align-top">
                  <td className="whitespace-nowrap px-3 py-2">{when(r.at)}</td>
                  <td className="px-3 py-2">{r.by}</td>
                  <td className="px-3 py-2">{r.via}</td>
                  <td className="px-3 py-2">{r.what}</td>
                  <td className="px-3 py-2 text-slate-600">{r.old}</td>
                  <td className="px-3 py-2">{r.next}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
