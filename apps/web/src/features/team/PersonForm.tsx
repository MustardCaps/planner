import { zodResolver } from '@hookform/resolvers/zod';
import { personInput, type Person } from '@planner/schema';
import { useForm } from 'react-hook-form';
import { Field } from '@/components/Field';
import { fromEmail } from './fromEmail';

interface Props {
  /** Editing an existing person: the alias is fixed. */
  initial?: Person | undefined;
  /** Only admins may change an email address. */
  canEditEmail: boolean;
  pending: boolean;
  error: string | null;
  onSubmit: (person: Person) => void;
}

export function PersonForm({ initial, canEditEmail, pending, error, onSubmit }: Props) {
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, dirtyFields },
  } = useForm<Person>({
    resolver: zodResolver(personInput),
    defaultValues: initial ?? { alias: '', name: '', email: '' },
  });
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
      <Field label="Email" error={errors.email?.message}>
        <input
          {...register('email', {
            onChange: (e: { target: { value: string } }) => {
              if (initial) return;
              const guess = fromEmail(e.target.value);
              if (!dirtyFields.alias) setValue('alias', guess.alias);
              if (!dirtyFields.name) setValue('name', guess.name);
            },
          })}
          readOnly={!!initial && !canEditEmail}
          className="input"
        />
      </Field>
      <Field label="Name" error={errors.name?.message}>
        <input {...register('name')} className="input" />
      </Field>
      <Field label="Alias" error={errors.alias?.message}>
        <input {...register('alias')} readOnly={!!initial} className="input" />
      </Field>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded bg-accent px-4 py-2 text-white disabled:opacity-50"
      >
        {initial ? 'Save' : 'Add person'}
      </button>
    </form>
  );
}
