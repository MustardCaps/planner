import { canEditPlan } from '@planner/permissions';
import type { Project } from '@planner/schema';
import { useCalendar } from '@/features/calendar/useCalendar';
import { useMe, usePublicConfig } from '@/features/session/useSession';
import { useProjectForSharing } from '@/features/sharing/useSharing';
import { useAutosave } from './useAutosave';
import { addTask, addWorkstream, deleteTask, updateTask, type Task } from './planEdits';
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
  };
}
export type PlanEditor = ReturnType<typeof usePlanEditor>;
