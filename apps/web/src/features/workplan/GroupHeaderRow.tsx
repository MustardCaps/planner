import { GROUP_HEIGHT } from './layout';
import type { GroupRow } from './rows';

interface Props {
  row: GroupRow;
  columns: number;
  open: boolean;
  onToggle: (key: string) => void;
}

export function GroupHeaderRow({ row, columns, open, onToggle }: Props) {
  return (
    <tr style={{ height: GROUP_HEIGHT }} className="bg-slate-200">
      <td colSpan={columns} className="px-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => onToggle(row.key)}
          className="flex w-full items-center gap-2 text-left text-sm font-semibold"
        >
          <span aria-hidden="true">{open ? '▾' : '▸'}</span>
          <span>{row.label}</span>
          <span className="font-normal text-slate-600">{row.summary}</span>
        </button>
      </td>
    </tr>
  );
}
