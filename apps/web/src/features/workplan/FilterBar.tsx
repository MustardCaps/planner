import type { Project } from '@planner/schema';
import { NO_FILTERS, useWorkPlanUi } from './useWorkPlanUi';

interface Props {
  project: Project;
  nameOf: (alias: string) => string;
}

const select = 'rounded border border-slate-300 bg-white px-2 py-1 text-sm';

export function FilterBar({ project, nameOf }: Props) {
  const filters = useWorkPlanUi((s) => s.filters);
  const setFilters = useWorkPlanUi((s) => s.setFilters);
  const owners = [...new Set(project.tasks.flatMap((t) => t.ownerAlias ?? []))];
  const active = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS);
  return (
    <div role="group" aria-label="Filters" className="flex flex-wrap items-center gap-2 text-sm">
      <label className="flex items-center gap-1">
        Owner
        <select
          className={select}
          value={filters.owner}
          onChange={(e) => setFilters({ owner: e.target.value })}
        >
          <option value="">All</option>
          <option value="-">Unassigned</option>
          {owners.map((a) => (
            <option key={a} value={a}>
              {nameOf(a)}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-1">
        Status
        <select
          className={select}
          value={filters.status}
          onChange={(e) => setFilters({ status: e.target.value })}
        >
          <option value="">All</option>
          {['Not started', 'In progress', 'Blocked', 'Done'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-1">
        Priority
        <select
          className={select}
          value={filters.priority}
          onChange={(e) => setFilters({ priority: e.target.value })}
        >
          <option value="">All</option>
          <option value="-">None</option>
          {['P0', 'P1', 'P2', 'P3'].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-1">
        Workstream
        <select
          className={select}
          value={filters.workstream}
          onChange={(e) => setFilters({ workstream: e.target.value })}
        >
          <option value="">All</option>
          {project.workstreams.map((w) => (
            <option key={w.id} value={w.id}>
              {w.num}. {w.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-1">
        <input
          type="checkbox"
          checked={filters.warningsOnly}
          onChange={(e) => setFilters({ warningsOnly: e.target.checked })}
        />
        Warnings only
      </label>
      {active && (
        <button
          type="button"
          className="text-accent underline"
          onClick={() => setFilters(NO_FILTERS)}
        >
          Clear filters
        </button>
      )}
    </div>
  );
}
