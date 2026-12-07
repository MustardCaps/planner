import type { Project } from '@planner/schema';
import type { Task } from './rows';

interface Props {
  project: Project;
  task: Task;
  onChange: (milestoneIds: string[]) => void;
}

/** The milestones this task counts toward, as removable chips plus a picker for the rest. */
export function MilestoneChips({ project, task, onChange }: Props) {
  const linked = project.milestones.filter((m) => task.milestoneIds.includes(m.id));
  const rest = project.milestones.filter((m) => !task.milestoneIds.includes(m.id));
  return (
    <section aria-label="Milestones" className="space-y-2 text-sm">
      <h3 className="font-medium">Milestones</h3>
      <ul className="flex flex-wrap gap-1">
        {linked.map((m) => (
          <li key={m.id} className="flex items-center gap-1 rounded bg-indigo-100 px-2 py-0.5">
            {m.code} {m.name}
            <button
              type="button"
              aria-label={`Unlink milestone ${m.code}`}
              onClick={() => onChange(task.milestoneIds.filter((id) => id !== m.id))}
            >
              ×
            </button>
          </li>
        ))}
        {linked.length === 0 && <li className="text-slate-600">Not linked to a milestone.</li>}
      </ul>
      {rest.length > 0 && (
        <select
          aria-label="Link a milestone"
          value=""
          onChange={(e) => e.target.value && onChange([...task.milestoneIds, e.target.value])}
          className="input"
        >
          <option value="">Link a milestone…</option>
          {rest.map((m) => (
            <option key={m.id} value={m.id}>
              {m.code} {m.name}
            </option>
          ))}
        </select>
      )}
    </section>
  );
}
