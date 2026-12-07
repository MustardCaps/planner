import { canEditTimeOff } from '@planner/permissions';
import type { CalendarView, Person, TimeOffView } from '@planner/schema';
import { TimeOffBar } from './TimeOffBar';
import { TimelineRow } from './TimelineRow';
import { barFor, DAYS, WEEKS, weekLabel } from './timelineLayout';
import { useTimelineWindow } from './useTimelineWindow';

interface Props {
  calendar: CalendarView;
  people: Person[];
  me: { alias: string; isAdmin: boolean };
  today: string;
  onEdit: (entry: TimeOffView) => void;
}

/** Everyone's time off and on-call across six weeks, one bar per entry, with holidays and freezes on top. */
export function TimeOffTimeline({ calendar, people, me, today, onEdit }: Props) {
  const { start, earlier, later, reset } = useTimelineWindow(today);
  const weeks = Array.from({ length: WEEKS }, (_, i) => weekLabel(start, i));
  const shared = [
    ...calendar.holidays
      .filter((h) => !h.removed)
      .map((h) => ({
        key: `h-${h.date}`,
        name: h.name,
        from: h.date,
        to: h.date,
        tone: 'bg-slate-300',
      })),
    ...calendar.blockedWindows.map((w) => ({
      key: `w-${w.id}`,
      name: `Blocked: ${w.name}`,
      from: w.from,
      to: w.to,
      tone: 'bg-red-200',
    })),
  ];
  return (
    <div>
      <div className="mb-2 flex items-center gap-2 text-sm">
        <button type="button" onClick={earlier} className="rounded border px-2 py-1">
          Earlier
        </button>
        <button type="button" onClick={reset} className="rounded border px-2 py-1">
          Today
        </button>
        <button type="button" onClick={later} className="rounded border px-2 py-1">
          Later
        </button>
      </div>
      <div className="flex border-b border-slate-300 text-xs text-slate-600">
        <div className="w-40 shrink-0" />
        <div className="grid flex-1" style={{ gridTemplateColumns: `repeat(${WEEKS}, 1fr)` }}>
          {weeks.map((w) => (
            <span key={w} className="border-l border-slate-200 pl-1">
              {w}
            </span>
          ))}
        </div>
      </div>
      <TimelineRow label="Holidays and blocked windows">
        {shared.map((s) => {
          const g = barFor(s, start, DAYS);
          return g ? (
            <li
              key={s.key}
              title={s.name}
              className={`absolute top-1 h-7 overflow-hidden rounded px-1 text-xs leading-7 ${s.tone}`}
              style={{ left: `${g.left}%`, width: `${g.width}%` }}
            >
              <span className="sr-only">{s.name}</span>
            </li>
          ) : null;
        })}
      </TimelineRow>
      {people.map((p) => (
        <TimelineRow key={p.alias} label={p.name}>
          {calendar.timeOff
            .filter((t) => t.alias === p.alias)
            .map((t) => {
              const g = barFor(t, start, DAYS);
              return g ? (
                <TimeOffBar
                  key={t.id}
                  entry={t}
                  geometry={g}
                  onEdit={canEditTimeOff(me, t.alias) ? () => onEdit(t) : null}
                />
              ) : null;
            })}
        </TimelineRow>
      ))}
    </div>
  );
}
