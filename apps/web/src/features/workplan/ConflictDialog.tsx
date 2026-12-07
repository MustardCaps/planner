import { Modal } from '@/components/Modal';

/** Someone else saved first. The only safe way forward is to load their version. */
export function ConflictDialog({ open, onReload }: { open: boolean; onReload: () => void }) {
  return (
    <Modal
      title="Someone else changed this plan"
      description="Your latest edits weren't saved because the plan changed since you opened it."
      open={open}
      onOpenChange={() => undefined}
    >
      <p className="mb-4 text-sm">
        Reload to see their changes. Your unsaved edits will be discarded.
      </p>
      <button type="button" onClick={onReload} className="rounded bg-accent px-4 py-2 text-white">
        Reload
      </button>
    </Modal>
  );
}
