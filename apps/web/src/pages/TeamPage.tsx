import { useState } from 'react';
import type { Person } from '@planner/schema';
import { useMe } from '@/features/session/useSession';
import { usePublicConfig } from '@/features/session/useSession';
import { DirectorySearch } from '@/features/team/DirectorySearch';
import { PeopleTable } from '@/features/team/PeopleTable';
import { PersonDialog } from '@/features/team/PersonDialog';
import { usePeople, useRemovePerson } from '@/features/team/usePeople';

export function TeamPage() {
  const { data: me } = useMe();
  const { data: config } = usePublicConfig();
  const { data: people, isPending, isError } = usePeople();
  const remove = useRemovePerson();
  const [dialog, setDialog] = useState<{ editing: Person | null } | null>(null);

  if (isError) return <p role="alert">Could not load the team.</p>;
  if (isPending || !me) return <p>Loading…</p>;
  return (
    <section>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Team</h1>
        <button
          type="button"
          onClick={() => setDialog({ editing: null })}
          className="rounded bg-accent px-4 py-2 text-white"
        >
          Add person
        </button>
      </div>
      {config?.directory.searchable && <DirectorySearch existing={people} />}
      <PeopleTable
        people={people}
        me={me}
        onEdit={(p) => setDialog({ editing: p })}
        onRemove={(p) =>
          window.confirm(`Remove ${p.name} from the team?`) && remove.mutate(p.alias)
        }
      />
      <PersonDialog
        open={dialog !== null}
        editing={dialog?.editing ?? null}
        isAdmin={me.isAdmin}
        onClose={() => setDialog(null)}
      />
    </section>
  );
}
