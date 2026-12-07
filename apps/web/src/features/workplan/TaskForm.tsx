import { zodResolver } from '@hookform/resolvers/zod';
import { FormProvider, useForm } from 'react-hook-form';
import type { Task } from './planEdits';
import { TaskBasicsFields } from './TaskBasicsFields';
import { TaskScheduleFields } from './TaskScheduleFields';
import { taskFormSchema, toFormValues, toPatch, type TaskFormValues } from './taskFields';

interface Props {
  task: Task;
  workstreams: { id: string; num: number; name: string }[];
  people: { alias: string; name: string }[];
  onChange: (patch: Partial<Task>) => void;
}

/**
 * Every valid change is applied straight away (the plan autosaves), so there is no Save button.
 * A value that isn't valid yet, like a pinned date still empty, waits until it is.
 */
export function TaskForm({ task, workstreams, people, onChange }: Props) {
  const form = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    values: toFormValues(task),
    // Keep what the person is typing even though our own edit flows back in as new values.
    resetOptions: { keepDirtyValues: true },
  });
  const apply = form.handleSubmit((values) => onChange(toPatch(values)));
  return (
    <FormProvider {...form}>
      <form
        onChange={() => void apply()}
        onSubmit={(e) => e.preventDefault()}
        className="space-y-3"
      >
        <TaskBasicsFields workstreams={workstreams} people={people} />
        <TaskScheduleFields />
      </form>
    </FormProvider>
  );
}
