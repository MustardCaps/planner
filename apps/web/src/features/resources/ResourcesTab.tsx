import { formatShortDate } from '@planner/scheduler';
import { useNavigate } from 'react-router-dom';
import { usePublicConfig } from '@/features/session/useSession';
import { usePeopleNames } from '@/features/workplan/usePeopleNames';
import type { PlanEditor } from '@/features/workplan/usePlanEditor';
import { calendarConfigOf } from '@/features/workplan/useSchedule';
import { useWorkPlanUi } from '@/features/workplan/useWorkPlanUi';
import { LoadHeatmap } from './LoadHeatmap';
import { resourcesOf } from './resourceData';

const days = (n: number) => (Math.round(n * 10) / 10).toString();

/** Who has how much work between today and the launch forecast, and when they are over capacity. */
export function ResourcesTab({ editor }: { editor: PlanEditor }) {
  const { nameOf } = usePeopleNames();
  const navigate = useNavigate();
  const workWeek = usePublicConfig().data?.workWeek;
  const { project, plan, calendar, today } = editor;
  if (editor.failed) return <p role="alert">Could not load this plan.</p>;
  if (!project || !calendar || !workWeek || !today) return <p>Loading…</p>;

  const res = resourcesOf(project, plan, today, calendarConfigOf(calendar, workWeek));
  const showTasksOf = (alias: string) => {
    useWorkPlanUi.getState().setFilters({ owner: alias });
    void navigate(`/projects/${project.id}/work-plan`);
  };

  if (project.members.length === 0)
    return <p className="rounded border border-dashed p-6 text-slate-600">No members yet.</p>;

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-700">
        {res.window
          ? `Window: ${formatShortDate(res.window.from)} to the launch forecast, ${formatShortDate(res.window.to)}.`
          : 'The launch has no forecast yet, so there is no window to measure.'}
      </p>
      <div className="overflow-x-auto rounded border border-slate-200 bg-white">
        <table className="w-full text-sm" aria-label="People">
          <thead>
            <tr className="bg-slate-100 text-left text-xs">
              {[
                'Person',
                'Capacity',
                'Available days',
                'Remaining effort',
                'Allocation',
                'Missing estimates',
              ].map((h) => (
                <th key={h} className="px-3 py-2 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {res.people.map((p) => (
              <tr key={p.alias} className="border-t border-slate-100">
                <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => showTasksOf(p.alias)}
                    className="font-medium hover:underline"
                    title="Show their tasks in the Work Plan"
                  >
                    {nameOf(p.alias)}
                  </button>
                </td>
                <td className="px-3 py-2">{Math.round(p.capacity * 100)}%</td>
                <td className="px-3 py-2">{res.window ? days(p.availableDays) : '—'}</td>
                <td className="px-3 py-2">{days(p.remainingDays)}</td>
                <td
                  className={`px-3 py-2 ${p.allocation !== null && p.allocation > 1 ? 'font-semibold text-red-800' : ''}`}
                >
                  {p.allocation === null ? '—' : `${Math.round(p.allocation * 100)}%`}
                </td>
                <td className="px-3 py-2">{p.missingEstimates || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="font-semibold">Weekly load</h2>
      <LoadHeatmap resources={res} nameOf={nameOf} />
      <p className="text-xs text-slate-600">
        Load is this project only: effort scheduled that week ÷ what the person can give that week.
        Over 100% is red.
      </p>
    </div>
  );
}
