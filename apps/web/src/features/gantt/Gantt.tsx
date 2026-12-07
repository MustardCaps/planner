import type { CalendarView, Project } from '@planner/schema';
import { useEffect, useRef } from 'react';
import { HEADER_HEIGHT, heightOf, rowOffsets } from '@/features/workplan/layout';
import type { PlanRow } from '@/features/workplan/rows';
import type { Plan } from '@/features/workplan/useSchedule';
import type { Density, Zoom } from '@/features/workplan/useWorkPlanUi';
import { GanttBackdrop } from './GanttBackdrop';
import { GanttBar } from './GanttBar';
import { GanttHeader } from './GanttHeader';
import { GanttMilestones } from './GanttMilestones';
import {
  calendarBands,
  chartRange,
  MIN_DAYS,
  makeScale,
  shiftDate,
  timeOffBands,
  widthOf,
  xOf,
} from './ganttScale';

interface Props {
  rows: PlanRow[];
  project: Project;
  plan: Plan | null;
  calendar: CalendarView | undefined;
  workWeek: readonly number[];
  today: string;
  zoom: Zoom;
  density: Density;
  selectedId: string | null;
  canEdit: boolean;
  onSelect: (taskId: string) => void;
  /** Drag result: pin this task's start (or end) to a date. */
  onPin: (taskId: string, which: 'start' | 'end', date: string) => void;
}

export function Gantt({
  rows,
  project,
  plan,
  calendar,
  workWeek,
  today,
  zoom,
  density,
  selectedId,
  canEdit,
  onSelect,
  onPin,
}: Props) {
  const dates = [
    project.startDate,
    project.targetLaunch,
    ...Object.values(plan?.tasks ?? {}).flatMap((t) => [t.start, t.finish]),
    ...Object.values(plan?.milestones ?? {}).map((m) => m.forecast),
    ...project.milestones.map((m) => m.target),
  ];
  const range = chartRange(dates, today, MIN_DAYS[zoom]);
  const scale = makeScale(range.from, range.to, zoom);
  const offsets = rowOffsets(rows, density);
  const bands = calendarBands(scale, {
    workWeek,
    holidays: (calendar?.holidays ?? []).filter((h) => !h.removed),
    blockedWindows: calendar?.blockedWindows ?? [],
  });
  const baseline = project.baselines.find((b) => b.active);
  const offBy = (alias: string | null) =>
    alias
      ? (calendar?.timeOff ?? []).filter((t) => t.alias === alias && t.countsAsUnavailable)
      : [];

  const scroller = useRef<HTMLDivElement>(null);
  const scrolledToToday = useRef(false);
  const todayX = xOf(scale, today);
  useEffect(() => {
    if (scrolledToToday.current || !scroller.current) return;
    scroller.current.scrollLeft = Math.max(0, todayX - 120);
    scrolledToToday.current = true;
  }, [todayX]);

  return (
    <div ref={scroller} className="min-w-0 flex-1 overflow-x-auto">
      <svg
        width={widthOf(scale)}
        height={HEADER_HEIGHT + (offsets.at(-1) ?? 0)}
        role="group"
        aria-label="Gantt chart"
      >
        <GanttBackdrop
          scale={scale}
          rows={rows}
          offsets={offsets}
          density={density}
          bands={bands}
          today={today}
        />
        <GanttHeader scale={scale} zoom={zoom} />
        <GanttMilestones scale={scale} project={project} plan={plan} />
        {rows.map((r, i) => {
          if (r.kind !== 'task') return null;
          const y = HEADER_HEIGHT + offsets[i]!;
          const c = plan?.tasks[r.task.id];
          return (
            <g key={r.key}>
              {timeOffBands(scale, offBy(r.task.ownerAlias)).map((b) => (
                <rect
                  key={b.x}
                  x={b.x}
                  y={y}
                  width={b.width}
                  height={heightOf(r, density)}
                  fill="#fed7aa"
                  opacity={0.7}
                >
                  <title>Owner unavailable</title>
                </rect>
              ))}
              {c && (
                <GanttBar
                  scale={scale}
                  task={r.task}
                  computed={c}
                  y={y}
                  height={heightOf(r, density)}
                  selected={r.task.id === selectedId}
                  canEdit={canEdit}
                  baseline={baseline?.items[r.task.id]}
                  onSelect={() => onSelect(r.task.id)}
                  onMove={(days, end) =>
                    onPin(
                      r.task.id,
                      end ? 'end' : 'start',
                      shiftDate((end ? c.finish : c.start) ?? today, days),
                    )
                  }
                />
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
