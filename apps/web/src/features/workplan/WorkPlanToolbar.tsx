import { useWorkPlanUi, type Density, type GroupBy, type Zoom } from './useWorkPlanUi';

interface Props {
  canEdit: boolean;
  groupKeys: string[];
  onAddTask: () => void;
  onAddWorkstream: () => void;
}

const btn = 'rounded border border-slate-300 bg-white px-3 py-1 text-sm hover:bg-slate-50';

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex overflow-hidden rounded border border-slate-300"
    >
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={`px-3 py-1 text-sm ${value === v ? 'bg-accent text-white' : 'bg-white hover:bg-slate-50'}`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function WorkPlanToolbar({ canEdit, groupKeys, onAddTask, onAddWorkstream }: Props) {
  const ui = useWorkPlanUi();
  return (
    <div className="flex flex-wrap items-center gap-3">
      {canEdit && (
        <>
          <button
            type="button"
            onClick={onAddTask}
            className="rounded bg-accent px-3 py-1 text-sm text-white"
          >
            + Task
          </button>
          <button type="button" onClick={onAddWorkstream} className={btn}>
            + Workstream
          </button>
        </>
      )}
      <label className="flex items-center gap-1 text-sm">
        Group by
        <select
          value={ui.groupBy}
          onChange={(e) => ui.setGroupBy(e.target.value as GroupBy)}
          className="rounded border border-slate-300 bg-white px-2 py-1"
        >
          <option value="workstream">Workstream</option>
          <option value="owner">Owner</option>
          <option value="milestone">Milestone</option>
          <option value="none">Nothing</option>
        </select>
      </label>
      <button type="button" className={btn} onClick={() => ui.collapseAll(groupKeys)}>
        Collapse all
      </button>
      <button type="button" className={btn} onClick={ui.expandAll}>
        Expand all
      </button>
      <Segmented<Zoom>
        label="Zoom"
        value={ui.zoom}
        onChange={ui.setZoom}
        options={[
          ['day', 'Day'],
          ['week', 'Week'],
          ['month', 'Month'],
        ]}
      />
      <Segmented<Density>
        label="Row size"
        value={ui.density}
        onChange={ui.setDensity}
        options={[
          ['compact', 'Compact'],
          ['full', 'Full'],
        ]}
      />
    </div>
  );
}
