import type { HistoryFilters } from './historyView';

interface Props {
  filters: HistoryFilters;
  onChange: (patch: Partial<HistoryFilters>) => void;
  authors: { alias: string; name: string }[];
  areas: string[];
}

const VIA = ['ui', 'mcp', 'chatbot', 'import'];
const select = 'rounded border border-slate-300 bg-white px-2 py-1';

export function HistoryFilterBar({ filters, onChange, authors, areas }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <label className="flex items-center gap-2">
        Who
        <select
          value={filters.by}
          onChange={(e) => onChange({ by: e.target.value })}
          className={select}
        >
          <option value="">Anyone</option>
          {authors.map((a) => (
            <option key={a.alias} value={a.alias}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2">
        How
        <select
          value={filters.via}
          onChange={(e) => onChange({ via: e.target.value })}
          className={select}
        >
          <option value="">Any</option>
          {VIA.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2">
        What
        <select
          value={filters.area}
          onChange={(e) => onChange({ area: e.target.value })}
          className={select}
        >
          <option value="">Anything</option>
          {areas.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2">
        Search
        <input
          value={filters.text}
          onChange={(e) => onChange({ text: e.target.value })}
          className={`${select} w-48`}
          placeholder="Text in a change"
        />
      </label>
    </div>
  );
}
