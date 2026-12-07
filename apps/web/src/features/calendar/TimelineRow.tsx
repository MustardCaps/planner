import type { ReactNode } from 'react';

interface Props {
  label: string;
  /** The bars, positioned by percentage inside the track. */
  children: ReactNode;
}

/** One row of the timeline: a name on the left and a track for the bars. */
export function TimelineRow({ label, children }: Props) {
  return (
    <div className="flex items-stretch border-b border-slate-100">
      <div className="w-40 shrink-0 truncate py-2 pr-2 text-sm">{label}</div>
      <ul aria-label={`${label}: time off`} className="relative m-0 h-9 flex-1 list-none p-0">
        {children}
      </ul>
    </div>
  );
}
