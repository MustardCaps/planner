import { useState } from 'react';
import { FilterToggle } from '@/features/projects/FilterToggle';
import { NewProjectDialog } from '@/features/projects/NewProjectDialog';
import { ProjectList } from '@/features/projects/ProjectList';
import { SharingDialog } from '@/features/sharing/SharingDialog';

export function ProjectsPage() {
  const [sharingId, setSharingId] = useState<string | null>(null);
  return (
    <section>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Projects</h1>
        <div className="flex items-center gap-3">
          <FilterToggle />
          <NewProjectDialog />
        </div>
      </div>
      <ProjectList onShare={setSharingId} />
      <SharingDialog projectId={sharingId} onClose={() => setSharingId(null)} />
    </section>
  );
}
