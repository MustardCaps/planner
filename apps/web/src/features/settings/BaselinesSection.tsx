import { formatShortDate } from '@planner/scheduler';
import { useState } from 'react';
import { ConfirmButton } from '@/components/ConfirmButton';
import { usePeopleNames } from '@/features/workplan/usePeopleNames';
import type { PlanEditor } from '@/features/workplan/usePlanEditor';
import { SetBaselineDialog } from './SetBaselineDialog';
import { useBaselines } from './useBaselines';

/** Setting a baseline saves straight away, so it waits until pending edits are saved. */
export function BaselinesSection({ editor }: { editor: PlanEditor }) {
  const project = editor.project!;
  const { nameOf } = usePeopleNames();
  const baselines = useBaselines(project.id, editor.etag);
  const [setting, setSetting] = useState(false);
  const busy = editor.status !== 'saved';
  const failed = baselines.set.error ?? baselines.activate.error ?? baselines.remove.error;
  return (
    <section aria-label="Baselines" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Baselines</h2>
        {editor.canEdit && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setSetting(true)}
            className="rounded bg-accent px-3 py-1 text-sm text-white disabled:opacity-50"
          >
            Set baseline
          </button>
        )}
      </div>
      {busy && editor.canEdit && (
        <p className="text-sm text-slate-600">Waiting for your changes to save…</p>
      )}
      {failed && (
        <p role="alert" className="text-sm text-red-700">
          Couldn’t change the baseline. Reload the page and try again.
        </p>
      )}
      {project.baselines.length === 0 ? (
        <p className="text-sm text-slate-600">No baselines yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-slate-600">
            <tr>
              <th className="py-1">Label</th>
              <th>Set by</th>
              <th>Date</th>
              <th>Launch date</th>
              <th>Status</th>
              <th>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {project.baselines.map((b) => (
              <tr key={b.id} className="border-t border-slate-100">
                <td className="py-1">{b.label}</td>
                <td>{nameOf(b.setBy)}</td>
                <td>{b.setAt.slice(0, 10)}</td>
                <td>{b.launch ? formatShortDate(b.launch) : '—'}</td>
                <td>{b.active ? <strong>Active</strong> : ''}</td>
                <td className="space-x-3 text-right">
                  {editor.canEdit && !b.active && (
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Make ${b.label} active`}
                      onClick={() => baselines.activate.mutate(b.id)}
                      className="text-accent underline disabled:opacity-50"
                    >
                      Make active
                    </button>
                  )}
                  {editor.canEdit && (
                    <ConfirmButton
                      label="Delete"
                      title={`Delete the baseline “${b.label}”?`}
                      description="Variance is measured against the active baseline, so deleting it removes that comparison."
                      confirmLabel="Delete baseline"
                      disabled={busy}
                      onConfirm={() => baselines.remove.mutate(b.id)}
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <SetBaselineDialog
        open={setting}
        pending={baselines.set.isPending}
        onClose={() => setSetting(false)}
        onSet={(label) => baselines.set.mutate(label, { onSuccess: () => setSetting(false) })}
      />
    </section>
  );
}
