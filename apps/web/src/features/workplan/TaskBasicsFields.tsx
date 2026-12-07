import { useFormContext } from 'react-hook-form';
import { Field } from '@/components/Field';
import type { TaskFormValues } from './taskFields';

interface Props {
  workstreams: { id: string; num: number; name: string }[];
  people: { alias: string; name: string }[];
}

const STATUSES = ['Not started', 'In progress', 'Blocked', 'Done'];
const PRIORITIES = ['P0', 'P1', 'P2', 'P3'];

export function TaskBasicsFields({ workstreams, people }: Props) {
  const { register, formState } = useFormContext<TaskFormValues>();
  const { errors } = formState;
  return (
    <>
      <Field label="Name" error={errors.name?.message}>
        <input {...register('name')} className="input" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Workstream">
          <select {...register('workstreamId')} className="input">
            {workstreams.map((w) => (
              <option key={w.id} value={w.id}>
                {w.num}. {w.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Status">
          <select {...register('status')} className="input">
            {STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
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
        <Field label="Priority">
          <select {...register('priority')} className="input">
            <option value="">None</option>
            {PRIORITIES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </Field>
      </div>
      <fieldset className="text-sm">
        <legend className="mb-1 font-medium">Also involved</legend>
        <div className="max-h-24 overflow-auto rounded border border-slate-300 bg-white p-2">
          {people.map((p) => (
            <label key={p.alias} className="flex items-center gap-2">
              <input type="checkbox" value={p.alias} {...register('alsoInvolved')} />
              {p.name}
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
