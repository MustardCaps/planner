import type { Person } from '@planner/schema';
import { Modal } from '@/components/Modal';
import { PersonForm } from './PersonForm';
import { useAddPerson, useUpdatePerson } from './usePeople';

interface Props {
  open: boolean;
  /** The person being edited, or null to add someone new. */
  editing: Person | null;
  isAdmin: boolean;
  onClose: () => void;
}

export function PersonDialog({ open, editing, isAdmin, onClose }: Props) {
  const add = useAddPerson();
  const update = useUpdatePerson();
  const mutation = editing ? update : add;
  const submit = (p: Person) =>
    editing
      ? update.mutate(
          { alias: editing.alias, name: p.name, ...(isAdmin ? { email: p.email } : {}) },
          { onSuccess: onClose },
        )
      : add.mutate(p, { onSuccess: onClose });
  return (
    <Modal
      title={editing ? `Edit ${editing.name}` : 'Add a person'}
      description={
        editing
          ? 'Change the name shown across the planner.'
          : 'Add someone to the team so they can be a project member and have time off.'
      }
      open={open}
      onOpenChange={(o) => !o && onClose()}
    >
      <PersonForm
        key={editing?.alias ?? 'new'}
        initial={editing ?? undefined}
        canEditEmail={isAdmin}
        pending={mutation.isPending}
        error={mutation.isError ? mutation.error.message : null}
        onSubmit={submit}
      />
    </Modal>
  );
}
