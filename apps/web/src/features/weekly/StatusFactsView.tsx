import { formatShortDate } from '@planner/scheduler';
import type { StatusFacts } from '@planner/schema';
import { HealthBadge } from '@/features/projects/HealthBadge';
import { varianceText } from '@/features/projects/forecastText';

const refs = (items: { code: string; name: string }[]) =>
  items.length === 0 ? (
    <span className="text-slate-500">None</span>
  ) : (
    items.map((i) => `${i.code} ${i.name}`).join('; ')
  );

const launchText = (l: StatusFacts['launch']) =>
  l.kind === 'none' || !l.forecast
    ? 'No forecast'
    : `${l.kind === 'earliestPossible' ? 'Earliest possible ' : ''}${formatShortDate(l.forecast)}`;

/** The numbers behind a week's status. Live for a draft, frozen for a published week. */
export function StatusFactsView({ facts }: { facts: StatusFacts }) {
  const variance = varianceText(facts.launch.varianceWd, facts.launch.kind);
  return (
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
      <dt className="font-medium">Health</dt>
      <dd className="flex items-center gap-2">
        <HealthBadge health={facts.health} reason={facts.healthReason} />
        {facts.healthReason}
      </dd>
      <dt className="font-medium">Launch</dt>
      <dd>
        {launchText(facts.launch)}
        {facts.launch.target && `, target ${formatShortDate(facts.launch.target)}`}
        {variance && `, ${variance} vs baseline`}
      </dd>
      <dt className="font-medium">Progress</dt>
      <dd>
        {facts.percentComplete === null
          ? 'No estimates yet'
          : `${Math.round(facts.percentComplete)}% complete`}
      </dd>
      <dt className="font-medium">Finished this week</dt>
      <dd>{refs(facts.finished)}</dd>
      <dt className="font-medium">Started this week</dt>
      <dd>{refs(facts.started)}</dd>
      <dt className="font-medium">Slips vs baseline</dt>
      <dd>
        {facts.slips.length === 0 ? (
          <span className="text-slate-500">None</span>
        ) : (
          facts.slips.map((s) => `${s.code} ${s.name} +${s.days} wd`).join('; ')
        )}
      </dd>
      <dt className="font-medium">New RAID items</dt>
      <dd>
        {facts.newRaid.length === 0 ? (
          <span className="text-slate-500">None</span>
        ) : (
          facts.newRaid
            .map((r) => `${r.code}${r.severity ? ` (${r.severity})` : ''} ${r.description}`)
            .join('; ')
        )}
      </dd>
      <dt className="font-medium">Escalated</dt>
      <dd>
        {facts.escalatedRaid.length === 0 ? (
          <span className="text-slate-500">None</span>
        ) : (
          facts.escalatedRaid.map((r) => `${r.code} ${r.description}`).join('; ')
        )}
      </dd>
    </dl>
  );
}
