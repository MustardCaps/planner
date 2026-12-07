import type { Project } from '@planner/schema';
import { useEffect } from 'react';
import { ConfirmButton } from '@/components/ConfirmButton';
import { ForecastBlock } from './ForecastBlock';
import { MilestoneChips } from './MilestoneChips';
import type { Task } from './planEdits';
import { PredecessorPicker } from './PredecessorPicker';
import { TaskForm } from './TaskForm';
import type { Plan } from './useSchedule';

interface Props {
  project: Project;
  task: Task;
  plan: Plan | null;
  people: { alias: string; name: string }[];
  canEdit: boolean;
  onChange: (patch: Partial<Task>) => void;
  onDelete: () => void;
  onClose: () => void;
}

/** The side panel, a drawer over the right edge so the chart keeps its width: every task field, dependencies, milestones, the forecast and why. Read-only for viewers. */
export function TaskPanel({
  project,
  task,
  plan,
  people,
  canEdit,
  onChange,
  onDelete,
  onClose,
}: Props) {
  // Escape closes the drawer, wherever the focus is.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <aside
      aria-label="Task details"
      className="fixed right-0 top-0 z-30 h-screen w-96 space-y-4 overflow-y-auto border-l border-slate-200 bg-white p-4 shadow-xl"
    >
      <header className="flex items-start justify-between gap-2">
        <h2 className="text-lg font-semibold">
          <span className="font-mono text-sm text-slate-600">{task.code}</span> {task.name}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close task details"
          className="text-xl leading-none"
        >
          ×
        </button>
      </header>
      {!canEdit && (
        <p className="text-sm text-slate-600">You can view this plan but not change it.</p>
      )}
      <ForecastBlock computed={plan?.tasks[task.id]} />
      <fieldset disabled={!canEdit} className="space-y-4">
        <TaskForm
          key={task.id}
          task={task}
          workstreams={project.workstreams}
          people={people}
          onChange={onChange}
        />
        <PredecessorPicker
          project={project}
          task={task}
          onChange={(predecessorIds) => onChange({ predecessorIds })}
        />
        <MilestoneChips
          project={project}
          task={task}
          onChange={(milestoneIds) => onChange({ milestoneIds })}
        />
        {canEdit && (
          <ConfirmButton
            label="Delete task"
            title={`Delete ${task.code}?`}
            description="Tasks that wait on it will no longer depend on it."
            confirmLabel="Delete"
            onConfirm={onDelete}
          />
        )}
      </fieldset>
    </aside>
  );
}
