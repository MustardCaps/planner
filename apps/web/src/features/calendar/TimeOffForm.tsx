import { zodResolver } from '@hookform/resolvers/zod';
import { dateString, type Person, type TimeOffView } from '@planner/schema';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Field } from '@/components/Field';

const formSchema = z
  .object({
    alias: z.string().min(1),
    type: z.enum(['PTO', 'On-call', 'Other']),
    from: dateString,
    to: dateString,
    countsAsUnavailable: z.boolean(),
    note: z.string().max(500),
  })
  .refine((v) => v.from <= v.to, {
    message: 'The end date must be on or after the start date',
    path: ['to'],
  });
export type TimeOffFormValues = z.infer<typeof formSchema>;

interface Props {
  entry: TimeOffView | null;
  people: Person[];
  me: { alias: string; isAdmin: boolean };
  today: string;
  pending: boolean;
  error: string | null;
  onSubmit: (v: TimeOffFormValues) => void;
  onDelete: (() => void) | null;
}

export function TimeOffForm({
  entry,
  people,
  me,
  today,
  pending,
  error,
  onSubmit,
  onDelete,
}: Props) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<TimeOffFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      alias: entry?.alias ?? me.alias,
      type: entry?.type ?? 'PTO',
      from: entry?.from ?? today,
      to: entry?.to ?? today,
      countsAsUnavailable: entry?.countsAsUnavailable ?? true,
      note: entry?.note ?? '',
    },
  });
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
      {me.isAdmin && !entry && (
        <Field label="Person">
          <select {...register('alias')} className="input">
            {people.map((p) => (
              <option key={p.alias} value={p.alias}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Type">
        <select {...register('type')} className="input">
          <option>PTO</option>
          <option>On-call</option>
          <option>Other</option>
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="From" error={errors.from?.message}>
          <input type="date" {...register('from')} className="input" />
        </Field>
        <Field label="To" error={errors.to?.message}>
          <input type="date" {...register('to')} className="input" />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" {...register('countsAsUnavailable')} /> Counts as unavailable (no
        project work these days)
      </label>
      <Field label="Note (only you and admins see this)" error={errors.note?.message}>
        <textarea {...register('note')} rows={2} className="input" />
      </Field>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-accent px-4 py-2 text-white disabled:opacity-50"
        >
          {entry ? 'Save' : 'Add time off'}
        </button>
        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            disabled={pending}
            className="text-red-700 underline"
          >
            Delete
          </button>
        )}
      </div>
    </form>
  );
}
