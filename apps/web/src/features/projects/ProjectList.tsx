import { useMe } from '@/features/session/useSession';
import { useUiStore } from '@/store/ui';
import { ProjectCard } from './ProjectCard';
import { useProjects } from './useProjects';

export function ProjectList({ onShare }: { onShare: (id: string) => void }) {
  const { data: cards, isLoading, isError } = useProjects();
  const { data: me } = useMe();
  const filter = useUiStore((s) => s.projectsFilter);

  if (isLoading || !me) return <p>Loading projects…</p>;
  if (isError || !cards) return <p role="alert">Could not load projects.</p>;

  const shown = filter === 'mine' ? cards.filter((c) => c.membership !== null) : cards;
  if (shown.length === 0) {
    return (
      <p className="text-slate-600">
        {filter === 'mine'
          ? 'You are not on any projects yet.'
          : 'No projects yet. Create one to get started.'}
      </p>
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {shown.map((c) => (
        <ProjectCard key={c.id} card={c} me={me} onShare={onShare} />
      ))}
    </ul>
  );
}
