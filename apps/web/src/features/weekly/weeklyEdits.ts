import type { Project, StatusSections, WeeklyStatus } from '@planner/schema';

/** A new draft for a week (a Monday), unless that week already has an entry. */
export function addWeeklyStatus(
  project: Project,
  weekOf: string,
  sections: StatusSections,
): Project {
  if (project.weeklyStatus.some((w) => w.weekOf === weekOf)) return project;
  const entry: WeeklyStatus = { weekOf, draft: true, published: false, sections, snapshot: null };
  return { ...project, weeklyStatus: [...project.weeklyStatus, entry] };
}

/** Published weeks are frozen, so only a draft's text can change. */
export function updateWeeklySections(
  project: Project,
  weekOf: string,
  patch: Partial<StatusSections>,
): Project {
  return {
    ...project,
    weeklyStatus: project.weeklyStatus.map((w) =>
      w.weekOf === weekOf && !w.published ? { ...w, sections: { ...w.sections, ...patch } } : w,
    ),
  };
}

export const deleteWeeklyDraft = (project: Project, weekOf: string): Project => ({
  ...project,
  weeklyStatus: project.weeklyStatus.filter((w) => w.weekOf !== weekOf || w.published),
});
