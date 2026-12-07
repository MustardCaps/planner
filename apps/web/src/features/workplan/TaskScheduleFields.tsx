import { useFormContext } from 'react-hook-form';
import { Field } from '@/components/Field';
import type { TaskFormValues } from './taskFields';

function PinnedDate({
  mode,
  date,
  label,
}: {
  mode: 'startMode' | 'endMode';
  date: 'startDate' | 'endDate';
  label: string;
}) {
  const { register, watch, formState } = useFormContext<TaskFormValues>();
  const pinned = watch(mode) === 'pinned';
  return (
    <div>
      <Field label={`${label} date`}>
        <select {...register(mode)} className="input">
          <option value="auto">Auto</option>
          <option value="pinned">Pinned</option>
        </select>
      </Field>
      {pinned && (
        <Field label={`${label} pinned to`} error={formState.errors[date]?.message}>
          <input type="date" {...register(date)} className="input mt-1" />
        </Field>
      )}
    </div>
  );
}

export function TaskScheduleFields() {
  const { register, formState } = useFormContext<TaskFormValues>();
  const { errors } = formState;
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Estimate (LOE, working days)" error={errors.loe?.message}>
          <input {...register('loe')} inputMode="decimal" className="input" />
        </Field>
        <Field label="Remaining (days)" error={errors.remaining?.message}>
          <input
            {...register('remaining')}
            inputMode="decimal"
            placeholder="same as estimate"
            className="input"
          />
        </Field>
        <PinnedDate mode="startMode" date="startDate" label="Start" />
        <PinnedDate mode="endMode" date="endDate" label="End" />
        <Field label="Actual start" error={errors.actualStart?.message}>
          <input type="date" {...register('actualStart')} className="input" />
        </Field>
        <Field label="Actual finish" error={errors.actualFinish?.message}>
          <input type="date" {...register('actualFinish')} className="input" />
        </Field>
      </div>
      <Field label="Notes">
        <textarea {...register('notes')} rows={3} className="input" />
      </Field>
    </>
  );
}
