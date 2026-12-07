import { canEditPlan } from '@planner/permissions';
import type { Project, StatusSections } from '@planner/schema';
import { useCalendar } from '@/features/calendar/useCalendar';
import { useMe, usePublicConfig } from '@/features/session/useSession';
import { useProjectForSharing } from '@/features/sharing/useSharing';
import {
  addRaid,
  deleteRaid,
  updateRaid,
  type RaidCategory,
  type RaidItem,
} from '@/features/raid/raidEdits';
import {
  addWeeklyStatus,
  deleteWeeklyDraft,
  updateWeeklySections,
} from '@/features/weekly/weeklyEdits';
import { useAutosave } from './useAutosave';
import {
  addMember,
  addMilestone,
  addTask,
  addWorkstream,
  deleteMilestone,
  deleteTask,
  removeMember,
  setCapacity,
  updateDetails,
  updateMilestone,
  updateTask,
  type Milestone,
  type ProjectDetails,
  type Task,
} from './planEdits';
import { usePlanDraft } from './usePlanDraft';
import { useSchedule } from './useSchedule';

export type SaveStatusValue = 'saved' | 'saving' | 'unsaved' | 'failed' | 'conflict';

/**
 * Everything the Work Plan needs for one project: the plan being edited (with unsaved edits on
 * top), its dates calculated in the browser, whether the caller may edit, and the edit actions.
 */
export function usePlanEditor(projectId: string) {
  const query = useProjectForSharing(projectId);
  const me = useMe().data;
  const config = usePublicConfig().data;
  const calendarQuery = useCalendar();
  const calendar = calendarQuery.data;
  const draft = usePlanDraft((s) => (s.projectId === projectId ? s.draft : null));
  const error = usePlanDraft((s) => (s.projectId === projectId ? s.error : null));
  const autosave = useAutosave(projectId);

  const project: Project | undefined = draft ?? query.data?.project;
  const today = config?.today;
  const schedule = useSchedule({
    project,
    calendar,
    workWeek: config?.workWeek,
    today,
    server: query.data?.computed ?? null,
  });
  const canEdit = !!project && !!me && canEditPlan(me, project);

  const status: SaveStatusValue =
    error ?? (autosave.saving ? 'saving' : draft ? 'unsaved' : 'saved');
  const edit = (change: (p: Project) => Project) => {
    if (query.data && canEdit) usePlanDraft.getState().edit(projectId, query.data, change);
  };

  // The plan can only be drawn once the project, the calendar and the settings are all here.
  const failed = query.isError || calendarQuery.isError;
  const ready = !!project && !!calendar && !!today && !!config?.workWeek;

  return {
    query,
    etag: query.data?.etag ?? '',
    ready,
    failed,
    project,
    calendar,
    today,
    plan: schedule.plan,
    scheduleError: schedule.error,
    canEdit,
    status,
    saveNow: autosave.saveNow,
    updateTask: (taskId: string, patch: Partial<Task>) =>
      edit((p) => updateTask(p, taskId, patch, today ?? '')),
    addTask: (workstreamId: string | null): string | null => {
      let created: string | null = null;
      edit((p) => {
        const r = addTask(p, workstreamId);
        created = r.taskId;
        return r.project;
      });
      return created;
    },
    addWorkstream: (name: string) => edit((p) => addWorkstream(p, name).project),
    deleteTask: (taskId: string) => edit((p) => deleteTask(p, taskId)),
    addMilestone: (): string | null => {
      const made = { id: null as string | null };
      edit((p) => {
        const r = addMilestone(p);
        made.id = r.milestoneId;
        return r.project;
      });
      return made.id;
    },
    updateMilestone: (id: string, patch: Partial<Milestone>) =>
      edit((p) => updateMilestone(p, id, patch)),
    deleteMilestone: (id: string) => edit((p) => deleteMilestone(p, id)),
    updateDetails: (patch: Partial<ProjectDetails>) => edit((p) => updateDetails(p, patch)),
    addMember: (alias: string) => edit((p) => addMember(p, alias)),
    setCapacity: (alias: string, capacity: number) => edit((p) => setCapacity(p, alias, capacity)),
    removeMember: (alias: string) => edit((p) => removeMember(p, alias)),
    addRaid: (category: RaidCategory, patch: Partial<RaidItem>) =>
      edit((p) => addRaid(p, category, patch)),
    updateRaid: (id: string, patch: Partial<RaidItem>) => edit((p) => updateRaid(p, id, patch)),
    deleteRaid: (id: string) => edit((p) => deleteRaid(p, id)),
    addWeeklyStatus: (weekOf: string, sections: StatusSections) =>
      edit((p) => addWeeklyStatus(p, weekOf, sections)),
    updateWeeklySections: (weekOf: string, patch: Partial<StatusSections>) =>
      edit((p) => updateWeeklySections(p, weekOf, patch)),
    deleteWeeklyDraft: (weekOf: string) => edit((p) => deleteWeeklyDraft(p, weekOf)),
  };
}
export type PlanEditor = ReturnType<typeof usePlanEditor>;
