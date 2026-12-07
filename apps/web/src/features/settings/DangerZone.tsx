import { useNavigate } from 'react-router-dom';
import { ConfirmButton } from '@/components/ConfirmButton';
import type { PlanEditor } from '@/features/workplan/usePlanEditor';
import { useDeleteProject } from './useBaselines';

/** Moves the project to the trash. Owner and admins only. */
export function DangerZone({ editor }: { editor: PlanEditor }) {
  const project = editor.project!;
  const navigate = useNavigate();
  const remove = useDeleteProject(project.id, editor.etag);
  return (
    <section aria-label="Danger zone" className="space-y-2 rounded border border-red-200 p-4">
      <h2 className="text-lg font-semibold text-red-900">Danger zone</h2>
      <p className="text-sm text-slate-700">
        Deleting moves the project to the trash. An admin can restore it.
      </p>
      <ConfirmButton
        label="Delete this project"
        title={`Delete ${project.name}?`}
        description="It disappears from everyone's project list."
        confirmLabel="Delete project"
        disabled={editor.status !== 'saved'}
        onConfirm={() => remove.mutate(undefined, { onSuccess: () => navigate('/projects') })}
      />
      {remove.isError && (
        <p role="alert" className="text-sm text-red-700">
          Couldn’t delete it. Reload the page and try again.
        </p>
      )}
    </section>
  );
}
