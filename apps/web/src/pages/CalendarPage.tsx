import { useState } from 'react';
import type { TimeOffView } from '@planner/schema';
import { BlockedWindowsPanel } from '@/features/calendar/BlockedWindowsPanel';
import { HolidaysPanel } from '@/features/calendar/HolidaysPanel';
import { TimeOffDialog } from '@/features/calendar/TimeOffDialog';
import { TimeOffTimeline } from '@/features/calendar/TimeOffTimeline';
import { useCalendar } from '@/features/calendar/useCalendar';
import { useMe, usePublicConfig } from '@/features/session/useSession';
import { usePeople } from '@/features/team/usePeople';

export function CalendarPage() {
  const { data: me } = useMe();
  const { data: config } = usePublicConfig();
  const { data: calendar, isError } = useCalendar();
  const { data: people } = usePeople();
  const [dialog, setDialog] = useState<{ entry: TimeOffView | null } | null>(null);

  if (isError) return <p role="alert">Could not load the calendar.</p>;
  if (!me || !config || !calendar || !people) return <p>Loading…</p>;
  const sorted = [...people].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <section>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Calendar</h1>
        <button
          type="button"
          onClick={() => setDialog({ entry: null })}
          className="rounded bg-accent px-4 py-2 text-white"
        >
          Add time off
        </button>
      </div>
      <TimeOffTimeline
        calendar={calendar}
        people={sorted}
        me={me}
        today={config.today}
        onEdit={(entry) => setDialog({ entry })}
      />
      <HolidaysPanel calendar={calendar} today={config.today} isAdmin={me.isAdmin} />
      <BlockedWindowsPanel calendar={calendar} isAdmin={me.isAdmin} />
      <TimeOffDialog
        open={dialog !== null}
        entry={dialog?.entry ?? null}
        people={sorted}
        me={me}
        today={config.today}
        onClose={() => setDialog(null)}
      />
    </section>
  );
}
