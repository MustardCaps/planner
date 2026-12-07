import { customerPortalPlan, type Project } from '@planner/schema';

/** A complete demo project for tests (the Customer Portal fixture plus the fields it leaves out). */
export function testProject(over: Partial<Project> = {}): Project {
  return {
    schemaVersion: 1,
    id: 'p1',
    revision: 1,
    name: 'Customer Portal',
    idPrefix: 'CP',
    ownerAlias: 'avery',
    isPrivate: false,
    editors: ['dana'],
    viewers: [],
    deletedAt: null,
    lastChange: { revision: 1, by: 'avery', at: '2026-12-01T10:00:00Z', via: 'ui', changes: [] },
    baselines: [],
    raid: [],
    weeklyStatus: [],
    ...customerPortalPlan('2026-12-07'),
    ...over,
  } as Project;
}
