import { useState } from 'react';
import { Modal } from '@/components/Modal';

interface Props {
  /** The text on the button that opens the question, e.g. "Delete task". */
  label: string;
  title: string;
  description: string;
  confirmLabel: string;
  disabled?: boolean;
  onConfirm: () => void;
}

/** A link-style button that asks "are you sure?" in a dialog before doing something destructive. */
export function ConfirmButton({
  label,
  title,
  description,
  confirmLabel,
  disabled,
  onConfirm,
}: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="text-sm text-red-700 underline disabled:opacity-50"
      >
        {label}
      </button>
      <Modal title={title} description={description} open={open} onOpenChange={setOpen}>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setOpen(false)} className="rounded border px-3 py-2">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onConfirm();
            }}
            className="rounded bg-red-700 px-3 py-2 text-white"
          >
            {confirmLabel}
          </button>
        </div>
      </Modal>
    </>
  );
}
