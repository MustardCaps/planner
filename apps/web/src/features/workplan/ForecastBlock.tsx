import { formatShortDate } from '@planner/scheduler';
import type { ComputedTask } from '@planner/schema';

/** What the scheduler decided for this task, and why. Never blank: "No forecast" always has a reason. */
export function ForecastBlock({ computed }: { computed: ComputedTask | undefined }) {
  if (!computed) return null;
  const when =
    computed.kind === 'none' || !computed.finish
      ? `No forecast${computed.reason ? `: ${computed.reason}` : ''}`
      : `${computed.kind === 'earliestPossible' ? 'Earliest possible: ' : ''}${computed.start ? `${formatShortDate(computed.start)} to ` : ''}${formatShortDate(computed.finish)}`;
  return (
    <section aria-label="Forecast" className="rounded bg-slate-100 p-3 text-sm">
      <h3 className="font-medium">Forecast</h3>
      <p>{when}</p>
      <p className="mt-1 text-slate-700">{computed.why}</p>
      {computed.warnings.length > 0 && (
        <ul className="mt-2 list-inside list-disc text-red-800">
          {computed.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
