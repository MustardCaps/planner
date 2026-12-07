import type { Project } from '@planner/schema';
import { formatShortDate } from '@planner/scheduler';
import { varianceText } from '@/features/projects/forecastText';
import { ForecastCell } from '@/features/milestones/milestoneColumns';
import type { Plan } from '@/features/workplan/useSchedule';

export function MilestoneSummary({ project, plan }: { project: Project; plan: Plan | null }) {
  return (
    <section
      aria-label="Milestones"
      className="rounded border border-slate-200 bg-white p-4 lg:col-span-2"
    >
      <h2 className="mb-2 font-semibold">Milestones</h2>
      {project.milestones.length === 0 ? (
        <p className="text-sm text-slate-600">No milestones yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-slate-600">
            <tr>
              <th className="py-1">Milestone</th>
              <th>Target</th>
              <th>Forecast</th>
              <th>Variance</th>
            </tr>
          </thead>
          <tbody>
            {project.milestones.map((m) => {
              const f = plan?.milestones[m.id];
              return (
                <tr key={m.id} className="border-t border-slate-100 align-top">
                  <td className="py-1">
                    {m.code} {m.name}
                  </td>
                  <td>{m.target ? formatShortDate(m.target) : '—'}</td>
                  <td>
                    <ForecastCell f={f} />
                  </td>
                  <td>{varianceText(f?.variance, f?.kind) ?? '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
