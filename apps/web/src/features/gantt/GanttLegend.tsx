const swatch = 'inline-block h-3 w-5 rounded-sm align-middle';

export function GanttLegend() {
  return (
    <ul
      aria-label="Chart legend"
      className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-700"
    >
      <li>
        <span className={`${swatch} bg-indigo-600`} /> Forecast (done part darker)
      </li>
      <li>
        <span className={`${swatch} border border-dashed border-indigo-600 bg-white`} /> Earliest
        possible
      </li>
      <li>
        <span className={`${swatch} bg-slate-400`} /> Baseline
      </li>
      <li>
        <span className={`${swatch} border-2 border-red-600 bg-indigo-300`} /> Has warnings
      </li>
      <li>
        <span className={`${swatch} bg-slate-200`} /> Weekend
      </li>
      <li>
        <span className={`${swatch} bg-amber-200`} /> Holiday
      </li>
      <li>
        <span className={`${swatch} bg-red-200`} /> Blocked window
      </li>
      <li>
        <span className={`${swatch} bg-orange-200`} /> Owner unavailable
      </li>
      <li>
        <span aria-hidden="true" className="text-indigo-600">
          ◆
        </span>{' '}
        Milestone forecast{' '}
        <span aria-hidden="true" className="ml-2">
          ▢
        </span>{' '}
        Target
      </li>
      <li>
        <span className="inline-block h-3 w-0.5 bg-red-600 align-middle" /> Today
      </li>
      <li>Drag a bar to pin its start; hold Shift to pin its end.</li>
    </ul>
  );
}
