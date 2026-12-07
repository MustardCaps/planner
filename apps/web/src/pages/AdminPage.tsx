import { AdminSettingsForm } from '@/features/admin/AdminSettingsForm';
import { TrashSection } from '@/features/admin/TrashSection';
import { useAdminSettings, useRebuildIndex } from '@/features/admin/useAdmin';
import { useMe } from '@/features/session/useSession';

export function AdminPage() {
  const me = useMe().data;
  const settings = useAdminSettings(!!me?.isAdmin);
  const reindex = useRebuildIndex();
  if (!me) return <p>Loading…</p>;
  if (!me.isAdmin) return <p role="alert">Only planner admins can use this page.</p>;
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Admin</h1>
      {settings.isError && <p role="alert">Could not load the settings.</p>}
      {settings.data && <AdminSettingsForm data={settings.data} />}
      <div>
        <h2 className="mb-2 font-semibold">Trash</h2>
        <TrashSection />
      </div>
      <div>
        <h2 className="mb-1 font-semibold">Project list</h2>
        <p className="mb-2 text-sm text-slate-600">
          Rebuild it from the project files if a card looks out of date.
        </p>
        <button
          type="button"
          disabled={reindex.isPending}
          onClick={() => reindex.mutate()}
          className="rounded border border-slate-300 bg-white px-3 py-1"
        >
          Rebuild index
        </button>
        {reindex.isSuccess && (
          <span role="status" className="ml-3 text-sm">
            Rebuilt
          </span>
        )}
        {reindex.isError && (
          <span role="alert" className="ml-3 text-sm text-red-700">
            Couldn’t rebuild it.
          </span>
        )}
      </div>
    </section>
  );
}
