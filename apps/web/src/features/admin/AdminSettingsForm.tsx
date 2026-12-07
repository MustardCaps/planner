import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Field } from '@/components/Field';
import { usePeopleNames } from '@/features/workplan/usePeopleNames';
import type { AdminSettings } from '@/api/admin';
import { useSaveAdminSettings } from './useAdmin';

const schema = z.object({
  admins: z.array(z.string()),
  redAfterWorkingDays: z.coerce.number().int('Whole days only').min(0).max(60),
});
type Values = z.input<typeof schema>;

/** Who else is a planner admin, and how late is "Red". Saved with the button, not as you type. */
export function AdminSettingsForm({ data }: { data: AdminSettings }) {
  const { people, nameOf } = usePeopleNames();
  const save = useSaveAdminSettings();
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      admins: data.settings.admins,
      redAfterWorkingDays: data.settings.health.redAfterWorkingDays,
    },
  });
  const fromConfig = data.configAdmins;

  return (
    <form
      noValidate
      onSubmit={handleSubmit((v) => {
        const parsed = schema.parse(v);
        save.mutate({ ...parsed, etag: data.etag });
      })}
      className="space-y-4 rounded border border-slate-200 bg-white p-4"
    >
      <fieldset>
        <legend className="font-semibold">Planner admins</legend>
        <p className="mb-2 text-sm text-slate-600">
          {fromConfig.length > 0
            ? `Always admins, from the configuration: ${fromConfig.map(nameOf).join(', ')}. `
            : ''}
          Tick anyone else who should be able to use this page.
        </p>
        <div className="grid gap-1 sm:grid-cols-2">
          {people
            .filter((p) => !fromConfig.includes(p.alias))
            .map((p) => (
              <label key={p.alias} className="flex items-center gap-2 text-sm">
                <input type="checkbox" value={p.alias} {...register('admins')} /> {p.name}
              </label>
            ))}
        </div>
      </fieldset>
      <Field
        label="Health: Red when the launch is more than this many working days late"
        error={errors.redAfterWorkingDays?.message}
      >
        <input
          type="number"
          min={0}
          max={60}
          {...register('redAfterWorkingDays')}
          className="input w-24"
        />
      </Field>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={!isDirty || save.isPending}
          className="rounded bg-accent px-4 py-2 text-white disabled:opacity-50"
        >
          Save settings
        </button>
        {save.isSuccess && !isDirty && (
          <span role="status" className="text-sm">
            Saved
          </span>
        )}
        {save.isError && (
          <span role="alert" className="text-sm text-red-700">
            Couldn’t save. Reload and try again.
          </span>
        )}
      </div>
    </form>
  );
}
