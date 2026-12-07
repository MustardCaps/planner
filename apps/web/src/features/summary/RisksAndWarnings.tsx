import type { Project } from '@planner/schema';
import type { Plan } from '@/features/workplan/useSchedule';
import { tasksWithWarnings, topRisks, type Slip } from './summaryData';

interface Props {
  project: Project;
  plan: Plan | null;
  slips: Slip[];
  baselineLabel: string | null;
}

const box = 'rounded border border-slate-200 bg-white p-4';

/** What needs attention: the worst open risks, tasks the scheduler warns about, and slips since the baseline. */
export function RisksAndWarnings({ project, plan, slips, baselineLabel }: Props) {
  const risks = topRisks(project);
  const warned = tasksWithWarnings(project, plan);
  return (
    <>
      <section aria-label="Top risks" className={box}>
        <h2 className="mb-2 font-semibold">Top risks</h2>
        {risks.length === 0 ? (
          <p className="text-sm text-slate-600">No open risks recorded.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {risks.map(({ item, severity }) => (
              <li key={item.id}>
                <strong>{severity}</strong> · {item.code} {item.description}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-label="Tasks with warnings" className={box}>
        <h2 className="mb-2 font-semibold">Tasks with warnings</h2>
        {warned.length === 0 ? (
          <p className="text-sm text-slate-600">None.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {warned.map(({ task, warnings }) => (
              <li key={task.id}>
                <span aria-hidden="true">⚠️</span> {task.code} {task.name}: {warnings.join('; ')}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-label="Slips since the baseline" className={`${box} lg:col-span-2`}>
        <h2 className="mb-2 font-semibold">Slips since the baseline</h2>
        {!baselineLabel ? (
          <p className="text-sm text-slate-600">
            Set a baseline in Settings to see what has slipped.
          </p>
        ) : slips.length === 0 ? (
          <p className="text-sm text-slate-600">
            Nothing is forecast later than “{baselineLabel}”.
          </p>
        ) : (
          <ul className="space-y-1 text-sm">
            {slips.map((s) => (
              <li key={s.code}>
                {s.code} {s.name}: <strong>+{s.days} wd</strong> vs “{baselineLabel}”
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
