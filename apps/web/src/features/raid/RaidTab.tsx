import { useState } from 'react';
import { usePeopleNames } from '@/features/workplan/usePeopleNames';
import type { PlanEditor } from '@/features/workplan/usePlanEditor';
import { CATEGORIES, CATEGORY_ORDER, type RaidCategory } from './raidEdits';
import { RaidDialog } from './RaidDialog';
import { RaidTable } from './RaidTable';
import { visibleRaid } from './raidView';

/** The RAID tab: one sub-tab per category, filters, the table, and the add/edit dialog. */
export function RaidTab({ editor }: { editor: PlanEditor }) {
  const { people, nameOf } = usePeopleNames();
  const [category, setCategory] = useState<RaidCategory>('risk-issue');
  const [type, setType] = useState('');
  const [showClosed, setShowClosed] = useState(false);
  // "new" while adding; otherwise the id being edited.
  const [open, setOpen] = useState<string | 'new' | null>(null);
  const { project } = editor;
  if (!project) return null;

  const items = visibleRaid(project.raid, category, { type, showClosed });
  const editing = project.raid.find((r) => r.id === open) ?? null;
  const taskCode = (id: string) => project.tasks.find((t) => t.id === id)?.code ?? id;
  const meta = CATEGORIES[category];

  return (
    <div className="space-y-3">
      <div
        role="tablist"
        aria-label="RAID sections"
        className="flex gap-1 border-b border-slate-200"
      >
        {CATEGORY_ORDER.map((c) => (
          <button
            key={c}
            role="tab"
            type="button"
            aria-selected={c === category}
            onClick={() => {
              setCategory(c);
              setType('');
            }}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${c === category ? 'border-accent font-semibold text-accent' : 'border-transparent text-slate-700'}`}
          >
            {CATEGORIES[c].label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {meta.types.length > 1 && (
          <label className="flex items-center gap-2">
            Type
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="rounded border border-slate-300 bg-white px-2 py-1"
            >
              <option value="">All</option>
              {meta.types.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        )}
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={showClosed}
            onChange={(e) => setShowClosed(e.target.checked)}
          />
          Show closed
        </label>
        {editor.canEdit && (
          <button
            type="button"
            onClick={() => setOpen('new')}
            className="ml-auto rounded bg-accent px-3 py-1 text-white"
          >
            + Item
          </button>
        )}
      </div>
      {items.length === 0 ? (
        <p className="rounded border border-dashed border-slate-300 p-6 text-slate-600">
          Nothing to show here{showClosed ? '' : ' (closed items are hidden)'}.
        </p>
      ) : (
        <RaidTable
          category={category}
          items={items}
          label={meta.label}
          context={{ nameOf, taskCode, onEdit: setOpen }}
        />
      )}
      {editor.canEdit && (
        <RaidDialog
          category={category}
          item={editing}
          open={open === 'new' || editing !== null}
          people={people}
          tasks={project.tasks}
          onSave={(patch) =>
            editing ? editor.updateRaid(editing.id, patch) : editor.addRaid(category, patch)
          }
          onDelete={editor.deleteRaid}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
