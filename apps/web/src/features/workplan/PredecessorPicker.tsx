import { useState } from 'react';
import { dependentsOf } from './planEdits';
import type { Project } from '@planner/schema';
import type { Task } from './rows';

interface Props {
  project: Project;
  task: Task;
  onChange: (predecessorIds: string[]) => void;
}

/** Search the other tasks by code or name and add them as predecessors; tasks that wait on this one are left out. */
export function PredecessorPicker({ project, task, onChange }: Props) {
  const [query, setQuery] = useState('');
  const blocked = dependentsOf(project, task.id);
  const q = query.trim().toLowerCase();
  const matches = project.tasks
    .filter(
      (t) =>
        t.id !== task.id &&
        !blocked.has(t.id) &&
        !task.predecessorIds.includes(t.id) &&
        q !== '' &&
        `${t.code} ${t.name}`.toLowerCase().includes(q),
    )
    .slice(0, 6);
  const current = task.predecessorIds.flatMap((id) => project.tasks.find((t) => t.id === id) ?? []);
  return (
    <section aria-label="Predecessors" className="space-y-2 text-sm">
      <h3 className="font-medium">Predecessors (finish to start)</h3>
      <ul className="flex flex-wrap gap-1">
        {current.map((t) => (
          <li key={t.id} className="flex items-center gap-1 rounded bg-slate-200 px-2 py-0.5">
            {t.code}
            <button
              type="button"
              aria-label={`Remove predecessor ${t.code}`}
              onClick={() => onChange(task.predecessorIds.filter((id) => id !== t.id))}
            >
              ×
            </button>
          </li>
        ))}
        {current.length === 0 && (
          <li className="text-slate-600">None: starts as early as it can.</li>
        )}
      </ul>
      <input
        aria-label="Search tasks to add as a predecessor"
        placeholder="Search by code or name"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="input"
      />
      {matches.length > 0 && (
        <ul className="rounded border border-slate-200 bg-white">
          {matches.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                className="w-full px-2 py-1 text-left hover:bg-slate-100"
                onClick={() => {
                  onChange([...task.predecessorIds, t.id]);
                  setQuery('');
                }}
              >
                {t.code} {t.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
