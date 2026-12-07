import { GROUP_HEIGHT, HEADER_HEIGHT, heightOf } from '@/features/workplan/layout';
import type { PlanRow } from '@/features/workplan/rows';
import type { Density } from '@/features/workplan/useWorkPlanUi';
import { widthOf, xOf, type Band, type Scale } from './ganttScale';

const FILL: Record<Band['kind'], string> = {
  weekend: '#f1f5f9',
  holiday: '#fde68a',
  blocked: 'url(#blocked-hatch)',
};

interface Props {
  scale: Scale;
  rows: PlanRow[];
  offsets: number[];
  density: Density;
  bands: Band[];
  today: string;
}

/** Row stripes, shaded days, and the today line: everything drawn behind the bars. */
export function GanttBackdrop({ scale, rows, offsets, density, bands, today }: Props) {
  const height = offsets.at(-1) ?? 0;
  const todayX = xOf(scale, today) + scale.pxPerDay / 2;
  return (
    <g>
      <defs>
        <pattern
          id="blocked-hatch"
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="6" height="6" fill="#fecaca" />
          <line x1="0" y1="0" x2="0" y2="6" stroke="#f87171" strokeWidth="2" />
        </pattern>
      </defs>
      {rows.map((r, i) => (
        <rect
          key={r.key}
          x={0}
          y={HEADER_HEIGHT + offsets[i]!}
          width={widthOf(scale)}
          height={heightOf(r, density)}
          fill={r.kind === 'group' ? '#e2e8f0' : '#ffffff'}
          stroke="#f1f5f9"
        />
      ))}
      {bands.map((b) => (
        <rect
          key={`${b.kind}-${b.x}-${b.label}`}
          x={b.x}
          y={HEADER_HEIGHT}
          width={b.width}
          height={height}
          fill={FILL[b.kind]}
          opacity={b.kind === 'weekend' ? 0.7 : 0.55}
        >
          <title>{b.label}</title>
        </rect>
      ))}
      {rows.map((r, i) =>
        r.kind === 'group' ? (
          <rect
            key={`g-${r.key}`}
            x={0}
            y={HEADER_HEIGHT + offsets[i]!}
            width={widthOf(scale)}
            height={GROUP_HEIGHT}
            fill="#cbd5e1"
            opacity={0.5}
          />
        ) : null,
      )}
      <line
        x1={todayX}
        x2={todayX}
        y1={0}
        y2={HEADER_HEIGHT + height}
        stroke="#dc2626"
        strokeWidth={1.5}
      >
        <title>{`Today (${today})`}</title>
      </line>
    </g>
  );
}
