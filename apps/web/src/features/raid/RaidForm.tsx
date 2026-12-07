import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { Field } from '@/components/Field';
import type { Task } from '@/features/workplan/planEdits';
import { CATEGORIES, type RaidCategory, type RaidItem } from './raidEdits';
import { raidFormSchema, toFormValues, toPatch, type RaidFormValues } from './raidFields';
import { RelatedTasksField } from './RelatedTasksField';

interface Props {
  category: RaidCategory;
  item: RaidItem | null;
  people: { alias: string; name: string }[];
  tasks: readonly Task[];
  onSubmit: (patch: Partial<RaidItem>) => void;
  children?: React.ReactNode;
}

const LEVELS = ['High', 'Medium', 'Low'];

export function RaidForm({ category, item, people, tasks, onSubmit, children }: Props) {
  const { types, statuses } = CATEGORIES[category];
  const risky = category === 'risk-issue';
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<RaidFormValues>({
    resolver: zodResolver(raidFormSchema),
    defaultValues: toFormValues(item, { type: types[0]!, status: statuses[0]! }),
  });
  const isRisk = useWatch({ control, name: 'type' }) === 'Risk';
  return (
    <form onSubmit={handleSubmit((v) => onSubmit(toPatch(v)))} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Type">
          <select {...register('type')} className="input">
            {types.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Status">
          <select {...register('status')} className="input">
            {statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Description" error={errors.description?.message}>
        <textarea {...register('description')} rows={2} className="input" />
      </Field>
      {risky && (
        <div className="grid grid-cols-2 gap-3">
          {isRisk && (
            <Field label="Probability">
              <LevelSelect {...register('probability')} />
            </Field>
          )}
          <Field label="Impact">
            <LevelSelect {...register('impact')} />
          </Field>
        </div>
      )}
      {risky && (
        <Field label="Mitigation">
          <textarea {...register('mitigation')} rows={2} className="input" />
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Owner">
          <select {...register('ownerAlias')} className="input">
            <option value="">Unassigned</option>
            {people.map((p) => (
              <option key={p.alias} value={p.alias}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Due" error={errors.due?.message}>
          <input type="date" {...register('due')} className="input" />
        </Field>
      </div>
      {risky && (
        <Field label="Trigger">
          <input {...register('trigger')} className="input" />
        </Field>
      )}
      {risky && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" {...register('escalated')} /> Escalated
        </label>
      )}
      <RelatedTasksField tasks={tasks} register={register} />
      <div className="flex items-center justify-between">
        <button type="submit" className="rounded bg-accent px-4 py-2 text-white">
          Save
        </button>
        {children}
      </div>
    </form>
  );
}

const LevelSelect = ({ ...props }: React.ComponentPropsWithRef<'select'>) => (
  <select {...props} className="input">
    <option value="">Not set</option>
    {LEVELS.map((l) => (
      <option key={l}>{l}</option>
    ))}
  </select>
);
