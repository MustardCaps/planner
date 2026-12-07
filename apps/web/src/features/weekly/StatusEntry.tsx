import type { StatusFacts, WeeklyStatus } from '@planner/schema';
import { formatShortDate } from '@planner/scheduler';
import type { PlanEditor } from '@/features/workplan/usePlanEditor';
import { StatusActions } from './StatusActions';
import { StatusFactsView } from './StatusFactsView';
import { usePublishStatus } from './useWeeklyStatus';

const SECTIONS = [
  ['highlights', 'Highlights'],
  ['lowlights', 'Lowlights'],
  ['asks', 'Asks'],
] as const;

interface Props {
  editor: PlanEditor;
  entry: WeeklyStatus;
  /** Live for a draft; a published week shows its own frozen facts instead. */
  liveFacts: StatusFacts;
}

/** One week: its facts, the three text sections, and the actions. */
export function StatusEntry({ editor, entry, liveFacts }: Props) {
  const publish = usePublishStatus(editor.project!.id, editor.etag);
  const frozen = entry.published && entry.snapshot !== null;
  const facts = frozen ? entry.snapshot!.facts : liveFacts;
  const sections = frozen ? entry.snapshot!.sections : entry.sections;
  const editable = editor.canEdit && !entry.published;

  return (
    <article className="space-y-4 rounded border border-slate-200 bg-white p-4">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Week of {formatShortDate(entry.weekOf)}</h2>
        <span className="text-sm text-slate-600">
          {frozen
            ? `Published ${entry.snapshot!.publishedAt.slice(0, 10)} by ${entry.snapshot!.publishedBy}`
            : 'Draft: the numbers below are live until you publish'}
        </span>
      </header>
      <StatusFactsView facts={facts} />
      {SECTIONS.map(([key, label]) => (
        <label key={key} className="block text-sm">
          <span className="mb-1 block font-medium">{label}</span>
          <textarea
            value={sections[key]}
            readOnly={!editable}
            rows={4}
            onChange={(e) => editor.updateWeeklySections(entry.weekOf, { [key]: e.target.value })}
            className="input"
          />
        </label>
      ))}
      <StatusActions
        projectName={editor.project!.name}
        facts={facts}
        sections={sections}
        published={entry.published}
        canEdit={editor.canEdit}
        saved={editor.status === 'saved'}
        publishing={publish.isPending}
        onPublish={() => publish.mutate(entry.weekOf)}
        onDelete={() => editor.deleteWeeklyDraft(entry.weekOf)}
      />
      {publish.isError && (
        <p role="alert" className="text-sm text-red-700">
          Couldn’t publish. Reload the page and try again.
        </p>
      )}
    </article>
  );
}
