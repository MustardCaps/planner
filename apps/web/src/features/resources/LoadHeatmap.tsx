import { formatShortDate } from '@planner/scheduler';
import type { Resources } from './resourceData';

const pct = (x: number) => (Number.isFinite(x) ? `${Math.round(x * 100)}%` : '∞');

/** Over 100% is red, 80–100% amber, anything lower neutral. Colour is never the only signal. */
const shade = (x: number) =>
  x > 1 + 1e-9
    ? 'bg-red-200 text-red-900 font-semibold'
    : x >= 0.8
      ? 'bg-amber-100 text-amber-900'
      : x > 0
        ? 'bg-emerald-50 text-slate-800'
        : 'text-slate-400';

interface Props {
  resources: Resources;
  nameOf: (alias: string) => string;
}

/** Weekly load per person: effort scheduled that week ÷ what they can give that week. */
export function LoadHeatmap({ resources, nameOf }: Props) {
  const { weeks, people, weekly } = resources;
  if (weeks.length === 0) return null;
  return (
    <div className="overflow-x-auto rounded border border-slate-200 bg-white">
      <table className="border-collapse text-xs" aria-label="Weekly load">
        <thead>
          <tr className="bg-slate-100">
            <th className="px-2 py-2 text-left font-semibold">Week of</th>
            {weeks.map((w) => (
              <th key={w} className="min-w-14 px-2 py-2 font-semibold">
                {formatShortDate(w).split(' ')[1]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {people.map((p) => (
            <tr key={p.alias} className="border-t border-slate-100">
              <th scope="row" className="px-2 py-1 text-left font-medium">
                {nameOf(p.alias)}
              </th>
              {weeks.map((w) => {
                const x = weekly[p.alias]?.[w] ?? 0;
                return (
                  <td
                    key={w}
                    className={`px-2 py-1 text-center ${shade(x)}`}
                    title={x > 1 ? 'Over capacity' : undefined}
                  >
                    {x > 0 ? pct(x) : '–'}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
