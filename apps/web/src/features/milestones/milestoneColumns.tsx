import { formatShortDate } from '@planner/scheduler';
import type { ComputedMilestone } from '@planner/schema';
import type { ColumnDef, Table } from '@tanstack/react-table';
import { varianceText } from '@/features/projects/forecastText';
import type { Milestone } from '@/features/workplan/planEdits';

export interface MilestoneContext {
  forecasts: Record<string, ComputedMilestone | undefined>;
  /** The active baseline's finish for each milestone. */
  baseline: Record<string, string | null | undefined>;
  nameOf: (alias: string) => string;
  onEdit: (id: string) => void;
}

const ctxOf = (table: Table<Milestone>) => table.options.meta as MilestoneContext;
const dash = <span className="text-slate-400">—</span>;
const day = (iso: string) => formatShortDate(iso);

/** A forecast, an "Earliest possible" lower bound, or "No forecast" with the reason. */
export function ForecastCell({ f }: { f: ComputedMilestone | undefined }) {
  if (!f) return dash;
  if (f.kind === 'none' || !f.forecast) {
    return (
      <div>
        <div className="font-medium">No forecast</div>
        <div className="text-xs text-slate-600">{f.reason}</div>
      </div>
    );
  }
  return (
    <div>
      <div>
        {f.kind === 'earliestPossible' ? `Earliest possible ${day(f.forecast)}` : day(f.forecast)}
      </div>
      {f.kind === 'earliestPossible' && <div className="text-xs text-slate-600">{f.reason}</div>}
      {f.warnings.map((w) => (
        <div key={w} className="text-xs text-red-800">
          ⚠ {w}
        </div>
      ))}
    </div>
  );
}

/** Defined once at module level so the table doesn't remount its cells on every render. */
export const milestoneColumns: ColumnDef<Milestone>[] = [
  { id: 'code', header: 'Code', size: 56, cell: ({ row }) => row.original.code },
  {
    id: 'name',
    header: 'Milestone',
    size: 200,
    cell: ({ row, table }) => (
      <button
        type="button"
        onClick={() => ctxOf(table).onEdit(row.original.id)}
        className="text-left font-medium hover:underline"
      >
        {row.original.name}
      </button>
    ),
  },
  {
    id: 'acceptance',
    header: 'Acceptance criteria',
    size: 260,
    cell: ({ row }) => row.original.acceptance || dash,
  },
  {
    id: 'owner',
    header: 'Owner',
    size: 110,
    cell: ({ row, table }) =>
      row.original.ownerAlias ? ctxOf(table).nameOf(row.original.ownerAlias) : dash,
  },
  {
    id: 'target',
    header: 'Target',
    size: 100,
    cell: ({ row }) => (row.original.target ? day(row.original.target) : dash),
  },
  {
    id: 'baseline',
    header: 'Baseline',
    size: 100,
    cell: ({ row, table }) => {
      const b = ctxOf(table).baseline[row.original.id];
      return b ? day(b) : dash;
    },
  },
  {
    id: 'forecast',
    header: 'Forecast',
    size: 190,
    cell: ({ row, table }) => <ForecastCell f={ctxOf(table).forecasts[row.original.id]} />,
  },
  {
    id: 'variance',
    header: 'Variance',
    size: 100,
    cell: ({ row, table }) => {
      const f = ctxOf(table).forecasts[row.original.id];
      return varianceText(f?.variance, f?.kind) ?? dash;
    },
  },
  {
    id: 'confidence',
    header: 'Confidence',
    size: 90,
    cell: ({ row }) => row.original.confidence ?? dash,
  },
];
