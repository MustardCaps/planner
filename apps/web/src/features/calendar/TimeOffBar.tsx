import type { TimeOffView } from '@planner/schema';
import { formatShortDate } from '@planner/scheduler';
import { timeOffLabel } from './timelineLayout';

interface Props {
  entry: TimeOffView;
  geometry: { left: number; width: number };
  /** Only the person and admins can edit; they get a button, everyone else plain text. */
  onEdit: (() => void) | null;
}

export function TimeOffBar({ entry, geometry, onEdit }: Props) {
  const label = timeOffLabel(entry);
  const dates = `${formatShortDate(entry.from)} to ${formatShortDate(entry.to)}`;
  const color = entry.countsAsUnavailable
    ? 'bg-amber-200 text-amber-900'
    : 'bg-sky-200 text-sky-900';
  const classes = `absolute top-1 h-7 overflow-hidden whitespace-nowrap rounded px-1.5 text-xs leading-7 ${color}`;
  const style = { left: `${geometry.left}%`, width: `${geometry.width}%` };
  return (
    <li style={style} className={classes} title={`${label} (${dates})`}>
      {onEdit ? (
        <button type="button" onClick={onEdit} className="w-full text-left">
          {label}
          <span className="sr-only">, {dates}. Edit</span>
        </button>
      ) : (
        <>
          {label}
          <span className="sr-only">, {dates}</span>
        </>
      )}
    </li>
  );
}
