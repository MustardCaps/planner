import { useQueryClient } from '@tanstack/react-query';
import { Navigate, useParams } from 'react-router-dom';
import { ApiError } from '@/api/client';
import { keys } from '@/api/keys';
import { ProjectTabContent } from '@/features/projects/ProjectTabContent';
import { ProjectTabs, TABS } from '@/features/projects/ProjectTabs';
import { ConflictDialog } from '@/features/workplan/ConflictDialog';
import { SaveStatus } from '@/features/workplan/SaveStatus';
import { usePlanDraft } from '@/features/workplan/usePlanDraft';
import { usePlanEditor } from '@/features/workplan/usePlanEditor';

export function ProjectPage() {
  const { id = '', '*': tab = '' } = useParams();
  // One editor for the whole page, so edits made on any tab are saved even after you switch tabs.
  const editor = usePlanEditor(id);
  const queryClient = useQueryClient();
  const { project, query } = editor;

  if (query.isLoading) return <p>Loading…</p>;
  if (query.error instanceof ApiError && query.error.status === 404) {
    return (
      <div>
        <h1 className="text-xl font-semibold">Project not found</h1>
        <p className="mt-1 text-slate-600">It may not exist, or you may not have access to it.</p>
      </div>
    );
  }
  if (!project) return <p role="alert">Could not load this project.</p>;
  if (!TABS.some(([slug]) => slug === tab))
    return <Navigate to={`/projects/${id}/work-plan`} replace />;

  const reload = () => {
    usePlanDraft.getState().discard();
    void queryClient.invalidateQueries({ queryKey: keys.project(id) });
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            {project.name}
            {project.isPrivate && (
              <span role="img" aria-label="Private project">
                🔒
              </span>
            )}
          </h1>
          <p className="mt-1 text-slate-600">{project.description || 'No description yet.'}</p>
        </div>
        {editor.canEdit && <SaveStatus status={editor.status} onSave={editor.saveNow} />}
      </header>
      <ProjectTabs projectId={id} />
      <ProjectTabContent slug={tab} editor={editor} />
      <ConflictDialog open={editor.status === 'conflict'} onReload={reload} />
    </div>
  );
}
