import type { UseFormRegister } from 'react-hook-form';
import type { Task } from '@/features/workplan/planEdits';
import type { RaidFormValues } from './raidFields';

/** A scrollable checklist of the project's tasks. */
export function RelatedTasksField({
  tasks,
  register,
}: {
  tasks: readonly Task[];
  register: UseFormRegister<RaidFormValues>;
}) {
  return (
    <fieldset className="text-sm">
      <legend className="mb-1 font-medium">Related tasks</legend>
      {tasks.length === 0 ? (
        <p className="text-slate-600">This project has no tasks yet.</p>
      ) : (
        <div className="max-h-32 space-y-1 overflow-y-auto rounded border border-slate-200 p-2">
          {tasks.map((t) => (
            <label key={t.id} className="flex items-center gap-2">
              <input type="checkbox" value={t.id} {...register('relatedTaskIds')} />
              <span className="font-mono text-xs">{t.code}</span> {t.name}
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}
