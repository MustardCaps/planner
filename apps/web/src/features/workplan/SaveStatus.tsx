import type { SaveStatusValue } from './usePlanEditor';

interface Props {
  status: SaveStatusValue;
  onSave: () => void;
}

const TEXT = {
  saved: 'All changes saved',
  saving: 'Saving…',
  unsaved: 'Unsaved changes',
  failed: 'Unsaved changes',
  conflict: 'Unsaved changes',
};

/** The header indicator. After a failed autosave it offers a Save button. */
export function SaveStatus({ status, onSave }: Props) {
  return (
    <p role="status" className="flex items-center gap-2 text-sm text-slate-700">
      {TEXT[status]}
      {status === 'failed' && (
        <>
          <span className="text-red-700">Couldn’t save.</span>
          <button type="button" onClick={onSave} className="rounded bg-accent px-2 py-1 text-white">
            Save
          </button>
        </>
      )}
    </p>
  );
}
