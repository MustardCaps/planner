import { useState } from 'react';
import { usePeopleNames } from '@/features/workplan/usePeopleNames';
import type { PlanEditor } from '@/features/workplan/usePlanEditor';
import { MilestoneDialog } from './MilestoneDialog';
import { MilestonesTable } from './MilestonesTable';

/** One row per milestone: target, baseline, forecast and variance. Editors add and change them. */
export function MilestonesTab({ editor }: { editor: PlanEditor }) {
  const { people, nameOf } = usePeopleNames();
  // "new" while adding; otherwise the id being edited.
  const [open, setOpen] = useState<string | 'new' | null>(null);
  const { project, plan } = editor;
  if (!project) return null;
  const active = project.baselines.find((b) => b.active);
  const baseline = Object.fromEntries(
    project.milestones.map((m) => [m.id, active?.items[m.id]?.finish]),
  );
  const editing = project.milestones.find((m) => m.id === open) ?? null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600">
          {active ? `Compared with the baseline “${active.label}”.` : 'No baseline set yet.'}
        </p>
        {editor.canEdit && (
          <button
            type="button"
            onClick={() => setOpen('new')}
            className="rounded bg-accent px-3 py-1 text-sm text-white"
          >
            + Milestone
          </button>
        )}
      </div>
      {project.milestones.length === 0 ? (
        <p className="rounded border border-dashed border-slate-300 p-6 text-slate-600">
          No milestones yet.
        </p>
      ) : (
        <MilestonesTable
          milestones={project.milestones}
          context={{
            forecasts: plan?.milestones ?? {},
            baseline,
            nameOf,
            onEdit: setOpen,
          }}
        />
      )}
      {(open === 'new' || editing) && editor.canEdit && (
        <MilestoneDialog
          milestone={editing}
          creating={open === 'new'}
          people={people}
          onSave={(patch) => {
            if (open === 'new') {
              const id = editor.addMilestone();
              if (id) editor.updateMilestone(id, patch);
            } else if (editing) editor.updateMilestone(editing.id, patch);
          }}
          onDelete={editor.deleteMilestone}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
