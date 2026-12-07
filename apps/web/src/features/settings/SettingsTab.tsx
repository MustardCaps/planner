import { canChangeSharing } from '@planner/permissions';
import { useState } from 'react';
import { useMe } from '@/features/session/useSession';
import { SharingDialog } from '@/features/sharing/SharingDialog';
import type { PlanEditor } from '@/features/workplan/usePlanEditor';
import { BaselinesSection } from './BaselinesSection';
import { DangerZone } from './DangerZone';
import { DetailsForm } from './DetailsForm';
import { MembersSection } from './MembersSection';

/** Project details, members, sharing, baselines and the danger zone. Viewers see them read-only. */
export function SettingsTab({ editor }: { editor: PlanEditor }) {
  const me = useMe().data;
  const [sharing, setSharing] = useState(false);
  const { project } = editor;
  if (!project) return null;
  const canShare = !!me && canChangeSharing(me, project);
  return (
    <div className="max-w-3xl space-y-8">
      {!editor.canEdit && (
        <p className="text-sm text-slate-600">You can view these settings but not change them.</p>
      )}
      <section aria-label="Details" className="space-y-3">
        <h2 className="text-lg font-semibold">Details</h2>
        <fieldset disabled={!editor.canEdit}>
          <DetailsForm
            details={project}
            milestones={project.milestones}
            onChange={editor.updateDetails}
          />
        </fieldset>
      </section>
      <MembersSection editor={editor} />
      {canShare && (
        <section aria-label="Sharing" className="space-y-2">
          <h2 className="text-lg font-semibold">Sharing</h2>
          <p className="text-sm text-slate-700">
            {project.isPrivate
              ? 'Private: only people you invite can see it.'
              : 'Visible to everyone.'}
          </p>
          <button
            type="button"
            disabled={editor.status !== 'saved'}
            onClick={() => setSharing(true)}
            className="text-accent underline disabled:opacity-50"
          >
            Change sharing
          </button>
          <SharingDialog
            projectId={sharing ? project.id : null}
            onClose={() => setSharing(false)}
          />
        </section>
      )}
      <BaselinesSection editor={editor} />
      {canShare && <DangerZone editor={editor} />}
    </div>
  );
}
