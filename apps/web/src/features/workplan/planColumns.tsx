import { taskPercentComplete, formatShortDate } from '@planner/scheduler';
import type { ColumnDef, Table } from '@tanstack/react-table';
import type { Plan } from './useSchedule';
import type { Task, TaskRow } from './rows';

export interface ColumnContext {
  tasks: readonly Task[];
  milestones: readonly { id: string; code: string }[];
  plan: Plan | null;
  nameOf: (alias: string) => string;
  onSelect: (taskId: string) => void;
}

const dash = <span className="text-slate-400">—</span>;
const shortDay = (iso: string) => formatShortDate(iso).split(' ')[1]!;

/** The Start–Finish cell: dates, "Earliest possible …", or "No forecast", always with the reason. */
function Dates({ task, plan }: { task: Task; plan: Plan | null }) {
  const c = plan?.tasks[task.id];
  if (!c) return dash;
  if (c.kind === 'none') {
    return (
      <div>
        <div className="font-medium">No forecast</div>
        <div className="truncate text-xs text-slate-600" title={c.reason ?? ''}>
          {c.reason}
        </div>
      </div>
    );
  }
  const finish = c.finish ? shortDay(c.finish) : '';
  const start = c.start ? shortDay(c.start) : '';
  return (
    <div>
      <div>
        {c.kind === 'earliestPossible' ? `Earliest possible ${finish}` : `${start} – ${finish}`}
      </div>
      {c.kind === 'earliestPossible' && (
        <div className="truncate text-xs text-slate-600" title={c.reason ?? ''}>
          {c.reason}
        </div>
      )}
    </div>
  );
}

/** Cells read what they need from the table's `meta`, so the column list itself never changes. */
const ctxOf = (table: Table<TaskRow>) => table.options.meta as ColumnContext;
const codeOf = (table: Table<TaskRow>, id: string) =>
  ctxOf(table).tasks.find((t) => t.id === id)?.code ?? id;
const msCode = (table: Table<TaskRow>, id: string) =>
  ctxOf(table).milestones.find((m) => m.id === id)?.code ?? id;

/**
 * Defined once at module level on purpose: TanStack renders each cell as a component, and a new
 * list on every render would remount every cell every time.
 */
export const planColumns: ColumnDef<TaskRow>[] = [
  {
    id: 'code',
    header: 'ID',
    size: 76,
    cell: ({ row }) => (
      <span className="whitespace-nowrap font-mono text-xs">{row.original.task.code}</span>
    ),
  },
  {
    id: 'name',
    header: 'Task',
    size: 190,
    cell: ({ row, table }) => (
      <button
        type="button"
        onClick={() => ctxOf(table).onSelect(row.original.task.id)}
        className="max-w-full truncate text-left font-medium hover:underline"
        title={row.original.task.name}
      >
        {row.original.task.name}
      </button>
    ),
  },
  {
    id: 'owner',
    header: 'Owner',
    size: 104,
    cell: ({ row, table }) =>
      row.original.task.ownerAlias ? (
        <span className="block truncate">{ctxOf(table).nameOf(row.original.task.ownerAlias)}</span>
      ) : (
        dash
      ),
  },
  { id: 'pri', header: 'Pri', size: 38, cell: ({ row }) => row.original.task.priority ?? dash },
  {
    id: 'status',
    header: 'Status',
    size: 96,
    cell: ({ row }) => <span className="whitespace-nowrap">{row.original.task.status}</span>,
  },
  { id: 'loe', header: 'LOE', size: 42, cell: ({ row }) => row.original.task.loe ?? dash },
  {
    id: 'rem',
    header: 'Rem',
    size: 42,
    cell: ({ row }) => {
      const t = row.original.task;
      return t.status === 'Done' ? 0 : (t.remaining ?? t.loe ?? dash);
    },
  },
  {
    id: 'done',
    header: 'Done %',
    size: 54,
    cell: ({ row }) => {
      const p = taskPercentComplete(row.original.task);
      return p === null ? dash : `${Math.round(p * 100)}%`;
    },
  },
  {
    id: 'dates',
    header: 'Start – Finish',
    size: 160,
    cell: ({ row, table }) => <Dates task={row.original.task} plan={ctxOf(table).plan} />,
  },
  {
    id: 'preds',
    header: 'Predecessors',
    size: 96,
    cell: ({ row, table }) =>
      row.original.task.predecessorIds.length ? (
        <span className="text-xs">
          {row.original.task.predecessorIds.map((id) => codeOf(table, id)).join(', ')}
        </span>
      ) : (
        dash
      ),
  },
  {
    id: 'ms',
    header: 'MS',
    size: 56,
    cell: ({ row, table }) =>
      row.original.task.milestoneIds.length ? (
        <span className="text-xs">
          {row.original.task.milestoneIds.map((id) => msCode(table, id)).join(', ')}
        </span>
      ) : (
        dash
      ),
  },
  {
    id: 'warn',
    header: () => <span className="sr-only">Warnings</span>,
    size: 30,
    cell: ({ row, table }) => {
      const w = ctxOf(table).plan?.tasks[row.original.task.id]?.warnings ?? [];
      return w.length ? (
        <span
          role="img"
          aria-label={`${w.length} warning${w.length === 1 ? '' : 's'}: ${w.join('; ')}`}
          title={w.join('\n')}
        >
          ⚠️
        </span>
      ) : null;
    },
  },
];
