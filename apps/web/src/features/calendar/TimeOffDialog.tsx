import type { Person, TimeOffView } from '@planner/schema';
import { Modal } from '@/components/Modal';
import { TimeOffForm, type TimeOffFormValues } from './TimeOffForm';
import { useAddTimeOff, useDeleteTimeOff, useUpdateTimeOff } from './useCalendar';

interface Props {
  open: boolean;
  /** The entry being edited, or null to add new time off. */
  entry: TimeOffView | null;
  people: Person[];
  me: { alias: string; isAdmin: boolean };
  today: string;
  onClose: () => void;
}

export function TimeOffDialog({ open, entry, people, me, today, onClose }: Props) {
  const add = useAddTimeOff();
  const update = useUpdateTimeOff();
  const remove = useDeleteTimeOff();
  const active = entry ? update : add;
  const submit = ({ alias, ...body }: TimeOffFormValues) =>
    entry
      ? update.mutate({ id: entry.id, body }, { onSuccess: onClose })
      : add.mutate({ ...body, alias }, { onSuccess: onClose });
  const failure = [active, remove].find((m) => m.isError)?.error;
  return (
    <Modal
      title={entry ? 'Edit time off' : 'Add time off'}
      description="Time off and on-call move project dates. Teammates see the dates and whether you are unavailable, not the type or note."
      open={open}
      onOpenChange={(o) => !o && onClose()}
    >
      <TimeOffForm
        key={entry?.id ?? 'new'}
        entry={entry}
        people={people}
        me={me}
        today={today}
        pending={active.isPending || remove.isPending}
        error={failure ? failure.message : null}
        onSubmit={submit}
        onDelete={entry ? () => remove.mutate(entry.id, { onSuccess: onClose }) : null}
      />
    </Modal>
  );
}
