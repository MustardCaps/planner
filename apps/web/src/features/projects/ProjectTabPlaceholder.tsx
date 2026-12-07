/** Tabs whose content is built in a later phase. Says so plainly instead of showing a blank page. */
export function ProjectTabPlaceholder({ label, phase }: { label: string; phase: number }) {
  return (
    <p className="rounded border border-dashed border-slate-300 p-6 text-slate-600">
      The {label} tab isn’t built yet (Phase {phase}). The Work Plan tab is ready.
    </p>
  );
}
