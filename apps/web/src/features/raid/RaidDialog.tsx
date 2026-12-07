import { ConfirmButton } from '@/components/ConfirmButton';
import { Modal } from '@/components/Modal';
import type { Task } from '@/features/workplan/planEdits';
import { CATEGORIES, type RaidCategory, type RaidItem } from './raidEdits';
import { RaidForm } from './RaidForm';

interface Props {
  category: RaidCategory;
  /** The item being edited, or null while adding a new one. */
  item: RaidItem | null;
  open: boolean;
  people: { alias: string; name: string }[];
  tasks: readonly Task[];
  onSave: (patch: Partial<RaidItem>) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export function RaidDialog({
  category,
  item,
  open,
  people,
  tasks,
  onSave,
  onDelete,
  onClose,
}: Props) {
  return (
    <Modal
      title={
        item ? `${item.code} ${item.type}` : `New ${CATEGORIES[category].label.toLowerCase()} item`
      }
      description="Severity is worked out from impact and probability."
      open={open}
      onOpenChange={(o) => !o && onClose()}
    >
      <RaidForm
        key={item?.id ?? 'new'}
        category={category}
        item={item}
        people={people}
        tasks={tasks}
        onSubmit={(patch) => {
          onSave(patch);
          onClose();
        }}
      >
        {item && (
          <ConfirmButton
            label="Delete item"
            title={`Delete ${item.code}?`}
            description="This removes it from the log."
            confirmLabel="Delete"
            onConfirm={() => {
              onDelete(item.id);
              onClose();
            }}
          />
        )}
      </RaidForm>
    </Modal>
  );
}
