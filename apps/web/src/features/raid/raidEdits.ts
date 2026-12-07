import type { Project } from '@planner/schema';

export type RaidItem = Project['raid'][number];
export type RaidCategory = RaidItem['category'];

/** What each sub-tab calls itself, the item types it offers, its code prefix and its statuses. */
export const CATEGORIES: Record<
  RaidCategory,
  { label: string; types: string[]; prefix: string; statuses: string[] }
> = {
  'risk-issue': {
    label: 'Risks & Issues',
    types: ['Risk', 'Issue'],
    prefix: 'R',
    statuses: ['Open', 'Mitigating', 'Resolved', 'Closed'],
  },
  'decision-assumption': {
    label: 'Decisions & Assumptions',
    types: ['Decision', 'Assumption'],
    prefix: 'D',
    statuses: ['Open', 'Decided', 'Validated', 'Invalid', 'Closed'],
  },
  'external-dependency': {
    label: 'External Dependencies',
    types: ['Dependency'],
    prefix: 'X',
    statuses: ['Open', 'At risk', 'Delivered', 'Cancelled'],
  },
};
export const CATEGORY_ORDER: RaidCategory[] = [
  'risk-issue',
  'decision-assumption',
  'external-dependency',
];

/** "R-3": the category's letter and the next number after the highest one used in it. */
export function nextRaidCode(project: Project, category: RaidCategory): string {
  const { prefix } = CATEGORIES[category];
  const used = project.raid
    .filter((r) => r.category === category)
    .map((r) => Number(new RegExp(`^${prefix}-(\\d+)$`).exec(r.code)?.[1] ?? 0));
  return `${prefix}-${Math.max(0, ...used) + 1}`;
}

export function addRaid(
  project: Project,
  category: RaidCategory,
  patch: Partial<RaidItem>,
  newId: () => string = () => crypto.randomUUID(),
): Project {
  const { types, statuses } = CATEGORIES[category];
  const item: RaidItem = {
    id: newId(),
    code: nextRaidCode(project, category),
    category,
    type: types[0]!,
    description: '',
    probability: null,
    impact: null,
    mitigation: '',
    ownerAlias: null,
    trigger: '',
    due: null,
    status: statuses[0]!,
    escalated: false,
    relatedTaskIds: [],
    ...patch,
  };
  return { ...project, raid: [...project.raid, item] };
}

export const updateRaid = (project: Project, id: string, patch: Partial<RaidItem>): Project => ({
  ...project,
  raid: project.raid.map((r) => (r.id === id ? { ...r, ...patch } : r)),
});

export const deleteRaid = (project: Project, id: string): Project => ({
  ...project,
  raid: project.raid.filter((r) => r.id !== id),
});
