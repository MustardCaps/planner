import { useState } from 'react';
import { Modal } from '@/components/Modal';

interface Props {
  open: boolean;
  pending: boolean;
  onClose: () => void;
  onSet: (label: string) => void;
}

export function SetBaselineDialog({ open, pending, onClose, onSet }: Props) {
  const [label, setLabel] = useState('');
  return (
    <Modal
      title="Set baseline"
      description="Records today's forecast dates so later changes can be compared with them."
      open={open}
      onOpenChange={(o) => !o && onClose()}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!label.trim()) return;
          onSet(label.trim());
          setLabel('');
        }}
        className="space-y-3"
      >
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Label</span>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Plan approved"
            className="input"
          />
        </label>
        <button
          type="submit"
          disabled={pending || !label.trim()}
          className="rounded bg-accent px-4 py-2 text-white disabled:opacity-50"
        >
          Set baseline
        </button>
      </form>
    </Modal>
  );
}
