import type { Storage } from '@planner/adapters';
import { computedDoc, type ComputedDoc, type Project } from '@planner/schema';
import type { Clock } from '../clock.js';
import { keys } from '../keys.js';

/**
 * computed/<id>.json is a cache of the scheduler's output (Phase 2 fills it in). It records what it
 * was computed from; when the revision, today or the calendar/people ETags differ it is rewritten
 * with a plain put. It never touches the project file, so a recalculation can't cause a 409.
 */
export class ComputedStore {
  constructor(
    private readonly storage: Storage,
    private readonly clock: Clock,
  ) {}

  async forProject(p: Project): Promise<ComputedDoc> {
    const asOf = {
      today: this.clock.today(),
      calendarEtag: (await this.storage.get(keys.calendar))?.etag ?? null,
      peopleEtag: (await this.storage.get(keys.people))?.etag ?? null,
    };
    const stored = await this.storage.get(keys.computed(p.id));
    if (stored) {
      const parsed = computedDoc.safeParse(JSON.parse(stored.data));
      if (
        parsed.success &&
        parsed.data.projectRevision === p.revision &&
        JSON.stringify(parsed.data.asOf) === JSON.stringify(asOf)
      ) {
        return parsed.data;
      }
    }
    const fresh: ComputedDoc = {
      projectId: p.id,
      projectRevision: p.revision,
      asOf,
      tasks: {},
      milestones: {},
      project: {
        health: null,
        healthReason: null,
        percentComplete: null,
        launchForecast: null,
        varianceWd: null,
      },
    };
    try {
      await this.storage.put(keys.computed(p.id), JSON.stringify(fresh, null, 2));
    } catch {
      /* a cache: rewritten on the next read */
    }
    return fresh;
  }
}
