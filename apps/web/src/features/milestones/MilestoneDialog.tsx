import { ConfirmButton } from '@/components/ConfirmButton';
import { Modal } from '@/components/Modal';
import type { Milestone } from '@/features/workplan/planEdits';
import { MilestoneForm } from './MilestoneForm';

interface Props {
  /** Open when editing a milestone, or when `creating`. */
  milestone: Milestone | null;
  creating: boolean;
  people: { alias: string; name: string }[];
  onSave: (patch: Partial<Milestone>) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export function MilestoneDialog({ milestone, creating, people, onSave, onDelete, onClose }: Props) {
  return (
    <Modal
      title={milestone ? `${milestone.code} ${milestone.name}` : 'New milestone'}
      description="A milestone is a date that matters. Its forecast is the latest finish of the tasks linked to it."
      open={creating || milestone !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <MilestoneForm
        key={milestone?.id ?? 'new'}
        milestone={milestone}
        people={people}
        onSubmit={(patch) => {
          onSave(patch);
          onClose();
        }}
      >
        {milestone && (
          <ConfirmButton
            label="Delete milestone"
            title={`Delete ${milestone.code}?`}
            description="Tasks linked to it are unlinked, and it stops being the launch milestone if it was."
            confirmLabel="Delete"
            onConfirm={() => {
              onDelete(milestone.id);
              onClose();
            }}
          />
        )}
      </MilestoneForm>
    </Modal>
  );
}
