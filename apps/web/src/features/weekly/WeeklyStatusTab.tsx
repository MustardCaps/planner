import { draftSections, mondayOf, statusFacts, WorkCalendar } from '@planner/scheduler';
import { toPlainDate } from '@planner/schema';
import { useState } from 'react';
import { useHistory } from '@/features/history/useHistory';
import { usePublicConfig } from '@/features/session/useSession';
import type { PlanEditor } from '@/features/workplan/usePlanEditor';
import { calendarConfigOf } from '@/features/workplan/useSchedule';
import { formatShortDate } from '@planner/scheduler';
import { StatusEntry } from './StatusEntry';

/** Weekly Status: one entry per week. A draft pre-fills from the plan; Publish freezes it. */
export function WeeklyStatusTab({ editor }: { editor: PlanEditor }) {
  const workWeek = usePublicConfig().data?.workWeek;
  const { project, plan, calendar, today } = editor;
  const history = useHistory(project?.id ?? '', !!project);
  const [picked, setPicked] = useState<string | null>(null);
  if (editor.failed || history.isError) return <p role="alert">Could not load this plan.</p>;
  if (!project || !plan || !calendar || !workWeek || !today || !history.data)
    return <p>Loading…</p>;

  const cal = new WorkCalendar(calendarConfigOf(calendar, workWeek));
  const factsFor = (weekOf: string) => statusFacts(project, plan, cal, weekOf, history.data);
  const thisWeek = mondayOf(today);
  const lastWeek = toPlainDate(thisWeek).subtract({ days: 7 }).toString();
  const weeks = [...project.weeklyStatus].sort((a, b) => b.weekOf.localeCompare(a.weekOf));
  const entry = weeks.find((w) => w.weekOf === picked) ?? weeks[0] ?? null;

  const draft = (weekOf: string) => {
    editor.addWeeklyStatus(weekOf, draftSections(factsFor(weekOf)));
    setPicked(weekOf);
  };
  const button = 'rounded border border-slate-300 bg-white px-3 py-1 text-sm disabled:opacity-50';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {editor.canEdit && (
          <>
            <button
              type="button"
              className={button}
              onClick={() => draft(thisWeek)}
              disabled={weeks.some((w) => w.weekOf === thisWeek)}
            >
              Draft this week
            </button>
            <button
              type="button"
              className={button}
              onClick={() => draft(lastWeek)}
              disabled={weeks.some((w) => w.weekOf === lastWeek)}
            >
              Draft last week
            </button>
          </>
        )}
        {weeks.length > 0 && (
          <label className="ml-auto flex items-center gap-2 text-sm">
            Week
            <select
              value={entry?.weekOf ?? ''}
              onChange={(e) => setPicked(e.target.value)}
              className="rounded border border-slate-300 bg-white px-2 py-1"
            >
              {weeks.map((w) => (
                <option key={w.weekOf} value={w.weekOf}>
                  {formatShortDate(w.weekOf)}
                  {w.published ? ' (published)' : ' (draft)'}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {entry ? (
        <StatusEntry
          key={entry.weekOf}
          editor={editor}
          entry={entry}
          liveFacts={factsFor(entry.weekOf)}
        />
      ) : (
        <p className="rounded border border-dashed border-slate-300 p-6 text-slate-600">
          No weekly status yet.{editor.canEdit ? ' Start one with “Draft this week”.' : ''}
        </p>
      )}
    </div>
  );
}
