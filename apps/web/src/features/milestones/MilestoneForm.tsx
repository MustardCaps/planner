import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Field } from '@/components/Field';
import type { Milestone } from '@/features/workplan/planEdits';
import {
  milestoneFormSchema,
  toFormValues,
  toPatch,
  type MilestoneFormValues,
} from './milestoneFields';

interface Props {
  /** The milestone being edited, or null for a new one. */
  milestone: Milestone | null;
  people: { alias: string; name: string }[];
  onSubmit: (patch: Partial<Milestone>) => void;
  /** Extra actions shown beside Save, e.g. Delete. */
  children?: React.ReactNode;
}

export function MilestoneForm({ milestone, people, onSubmit, children }: Props) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<MilestoneFormValues>({
    resolver: zodResolver(milestoneFormSchema),
    defaultValues: toFormValues(milestone),
  });
  return (
    <form onSubmit={handleSubmit((v) => onSubmit(toPatch(v)))} className="space-y-3">
      <Field label="Name" error={errors.name?.message}>
        <input {...register('name')} className="input" />
      </Field>
      <Field label="Acceptance criteria">
        <textarea {...register('acceptance')} rows={2} className="input" />
      </Field>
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
        <Field label="Target date" error={errors.target?.message}>
          <input type="date" {...register('target')} className="input" />
        </Field>
        <Field label="Confidence">
          <select {...register('confidence')} className="input">
            <option value="">Not set</option>
            {['High', 'Medium', 'Low'].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Notes">
        <textarea {...register('notes')} rows={2} className="input" />
      </Field>
      <div className="flex items-center justify-between">
        <button type="submit" className="rounded bg-accent px-4 py-2 text-white">
          Save
        </button>
        {children}
      </div>
    </form>
  );
}
