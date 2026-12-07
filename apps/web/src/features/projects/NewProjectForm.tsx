import { zodResolver } from '@hookform/resolvers/zod';
import { dateString } from '@planner/schema';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { parseAliases } from '@/lib';
import { useCreateProject } from './useProjects';

const formSchema = z.object({
  name: z.string().trim().min(1, 'Give the project a name'),
  description: z.string(),
  startDate: dateString,
  isPrivate: z.boolean(),
  editors: z.string(),
  viewers: z.string(),
});
type FormValues = z.infer<typeof formSchema>;

export function NewProjectForm({ today, onDone }: { today: string; onDone: () => void }) {
  const create = useCreateProject();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: '',
      description: '',
      startDate: today,
      isPrivate: false,
      editors: '',
      viewers: '',
    },
  });

  const submit = handleSubmit((v) =>
    create.mutate(
      { ...v, editors: parseAliases(v.editors), viewers: parseAliases(v.viewers) },
      { onSuccess: onDone },
    ),
  );

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Name" error={errors.name?.message}>
        <input {...register('name')} className="input" />
      </Field>
      <Field label="Description">
        <textarea {...register('description')} rows={2} className="input" />
      </Field>
      <Field label="Start date" error={errors.startDate?.message}>
        <input type="date" {...register('startDate')} className="input" />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" {...register('isPrivate')} /> Private (only people you invite can see
        it)
      </label>
      <Field label="Editors (aliases, comma separated)">
        <input {...register('editors')} className="input" />
      </Field>
      <Field label="Viewers (aliases, comma separated)">
        <input {...register('viewers')} className="input" />
      </Field>
      {create.isError && (
        <p role="alert" className="text-sm text-red-700">
          {create.error.message}
        </p>
      )}
      <button
        type="submit"
        disabled={create.isPending}
        className="rounded bg-accent px-4 py-2 text-white disabled:opacity-50"
      >
        {create.isPending ? 'Creating…' : 'Create project'}
      </button>
    </form>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
      {error && (
        <span role="alert" className="mt-1 block text-red-700">
          {error}
        </span>
      )}
    </label>
  );
}
