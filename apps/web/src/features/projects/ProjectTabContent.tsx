import { HistoryTab } from '@/features/history/HistoryTab';
import { MilestonesTab } from '@/features/milestones/MilestonesTab';
import { ProjectTabPlaceholder } from '@/features/projects/ProjectTabPlaceholder';
import { RaidTab } from '@/features/raid/RaidTab';
import { ResourcesTab } from '@/features/resources/ResourcesTab';
import { SettingsTab } from '@/features/settings/SettingsTab';
import { SummaryTab } from '@/features/summary/SummaryTab';
import { WeeklyStatusTab } from '@/features/weekly/WeeklyStatusTab';
import type { PlanEditor } from '@/features/workplan/usePlanEditor';
import { WorkPlan } from '@/features/workplan/WorkPlan';
import { TABS } from './ProjectTabs';

/** Which tab is showing. Tabs that aren't built yet say which phase builds them. */
export function ProjectTabContent({ slug, editor }: { slug: string; editor: PlanEditor }) {
  switch (slug) {
    case 'summary':
      return <SummaryTab editor={editor} />;
    case 'work-plan':
      return <WorkPlan editor={editor} />;
    case 'milestones':
      return <MilestonesTab editor={editor} />;
    case 'resources':
      return <ResourcesTab editor={editor} />;
    case 'raid':
      return <RaidTab editor={editor} />;
    case 'weekly-status':
      return <WeeklyStatusTab editor={editor} />;
    case 'history':
      return <HistoryTab editor={editor} />;
    case 'settings':
      return <SettingsTab editor={editor} />;
    default: {
      const [, label, phase] = TABS.find(([s]) => s === slug) ?? ['', slug, 0];
      return <ProjectTabPlaceholder label={label} phase={phase} />;
    }
  }
}
