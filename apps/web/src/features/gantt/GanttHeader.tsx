import { HEADER_HEIGHT } from '@/features/workplan/layout';
import { widthOf, ticks, type Scale, type Zoom } from './ganttScale';

/** Month names, then day numbers (or week starts). The bottom strip belongs to the milestone lane. */
export function GanttHeader({ scale, zoom }: { scale: Scale; zoom: Zoom }) {
  const t = ticks(scale, zoom);
  return (
    <g aria-hidden="true">
      <rect width={widthOf(scale)} height={HEADER_HEIGHT} fill="#f1f5f9" />
      {t.months.map((m) => (
        <g key={m.x}>
          <line x1={m.x} x2={m.x} y1={0} y2={HEADER_HEIGHT} stroke="#cbd5e1" />
          <text x={m.x + 4} y={15} fontSize={11} fontWeight={600} fill="#334155">
            {m.width > 40 ? m.label : ''}
          </text>
        </g>
      ))}
      {t.marks.map((m) => (
        <text key={m.x} x={m.x + 2} y={34} fontSize={10} fill="#64748b">
          {m.label}
        </text>
      ))}
    </g>
  );
}
