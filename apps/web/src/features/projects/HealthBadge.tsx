import type { HealthLevel } from '@planner/schema';

const STYLES: Record<HealthLevel, { label: string; classes: string }> = {
  green: { label: 'Green', classes: 'bg-green-100 text-green-800' },
  amber: { label: 'Amber', classes: 'bg-amber-100 text-amber-800' },
  red: { label: 'Red', classes: 'bg-red-100 text-red-800' },
};

interface Props {
  health: HealthLevel | null;
  /** The rule that fired. Shown on hover and read out, so colour is never the only signal. */
  reason: string | null;
}

export function HealthBadge({ health, reason }: Props) {
  if (!health) return null;
  const { label, classes } = STYLES[health];
  return (
    <span
      title={reason ?? undefined}
      aria-label={reason ? `Health: ${reason}` : `Health: ${label}`}
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${classes}`}
    >
      {label}
    </span>
  );
}
