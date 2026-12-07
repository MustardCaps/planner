import { Gantt } from '@/features/gantt/Gantt';
import { GanttLegend } from '@/features/gantt/GanttLegend';
import { ConflictDialog } from './ConflictDialog';
import { FilterBar } from './FilterBar';
import { NewWorkstreamDialog } from './NewWorkstreamDialog';
import { PlanGrid } from './PlanGrid';
import { SaveStatus } from './SaveStatus';
import { TaskPanel } from './TaskPanel';
import { WorkPlanToolbar } from './WorkPlanToolbar';
import { buildRows, filterTasks } from './rows';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { keys } from '@/api/keys';
import { usePublicConfig } from '@/features/session/useSession';
import { usePeopleNames } from './usePeopleNames';
import { usePlanDraft } from './usePlanDraft';
import { usePlanEditor } from './usePlanEditor';
import { NO_FILTERS, useWorkPlanUi } from './useWorkPlanUi';

/** The Work Plan tab: toolbar, grid and Gantt side by side, and the task panel. */
export function WorkPlan({ projectId }: { projectId: string }) {
  const editor = usePlanEditor(projectId);
  const { people, nameOf } = usePeopleNames();
  const ui = useWorkPlanUi();
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const workWeek = usePublicConfig().data?.workWeek;
  const { project, plan, today } = editor;

  if (editor.failed) return <p role="alert">Could not load this plan.</p>;
  if (!editor.ready || !project || !today || !workWeek) return <p>Loading…</p>;

  const unfiltered = JSON.stringify(ui.filters) === JSON.stringify(NO_FILTERS);
  const tasks = filterTasks(project.tasks, ui.filters, plan);
  const rows = buildRows(tasks, ui.groupBy, project, plan, ui.collapsed, nameOf, unfiltered);
  const groupKeys = rows.filter((r) => r.kind === 'group').map((r) => r.key);
  const selected = project.tasks.find((t) => t.id === ui.selectedTaskId) ?? null;
  const reload = () => {
    usePlanDraft.getState().discard();
    void queryClient.invalidateQueries({ queryKey: keys.project(projectId) });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <WorkPlanToolbar
          canEdit={editor.canEdit}
          groupKeys={groupKeys}
          onAddTask={() => ui.select(editor.addTask(null))}
          onAddWorkstream={() => setAdding(true)}
        />
        <SaveStatus status={editor.status} onSave={editor.saveNow} />
      </div>
      <FilterBar project={project} nameOf={nameOf} />
      {editor.scheduleError && (
        <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-800">
          {editor.scheduleError}
        </p>
      )}
      {project.tasks.length === 0 ? (
        <p className="rounded border border-dashed border-slate-300 p-6 text-slate-600">
          No tasks yet.{editor.canEdit ? ' Add the first one with + Task.' : ''}
        </p>
      ) : (
        <div className="flex items-start rounded border border-slate-200 bg-white">
          <div className="max-w-[64%] shrink-0 overflow-x-auto">
            <PlanGrid
              rows={rows}
              density={ui.density}
              selectedId={ui.selectedTaskId}
              collapsed={ui.collapsed}
              context={{
                tasks: project.tasks,
                milestones: project.milestones,
                plan,
                nameOf,
                onSelect: ui.select,
              }}
              onToggleGroup={ui.toggleGroup}
            />
          </div>
          <Gantt
            rows={rows}
            project={project}
            plan={plan}
            calendar={editor.calendar}
            workWeek={workWeek}
            today={today}
            zoom={ui.zoom}
            density={ui.density}
            selectedId={ui.selectedTaskId}
            canEdit={editor.canEdit}
            onSelect={ui.select}
            onPin={(id, which, date) =>
              editor.updateTask(
                id,
                which === 'start'
                  ? { start: { mode: 'pinned', date } }
                  : { end: { mode: 'pinned', date } },
              )
            }
          />
          {selected && (
            <TaskPanel
              project={project}
              task={selected}
              plan={plan}
              people={people}
              canEdit={editor.canEdit}
              onChange={(patch) => editor.updateTask(selected.id, patch)}
              onDelete={() => {
                ui.select(null);
                editor.deleteTask(selected.id);
              }}
              onClose={() => ui.select(null)}
            />
          )}
        </div>
      )}
      <GanttLegend />
      <NewWorkstreamDialog
        open={adding}
        onClose={() => setAdding(false)}
        onAdd={editor.addWorkstream}
      />
      <ConflictDialog open={editor.status === 'conflict'} onReload={reload} />
    </div>
  );
}
