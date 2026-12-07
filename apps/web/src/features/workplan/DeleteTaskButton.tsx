import { useState } from 'react';
import { Modal } from '@/components/Modal';

interface Props {
  code: string;
  onDelete: () => void;
}

export function DeleteTaskButton({ code, onDelete }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-sm text-red-700 underline"
      >
        Delete task
      </button>
      <Modal
        title={`Delete ${code}?`}
        description="Tasks that wait on it will no longer depend on it."
        open={open}
        onOpenChange={setOpen}
      >
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setOpen(false)} className="rounded border px-3 py-2">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
            className="rounded bg-red-700 px-3 py-2 text-white"
          >
            Delete
          </button>
        </div>
      </Modal>
    </>
  );
}
