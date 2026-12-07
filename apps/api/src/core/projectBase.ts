import { ConflictError, type Storage } from '@planner/adapters';
import { CycleError } from '@planner/scheduler';
import type { Actor } from '@planner/permissions';
import { canView } from '@planner/permissions';
import { project as projectSchema, type Change, type Project } from '@planner/schema';
import type { Clock } from '../clock.js';
import { HttpError } from '../errors.js';
import { keys } from '../keys.js';
import { ComputedStore, type ComputedOptions } from './computedStore.js';
import { HistoryStore } from './historyStore.js';
import { IndexStore } from './indexStore.js';

export interface Saved {
  project: Project;
  etag: string;
  /** Things that didn't block the save but will be repaired on the next read. */
  warnings: string[];
}

export type Via = Project['lastChange']['via'];

export async function ignoreFailure(work: () => Promise<unknown>): Promise<void> {
  try {
    await work();
  } catch {
    /* derived data: repaired on the next read */
  }
}

/**
 * What every project write shares: loading with permission checks, and the commit that writes the
 * project file first and the derived data (dates, History, project list) after it.
 */
export class ProjectBase {
  readonly history: HistoryStore;
  readonly index: IndexStore;
  readonly computed: ComputedStore;

  constructor(
    readonly storage: Storage,
    readonly clock: Clock,
    options: ComputedOptions,
  ) {
    this.history = new HistoryStore(storage);
    this.computed = new ComputedStore(storage, clock, options);
    this.index = new IndexStore(
      storage,
      clock,
      async (p) => (await this.computed.forProject(p)).project,
    );
  }

  async load(id: string): Promise<{ project: Project; etag: string } | null> {
    const doc = await this.storage.get(keys.project(id));
    return doc ? { project: projectSchema.parse(JSON.parse(doc.data)), etag: doc.etag } : null;
  }

  /** 404 for missing, deleted, or private-and-not-yours: never reveal that it exists. */
  async loadVisible(actor: Actor, id: string) {
    const loaded = await this.load(id);
    if (!loaded || loaded.project.deletedAt || !canView(actor, loaded.project))
      throw new HttpError(404, 'Project not found');
    return loaded;
  }

  async loadForWrite(
    actor: Actor,
    id: string,
    ifMatch: string | undefined,
    allowed: (a: Actor, p: Project) => boolean,
  ) {
    const loaded = await this.loadVisible(actor, id);
    if (!allowed(actor, loaded.project))
      throw new HttpError(403, 'You do not have permission to do that');
    if (!ifMatch) throw new HttpError(428, 'If-Match header required');
    if (ifMatch !== loaded.etag) throw new HttpError(409, 'Someone else changed this project');
    return loaded;
  }

  /** Repair History, bump the revision, write the commit point, then the derived data. */
  async commit(
    actor: Actor,
    project: Project,
    etag: string,
    next: Project,
    changes: Change[],
    via: Via,
  ): Promise<Saved> {
    if (changes.length === 0) return { project, etag, warnings: [] };
    await ignoreFailure(() => this.history.repair(project)); // finish a previous interrupted save first
    const revision = project.revision + 1;
    const saved = projectSchema.parse({
      ...next,
      revision,
      lastChange: { revision, by: actor.alias, at: this.clock.now(), via, changes },
    });
    await this.assertNotRestoring();
    try {
      const { etag: newEtag } = await this.storage.put(
        keys.project(project.id),
        JSON.stringify(saved, null, 2),
        { ifMatch: etag },
      );
      // ---- commit point passed: nothing below may fail the save ----
      return { project: saved, etag: newEtag, warnings: await this.afterCommit(saved) };
    } catch (e) {
      if (e instanceof ConflictError) throw new HttpError(409, 'Someone else changed this project');
      throw e;
    }
  }

  async afterCommit(project: Project): Promise<string[]> {
    const warnings: string[] = [];
    const attempt = async (label: string, work: () => Promise<unknown>) => {
      try {
        await work();
      } catch {
        warnings.push(`${label} will be repaired on the next read`);
      }
    };
    let summary: Awaited<ReturnType<ComputedStore['forProject']>>['project'] | null = null;
    await attempt('Calculated dates', async () => {
      summary = (await this.computed.forProject(project)).project;
    });
    await attempt('History', () => this.history.append(project));
    await attempt('The project list', () =>
      this.index.upsert(this.index.entryFor(project, summary), false),
    );
    return warnings;
  }

  /** A plan whose tasks depend on each other in a loop can't be scheduled, so it can't be saved. */
  async assertSchedulable(p: Project): Promise<void> {
    try {
      await this.computed.validate(p);
    } catch (e) {
      if (e instanceof CycleError) throw new HttpError(400, e.message);
      throw e;
    }
  }

  async assertNotRestoring(): Promise<void> {
    if (await this.storage.get(keys.restoreMarker)) throw new HttpError(503, 'Restore in progress');
  }
}
