import { NavLink } from 'react-router-dom';

/** The tabs in the order the spec lists them: slug, label, and the phase that builds it. */
export const TABS = [
  ['summary', 'Summary', 5],
  ['work-plan', 'Work Plan', 4],
  ['milestones', 'Milestones', 5],
  ['resources', 'Resources', 6],
  ['raid', 'RAID', 6],
  ['weekly-status', 'Weekly Status', 7],
  ['history', 'History', 7],
  ['settings', 'Settings', 5],
] as const;

export function ProjectTabs({ projectId }: { projectId: string }) {
  return (
    <nav aria-label="Project sections" className="flex flex-wrap gap-1 border-b border-slate-200">
      {TABS.map(([slug, label]) => (
        <NavLink
          key={slug}
          to={`/projects/${projectId}/${slug}`}
          className={({ isActive }) =>
            `-mb-px border-b-2 px-3 py-2 text-sm ${isActive ? 'border-accent font-semibold text-accent' : 'border-transparent text-slate-700 hover:text-slate-900'}`
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
