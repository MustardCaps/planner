import { formatShortDate, taskPercentComplete } from '@planner/scheduler';
import type { ComputedTask } from '@planner/schema';
import type { Task } from '@/features/workplan/rows';
import { spanOf, type Scale } from './ganttScale';
import { useBarDrag } from './useBarDrag';

interface Props {
  scale: Scale;
  task: Task;
  computed: ComputedTask;
  /** Row top (y) and height inside the chart. */
  y: number;
  height: number;
  selected: boolean;
  canEdit: boolean;
  baseline: { start: string | null; finish: string | null } | undefined;
  onSelect: () => void;
  /** Pin the start (or, with Shift, the end) to a new date `days` away from where it is. */
  onMove: (days: number, end: boolean) => void;
}

/** One task's bar: forecast, done portion, optional baseline ghost, and drag-to-pin. */
export function GanttBar({
  scale,
  task,
  computed: c,
  y,
  height,
  selected,
  canEdit,
  baseline,
  onSelect,
  onMove,
}: Props) {
  const { drag, handlers } = useBarDrag({
    pxPerDay: scale.pxPerDay,
    enabled: canEdit,
    onClick: onSelect,
    onDrop: onMove,
  });
  if (!c.start || !c.finish) return null;
  const span = spanOf(scale, c.start, c.finish);
  const dx = (drag?.days ?? 0) * scale.pxPerDay;
  const x = span.x + (drag && !drag.end ? dx : 0);
  const width = Math.max(scale.pxPerDay, span.width + (drag?.end ? dx : 0));
  const barH = Math.min(18, height - 14);
  const top = y + (height - barH) / 2 - 2;
  const done = (taskPercentComplete(task) ?? 0) * width;
  const early = c.kind === 'earliestPossible';
  const warn = c.warnings.length > 0;
  const ghost =
    baseline?.start && baseline.finish ? spanOf(scale, baseline.start, baseline.finish) : null;
  const label = `${task.code} ${task.name}, ${early ? 'earliest possible ' : ''}${formatShortDate(c.start)} to ${formatShortDate(c.finish)}`;

  return (
    <g>
      {ghost && (
        <rect x={ghost.x} y={top + barH + 1} width={ghost.width} height={3} fill="#94a3b8">
          <title>Baseline</title>
        </rect>
      )}
      <g
        role="button"
        tabIndex={0}
        aria-label={label}
        aria-pressed={selected}
        className={canEdit ? 'cursor-grab' : 'cursor-pointer'}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect()}
        {...handlers}
      >
        <title>{`${label}${warn ? `\n⚠ ${c.warnings.join('\n⚠ ')}` : ''}`}</title>
        <rect
          x={x}
          y={top}
          width={width}
          height={barH}
          rx={3}
          fill={early ? '#ffffff' : '#a5b4fc'}
          stroke={warn ? '#dc2626' : '#4f46e5'}
          strokeWidth={warn || selected ? 2 : 1}
          strokeDasharray={early ? '4 3' : undefined}
        />
        {!early && done > 0 && (
          <rect x={x} y={top} width={Math.min(done, width)} height={barH} rx={3} fill="#4f46e5" />
        )}
        {warn && (
          <text x={x + width + 4} y={top + barH - 4} fontSize={12}>
            ⚠
          </text>
        )}
      </g>
    </g>
  );
}
