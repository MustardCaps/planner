import { useState } from 'react';
import { Modal } from '@/components/Modal';
import { usePublicConfig } from '@/features/session/useSession';
import { NewProjectForm } from './NewProjectForm';

export function NewProjectDialog() {
  const [open, setOpen] = useState(false);
  const { data } = usePublicConfig();
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded bg-accent px-4 py-2 text-white"
      >
        New project
      </button>
      <Modal
        title="New project"
        description="Name it and choose who can see it. Private projects are visible only to people you invite."
        open={open}
        onOpenChange={setOpen}
      >
        <NewProjectForm today={data?.today ?? ''} onDone={() => setOpen(false)} />
      </Modal>
    </>
  );
}
