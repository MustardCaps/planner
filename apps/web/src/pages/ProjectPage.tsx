import { Navigate, NavLink, useParams } from 'react-router-dom';
import { ApiError } from '@/api/client';
import { ProjectTabPlaceholder } from '@/features/projects/ProjectTabPlaceholder';
import { useProjectForSharing } from '@/features/sharing/useSharing';
import { WorkPlan } from '@/features/workplan/WorkPlan';

/** The tabs in the order the spec lists them. Only Work Plan exists so far; the rest show a note. */
const TABS = [
  ['summary', 'Summary', 5],
  ['work-plan', 'Work Plan', 4],
  ['milestones', 'Milestones', 5],
  ['resources', 'Resources', 6],
  ['raid', 'RAID', 6],
  ['weekly-status', 'Weekly Status', 7],
  ['history', 'History', 7],
  ['settings', 'Settings', 5],
] as const;

export function ProjectPage() {
  const { id = '', '*': tab = '' } = useParams();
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
  const current = TABS.find(([slug]) => slug === tab);
  if (!current) return <Navigate to={`/projects/${id}/work-plan`} replace />;

  return (
    <div className="space-y-4">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          {data.project.name}
          {data.project.isPrivate && (
            <span role="img" aria-label="Private project">
              🔒
            </span>
          )}
        </h1>
        <p className="mt-1 text-slate-600">{data.project.description || 'No description yet.'}</p>
      </header>
      <nav aria-label="Project sections" className="flex flex-wrap gap-1 border-b border-slate-200">
        {TABS.map(([slug, label]) => (
          <NavLink
            key={slug}
            to={`/projects/${id}/${slug}`}
            className={({ isActive }) =>
              `-mb-px border-b-2 px-3 py-2 text-sm ${isActive ? 'border-accent font-semibold text-accent' : 'border-transparent text-slate-700 hover:text-slate-900'}`
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>
      {current[0] === 'work-plan' ? (
        <WorkPlan projectId={id} />
      ) : (
        <ProjectTabPlaceholder label={current[1]} phase={current[2]} />
      )}
    </div>
  );
}
