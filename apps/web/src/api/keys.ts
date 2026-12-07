/** Query-key factory: one place that names every cache entry. */
export const keys = {
  config: ['config'] as const,
  me: ['me'] as const,
  people: ['people'] as const,
  calendar: ['calendar'] as const,
  directory: (query: string) => ['people', 'directory', query] as const,
  projects: ['projects'] as const,
  project: (id: string) => ['projects', id] as const,
  history: (id: string) => ['projects', id, 'history'] as const,
  adminSettings: ['admin', 'settings'] as const,
  trash: ['admin', 'trash'] as const,
};
