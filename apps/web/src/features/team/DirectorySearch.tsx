import { useState } from 'react';
import type { Person } from '@planner/schema';
import { useAddPerson, useDirectorySearch } from './usePeople';

/** Finds people in the company directory and adds them with one click. Only shown when one is configured. */
export function DirectorySearch({ existing }: { existing: Person[] }) {
  const [query, setQuery] = useState('');
  const { data: results = [] } = useDirectorySearch(query);
  const add = useAddPerson();
  const onTeam = new Set(existing.map((p) => p.alias));
  return (
    <section aria-label="Directory search" className="mb-6">
      <label className="block text-sm font-medium">
        Search the company directory
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="input mt-1 max-w-sm"
          placeholder="Name or alias"
        />
      </label>
      <ul className="mt-2 space-y-1 text-sm">
        {results.map((p) => (
          <li key={p.alias} className="flex items-center gap-3">
            <span>
              {p.name} ({p.alias})
            </span>
            {onTeam.has(p.alias) ? (
              <span className="text-slate-500">On the team</span>
            ) : (
              <button type="button" className="text-accent underline" onClick={() => add.mutate(p)}>
                Add <span className="sr-only">{p.name}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
