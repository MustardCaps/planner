import { useState } from 'react';
import type { CalendarView } from '@planner/schema';
import { formatShortDate } from '@planner/scheduler';
import { extrasOf, withAdded, withoutExtra, withRemoved } from './holidayEdits';
import { useSetHolidays } from './useCalendar';

interface Props {
  calendar: CalendarView;
  today: string;
  isAdmin: boolean;
}

/** Upcoming holidays for everyone; admins can mark one as a working day or add their own. */
export function HolidaysPanel({ calendar, today, isAdmin }: Props) {
  const save = useSetHolidays();
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const upcoming = calendar.holidays.filter((h) => h.date >= today).slice(0, 14);
  const extras = extrasOf(calendar.holidays);
  return (
    <section aria-labelledby="holidays-heading" className="mt-8">
      <h2 id="holidays-heading" className="mb-2 text-lg font-semibold">
        Holidays
      </h2>
      <ul className="space-y-1 text-sm">
        {upcoming.map((h) => (
          <li key={h.date} className="flex items-center gap-3">
            <span className={h.removed ? 'text-slate-400 line-through' : ''}>
              {formatShortDate(h.date)}: {h.name}
              {h.added && ' (added)'}
              {h.removed && ' (working day)'}
            </span>
            {isAdmin && (
              <button
                type="button"
                className="text-accent underline"
                onClick={() =>
                  save.mutate(
                    h.removed || h.added ? withoutExtra(extras, h.date) : withRemoved(extras, h),
                  )
                }
              >
                {h.removed ? 'Restore' : h.added ? 'Delete' : 'Make a working day'}{' '}
                <span className="sr-only">{h.name}</span>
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
            save.mutate(withAdded(extras, date, name.trim()), {
              onSuccess: () => {
                setDate('');
                setName('');
              },
            });
          }}
        >
          <label>
            <span className="block font-medium">Holiday date</span>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="input"
            />
          </label>
          <label>
            <span className="block font-medium">Holiday name</span>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input"
            />
          </label>
          <button type="submit" className="rounded bg-accent px-3 py-2 text-white">
            Add holiday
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
