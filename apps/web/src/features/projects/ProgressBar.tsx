interface Props {
  /** 0 to 100, or null when nothing has an estimate. */
  percent: number | null;
}

export function ProgressBar({ percent }: Props) {
  if (percent === null) return null;
  return (
    <div
      role="progressbar"
      aria-label="Percent complete"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"
    >
      <div className="h-full bg-accent" style={{ width: `${percent}%` }} />
    </div>
  );
}
