import { useUiStore, type ProjectsFilter } from '@/store/ui';

const OPTIONS: { value: ProjectsFilter; label: string }[] = [
  { value: 'mine', label: 'Mine' },
  { value: 'all', label: 'All' },
];

export function FilterToggle() {
  const filter = useUiStore((s) => s.projectsFilter);
  const setFilter = useUiStore((s) => s.setProjectsFilter);
  return (
    <div
      role="group"
      aria-label="Which projects to show"
      className="inline-flex overflow-hidden rounded border border-slate-300"
    >
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={filter === o.value}
          onClick={() => setFilter(o.value)}
          className={`px-3 py-1 text-sm ${filter === o.value ? 'bg-accent text-white' : 'bg-white'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
