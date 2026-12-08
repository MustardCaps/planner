export const keys = {
  project: (id: string) => `projects/${id}.json`,
  index: 'projects/index.json',
  trash: (id: string) => `trash/${id}.json`,
  computed: (id: string) => `computed/${id}.json`,
  preview: (id: string) => `previews/${id}.json`,
  previewPrefix: 'previews/',
  history: (id: string, month: string) => `history/${id}/${month}.jsonl`,
  historyPrefix: (id: string) => `history/${id}/`,
  calendar: 'team/calendar.json',
  people: 'team/people.json',
  settings: 'admin/settings.json',
  restoreMarker: 'admin/restore-in-progress.json',
} as const;
