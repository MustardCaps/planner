import { useState } from 'react';
import { Modal } from '@/components/Modal';

interface Props {
  open: boolean;
  onClose: () => void;
  onAdd: (name: string) => void;
}

export function NewWorkstreamDialog({ open, onClose, onAdd }: Props) {
  const [name, setName] = useState('');
  const submit = () => {
    if (!name.trim()) return;
    onAdd(name.trim());
    setName('');
    onClose();
  };
  return (
    <Modal
      title="New workstream"
      description="A workstream groups related tasks and numbers their IDs."
      open={open}
      onOpenChange={(o) => !o && onClose()}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="space-y-3"
      >
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} className="input" />
        </label>
        <button type="submit" className="rounded bg-accent px-4 py-2 text-white">
          Add workstream
        </button>
      </form>
    </Modal>
  );
}
