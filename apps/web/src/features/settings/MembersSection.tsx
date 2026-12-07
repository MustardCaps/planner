import { Link } from 'react-router-dom';
import { usePeopleNames } from '@/features/workplan/usePeopleNames';
import { tasksOwnedBy } from '@/features/workplan/planEdits';
import type { PlanEditor } from '@/features/workplan/usePlanEditor';

/** Who works on the project and how much of their time it gets. */
export function MembersSection({ editor }: { editor: PlanEditor }) {
  const { people, nameOf } = usePeopleNames();
  const project = editor.project!;
  const available = people.filter((p) => !project.members.some((m) => m.alias === p.alias));
  return (
    <section aria-label="Members" className="space-y-3">
      <h2 className="text-lg font-semibold">Members</h2>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-slate-600">
          <tr>
            <th className="py-1">Person</th>
            <th>Capacity (%)</th>
            <th>Tasks owned</th>
            <th>
              <span className="sr-only">Remove</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {project.members.map((m) => {
            const owned = tasksOwnedBy(project, m.alias);
            const name = nameOf(m.alias);
            return (
              <tr key={m.alias} className="border-t border-slate-100">
                <td className="py-1">{name}</td>
                <td>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={5}
                    aria-label={`Capacity for ${name}`}
                    defaultValue={Math.round(m.capacity * 100)}
                    disabled={!editor.canEdit}
                    onChange={(e) => {
                      const pct = e.target.valueAsNumber;
                      if (pct >= 0 && pct <= 100) editor.setCapacity(m.alias, pct / 100);
                    }}
                    className="w-20 rounded border border-slate-300 px-2 py-1"
                  />
                </td>
                <td>{owned}</td>
                <td className="text-right">
                  {editor.canEdit && (
                    <button
                      type="button"
                      disabled={owned > 0}
                      title={owned > 0 ? 'Give their tasks to someone else first' : undefined}
                      aria-label={`Remove ${name}`}
                      onClick={() => editor.removeMember(m.alias)}
                      className="text-red-700 underline disabled:text-slate-400 disabled:no-underline"
                    >
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {editor.canEdit && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <select
            aria-label="Add a member"
            value=""
            onChange={(e) => e.target.value && editor.addMember(e.target.value)}
            className="rounded border border-slate-300 bg-white px-2 py-1"
          >
            <option value="">Add member…</option>
            {available.map((p) => (
              <option key={p.alias} value={p.alias}>
                {p.name}
              </option>
            ))}
          </select>
          <span className="text-slate-600">
            Not listed? Add them on the{' '}
            <Link to="/team" className="text-accent underline">
              Team
            </Link>{' '}
            page first.
          </span>
        </div>
      )}
    </section>
  );
}
