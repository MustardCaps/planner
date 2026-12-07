import { formatShortDate } from '@planner/scheduler';
import { HealthBadge } from '@/features/projects/HealthBadge';
import { ProgressBar } from '@/features/projects/ProgressBar';
import { forecastText, varianceText } from '@/features/projects/forecastText';
import type { PlanEditor } from '@/features/workplan/usePlanEditor';
import { MilestoneSummary } from './MilestoneSummary';
import { RisksAndWarnings } from './RisksAndWarnings';
import { slipsSince } from './summaryData';
import { calendarConfigOf } from '@/features/workplan/useSchedule';
import { usePublicConfig } from '@/features/session/useSession';

const when = (iso: string | null | undefined) => (iso ? formatShortDate(iso) : 'not set');

/** The one-page view: health, launch forecast against target and baseline, progress, and what needs attention. */
export function SummaryTab({ editor }: { editor: PlanEditor }) {
  const workWeek = usePublicConfig().data?.workWeek;
  const { project, plan, calendar } = editor;
  if (!project) return null;
  const c = plan?.project;
  const baseline = project.baselines.find((b) => b.active);
  const launch = c?.launchForecast ?? null;
  const slips =
    calendar && workWeek ? slipsSince(project, plan, calendarConfigOf(calendar, workWeek)) : [];

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section aria-label="Health" className="rounded border border-slate-200 bg-white p-4">
        <h2 className="mb-2 font-semibold">Health</h2>
        <div className="flex items-center gap-2">
          <HealthBadge health={c?.health ?? null} reason={c?.healthReason ?? null} />
          <span className="text-sm text-slate-700">{c?.healthReason}</span>
        </div>
        <ProgressBar percent={c?.percentComplete ?? null} />
        <p className="mt-2 text-sm text-slate-700">
          {c?.percentComplete === null || c?.percentComplete === undefined
            ? 'No estimates yet, so no percent complete.'
            : `${c.percentComplete}% complete`}
        </p>
      </section>
      <section aria-label="Launch" className="rounded border border-slate-200 bg-white p-4">
        <h2 className="mb-2 font-semibold">Launch</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-slate-600">Forecast</dt>
          <dd>
            {launch
              ? forecastText({ percentComplete: null, launchForecast: launch })
              : 'No forecast'}
          </dd>
          <dt className="text-slate-600">Target</dt>
          <dd>{when(project.targetLaunch)}</dd>
          <dt className="text-slate-600">Baseline</dt>
          <dd>{baseline ? `${when(baseline.launch)} (${baseline.label})` : 'No baseline set'}</dd>
          <dt className="text-slate-600">Variance</dt>
          <dd>{varianceText(c?.varianceWd, launch?.kind) ?? 'Nothing to compare yet'}</dd>
        </dl>
      </section>
      <MilestoneSummary project={project} plan={plan} />
      <RisksAndWarnings
        project={project}
        plan={plan}
        slips={slips}
        baselineLabel={baseline?.label ?? null}
      />
    </div>
  );
}
