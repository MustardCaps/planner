import { Modal } from '@/components/Modal';
import { SharingForm } from './SharingForm';
import { useProjectForSharing } from './useSharing';

/** Owner and admins only. The card only offers the Sharing action to them. */
export function SharingDialog({
  projectId,
  onClose,
}: {
  projectId: string | null;
  onClose: () => void;
}) {
  const { data, isLoading, refetch } = useProjectForSharing(projectId);
  return (
    <Modal
      title="Sharing"
      description="Choose who can see and who can edit this project."
      open={projectId !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      {isLoading && <p>Loading…</p>}
      {data && (
        <SharingForm
          key={data.etag}
          project={data.project}
          etag={data.etag}
          onDone={onClose}
          onReload={() => void refetch()}
        />
      )}
    </Modal>
  );
}
