import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Field } from '@/components/Field';
import type { Milestone, ProjectDetails } from '@/features/workplan/planEdits';
import { detailsSchema, toDetails, toValues, type DetailsFormValues } from './detailsFields';

interface Props {
  details: ProjectDetails;
  milestones: Milestone[];
  onChange: (details: ProjectDetails) => void;
}

/** Applies every valid change straight away; the project autosaves. */
export function DetailsForm({ details, milestones, onChange }: Props) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<DetailsFormValues>({
    resolver: zodResolver(detailsSchema),
    values: toValues(details),
    resetOptions: { keepDirtyValues: true },
  });
  const apply = handleSubmit((v) => onChange(toDetails(v)));
  return (
    <form onChange={() => void apply()} onSubmit={(e) => e.preventDefault()} className="space-y-3">
      <Field label="Name" error={errors.name?.message}>
        <input {...register('name')} className="input" />
      </Field>
      <Field label="Description">
        <textarea {...register('description')} rows={2} className="input" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="ID prefix" error={errors.idPrefix?.message}>
          <input {...register('idPrefix')} className="input" />
        </Field>
        <Field label="Start date" error={errors.startDate?.message}>
          <input type="date" {...register('startDate')} className="input" />
        </Field>
        <Field label="Target launch" error={errors.targetLaunch?.message}>
          <input type="date" {...register('targetLaunch')} className="input" />
        </Field>
        <Field label="Launch milestone">
          <select {...register('launchMilestoneId')} className="input">
            <option value="">None (the latest task finish)</option>
            {milestones.map((m) => (
              <option key={m.id} value={m.id}>
                {m.code} {m.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </form>
  );
}
