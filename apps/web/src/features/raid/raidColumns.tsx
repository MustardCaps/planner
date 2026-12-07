import { formatShortDate, severityOf } from '@planner/scheduler';
import type { ColumnDef, Table } from '@tanstack/react-table';
import type { RaidItem } from './raidEdits';

export interface RaidContext {
  nameOf: (alias: string) => string;
  /** Task id → code, for the Related column. */
  taskCode: (id: string) => string;
  onEdit: (id: string) => void;
}

const ctxOf = (table: Table<RaidItem>) => table.options.meta as RaidContext;
const dash = <span className="text-slate-400">—</span>;
const SEVERITY_STYLE = {
  High: 'bg-red-100 text-red-800',
  Medium: 'bg-amber-100 text-amber-800',
  Low: 'bg-slate-100 text-slate-700',
} as const;

const code: ColumnDef<RaidItem> = {
  id: 'code',
  header: 'ID',
  size: 60,
  cell: ({ row, table }) => (
    <button
      type="button"
      onClick={() => ctxOf(table).onEdit(row.original.id)}
      className="font-mono text-xs font-medium hover:underline"
      aria-label={`Edit ${row.original.code}`}
    >
      {row.original.code}
    </button>
  ),
};
const type: ColumnDef<RaidItem> = {
  id: 'type',
  header: 'Type',
  size: 84,
  cell: ({ row }) => row.original.type,
};
const description: ColumnDef<RaidItem> = {
  id: 'description',
  header: 'Description',
  size: 280,
  cell: ({ row }) => <span className="whitespace-pre-wrap">{row.original.description}</span>,
};
const severity: ColumnDef<RaidItem> = {
  id: 'severity',
  header: 'Severity',
  size: 80,
  cell: ({ row }) => {
    const s = severityOf(row.original);
    return s ? (
      <span className={`rounded px-2 py-0.5 text-xs font-medium ${SEVERITY_STYLE[s]}`}>{s}</span>
    ) : (
      dash
    );
  },
};
const probability: ColumnDef<RaidItem> = {
  id: 'probability',
  header: 'Prob.',
  size: 70,
  cell: ({ row }) => row.original.probability ?? dash,
};
const impact: ColumnDef<RaidItem> = {
  id: 'impact',
  header: 'Impact',
  size: 70,
  cell: ({ row }) => row.original.impact ?? dash,
};
const mitigation: ColumnDef<RaidItem> = {
  id: 'mitigation',
  header: 'Mitigation',
  size: 220,
  cell: ({ row }) => row.original.mitigation || dash,
};
const owner: ColumnDef<RaidItem> = {
  id: 'owner',
  header: 'Owner',
  size: 100,
  cell: ({ row, table }) =>
    row.original.ownerAlias ? ctxOf(table).nameOf(row.original.ownerAlias) : dash,
};
const due: ColumnDef<RaidItem> = {
  id: 'due',
  header: 'Due',
  size: 90,
  cell: ({ row }) => (row.original.due ? formatShortDate(row.original.due) : dash),
};
const status: ColumnDef<RaidItem> = {
  id: 'status',
  header: 'Status',
  size: 100,
  cell: ({ row }) => row.original.status,
};
const escalated: ColumnDef<RaidItem> = {
  id: 'escalated',
  header: 'Escalated',
  size: 80,
  cell: ({ row }) => (row.original.escalated ? 'Yes' : dash),
};
const related: ColumnDef<RaidItem> = {
  id: 'related',
  header: 'Related tasks',
  size: 110,
  cell: ({ row, table }) =>
    row.original.relatedTaskIds.length > 0 ? (
      <span className="text-xs">
        {row.original.relatedTaskIds.map((id) => ctxOf(table).taskCode(id)).join(', ')}
      </span>
    ) : (
      dash
    ),
};

/** Defined once at module level so the table doesn't remount its cells on every render. */
export const riskColumns = [
  code,
  type,
  description,
  severity,
  probability,
  impact,
  mitigation,
  owner,
  due,
  status,
  escalated,
  related,
];
export const plainColumns = [code, type, description, owner, due, status, related];
