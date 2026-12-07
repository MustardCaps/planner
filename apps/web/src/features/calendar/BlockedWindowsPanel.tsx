import { useState } from 'react';
import type { CalendarView } from '@planner/schema';
import { formatShortDate } from '@planner/scheduler';
import { useSetBlockedWindows } from './useCalendar';

interface Props {
  calendar: CalendarView;
  isAdmin: boolean;
}

/** Blocked windows (a code freeze, say) never move dates; they are shaded and warn on a milestone. */
export function BlockedWindowsPanel({ calendar, isAdmin }: Props) {
  const save = useSetBlockedWindows();
  const [form, setForm] = useState({ name: '', from: '', to: '', note: '' });
  const windows = calendar.blockedWindows;
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm({ ...form, [k]: e.target.value });
  return (
    <section aria-labelledby="blocked-heading" className="mt-8">
      <h2 id="blocked-heading" className="mb-2 text-lg font-semibold">
        Blocked windows
      </h2>
      {windows.length === 0 && <p className="text-sm text-slate-600">None.</p>}
      <ul className="space-y-1 text-sm">
        {windows.map((w) => (
          <li key={w.id} className="flex items-center gap-3">
            <span>
              {w.name}: {formatShortDate(w.from)} to {formatShortDate(w.to)}
              {w.note && ` (${w.note})`}
            </span>
            {isAdmin && (
              <button
                type="button"
                className="text-red-700 underline"
                onClick={() => save.mutate(windows.filter((x) => x.id !== w.id))}
              >
                Delete <span className="sr-only">{w.name}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
      {isAdmin && (
        <form
          className="mt-3 flex flex-wrap items-end gap-2 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(
              [...windows, { id: crypto.randomUUID(), ...form, name: form.name.trim() }],
              {
                onSuccess: () => setForm({ name: '', from: '', to: '', note: '' }),
              },
            );
          }}
        >
          <label>
            <span className="block font-medium">Window name</span>
            <input required value={form.name} onChange={set('name')} className="input" />
          </label>
          <label>
            <span className="block font-medium">Window from</span>
            <input
              type="date"
              required
              value={form.from}
              onChange={set('from')}
              className="input"
            />
          </label>
          <label>
            <span className="block font-medium">Window to</span>
            <input type="date" required value={form.to} onChange={set('to')} className="input" />
          </label>
          <label>
            <span className="block font-medium">Window note</span>
            <input value={form.note} onChange={set('note')} className="input" />
          </label>
          <button type="submit" className="rounded bg-accent px-3 py-2 text-white">
            Add window
          </button>
        </form>
      )}
      {save.isError && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {save.error.message}
        </p>
      )}
    </section>
  );
}
