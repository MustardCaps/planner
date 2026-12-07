import { formatShortDate } from '@planner/scheduler';
import type { Project } from '@planner/schema';
import type { Plan } from '@/features/workplan/useSchedule';
import { xOf, type Scale } from './ganttScale';

const LANE_Y = 52; // centre of the milestone strip at the bottom of the header

/** Milestone forecasts as filled diamonds and targets as hollow markers, in the header strip. */
export function GanttMilestones({
  scale,
  project,
  plan,
}: {
  scale: Scale;
  project: Project;
  plan: Plan | null;
}) {
  return (
    <g>
      {project.milestones.map((m) => {
        const f = plan?.milestones[m.id];
        const half = scale.pxPerDay / 2;
        return (
          <g key={m.id}>
            {m.target && (
              <rect
                x={xOf(scale, m.target) + half - 4}
                y={LANE_Y - 4}
                width={8}
                height={8}
                fill="none"
                stroke="#64748b"
                strokeWidth={1.5}
              >
                <title>{`${m.code} target ${formatShortDate(m.target)}`}</title>
              </rect>
            )}
            {f?.forecast && (
              <g transform={`translate(${xOf(scale, f.forecast) + half} ${LANE_Y})`}>
                <path
                  d="M0 -8 L8 0 L0 8 L-8 0 Z"
                  fill={f.kind === 'concrete' ? '#4f46e5' : '#ffffff'}
                  stroke="#4f46e5"
                  strokeWidth={1.5}
                  strokeDasharray={f.kind === 'concrete' ? undefined : '3 2'}
                >
                  <title>{`${m.code} ${m.name}: ${f.kind === 'concrete' ? '' : 'earliest possible '}${formatShortDate(f.forecast)}`}</title>
                </path>
                <text x={11} y={4} fontSize={10} fill="#334155">
                  {m.code}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}
