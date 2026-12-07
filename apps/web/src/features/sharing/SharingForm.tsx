import type { Project } from '@planner/schema';
import { useState } from 'react';
import { ConflictError } from '@/api/client';
import { joinAliases, parseAliases } from '@/lib';
import { useSaveSharing } from './useSharing';

interface Props {
  project: Project;
  etag: string;
  onDone: () => void;
  onReload: () => void;
}

export function SharingForm({ project, etag, onDone, onReload }: Props) {
  const save = useSaveSharing(project.id);
  const [isPrivate, setIsPrivate] = useState(project.isPrivate);
  const [editors, setEditors] = useState(joinAliases(project.editors));
  const [viewers, setViewers] = useState(joinAliases(project.viewers));
  const conflict = save.error instanceof ConflictError;

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(
          {
            input: { isPrivate, editors: parseAliases(editors), viewers: parseAliases(viewers) },
            etag,
          },
          { onSuccess: onDone },
        );
      }}
    >
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={isPrivate}
          onChange={(e) => setIsPrivate(e.target.checked)}
        />{' '}
        Private
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Editors (aliases)</span>
        <input value={editors} onChange={(e) => setEditors(e.target.value)} className="input" />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Viewers (aliases)</span>
        <input value={viewers} onChange={(e) => setViewers(e.target.value)} className="input" />
      </label>
      {conflict && (
        <p role="alert" className="text-sm text-red-700">
          Someone else changed this project.{' '}
          <button type="button" className="underline" onClick={onReload}>
            Reload
          </button>
        </p>
      )}
      {save.isError && !conflict && (
        <p role="alert" className="text-sm text-red-700">
          {save.error.message}
        </p>
      )}
      <button
        type="submit"
        disabled={save.isPending}
        className="rounded bg-accent px-4 py-2 text-white disabled:opacity-50"
      >
        Save sharing
      </button>
    </form>
  );
}
