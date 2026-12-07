import { useParams } from 'react-router-dom';
import { ApiError } from '@/api/client';
import { useProjectForSharing } from '@/features/sharing/useSharing';

/** Phase 1 placeholder: the real tabs (Summary, Work Plan, …) arrive in later phases. */
export function ProjectPage() {
  const { id = '' } = useParams();
  const { data, error, isLoading } = useProjectForSharing(id);

  if (isLoading) return <p>Loading…</p>;
  if (error instanceof ApiError && error.status === 404) {
    return (
      <div>
        <h1 className="text-xl font-semibold">Project not found</h1>
        <p className="mt-1 text-slate-600">It may not exist, or you may not have access to it.</p>
      </div>
    );
  }
  if (!data) return <p role="alert">Could not load this project.</p>;
  return (
    <div>
      <h1 className="flex items-center gap-2 text-2xl font-semibold">
        {data.project.name}
        {data.project.isPrivate && (
          <span role="img" aria-label="Private project">
            🔒
          </span>
        )}
      </h1>
      <p className="mt-1 text-slate-600">{data.project.description || 'No description yet.'}</p>
    </div>
  );
}
