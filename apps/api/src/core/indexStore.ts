import { ConflictError, type Storage } from '@planner/adapters';
import {
  SCHEMA_VERSION,
  indexDoc,
  project as projectSchema,
  type IndexDoc,
  type ComputedProject,
  type IndexEntry,
  type Project,
} from '@planner/schema';
import type { Clock } from '../clock.js';
import { HttpError } from '../errors.js';
import { keys } from '../keys.js';

const RETRIES = 5;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * projects/index.json: one summary entry per project. A cache that can always be rebuilt.
 * It supplies card details and candidates only; the project file decides who may see a card.
 */
export class IndexStore {
  constructor(
    private readonly storage: Storage,
    private readonly clock: Clock,
    /** Supplies a project's calculated summary when the whole index is rebuilt. */
    private readonly summarize: (p: Project) => Promise<ComputedProject | null> = async () => null,
  ) {}

  entryFor(p: Project, c: ComputedProject | null = null): IndexEntry {
    return {
      id: p.id,
      name: p.name,
      ownerAlias: p.ownerAlias,
      isPrivate: p.isPrivate,
      editors: p.editors,
      viewers: p.viewers,
      revision: p.revision,
      ...(c
        ? {
            percentComplete: c.percentComplete,
            health: c.health,
            healthReason: c.healthReason,
            launchForecast: c.launchForecast,
            varianceWd: c.varianceWd,
          }
        : {}),
    };
  }

  async read(): Promise<{ doc: IndexDoc | null; etag: string | null }> {
    const raw = await this.storage.get(keys.index);
    if (!raw) return { doc: null, etag: null };
    try {
      return { doc: indexDoc.parse(JSON.parse(raw.data)), etag: raw.etag };
    } catch {
      return { doc: null, etag: raw.etag }; // unreadable: a rebuild will overwrite it
    }
  }

  /** Entries for the list, rebuilding first if the index is missing, unreadable or from another day. */
  async entries(): Promise<IndexEntry[]> {
    let cur = await this.read();
    if (!cur.doc || cur.doc.asOf !== this.clock.today()) {
      await this.rebuild();
      cur = await this.read();
    }
    return cur.doc?.projects ?? [];
  }

  /** Read-modify-write with retry. A save never replaces an entry with a lower revision; repair always may. */
  async upsert(entry: IndexEntry, force: boolean): Promise<void> {
    await this.modify(
      (projects) => {
        const existing = projects.find((e) => e.id === entry.id);
        if (existing && !force && existing.revision > entry.revision) return null;
        return [...projects.filter((e) => e.id !== entry.id), entry];
      },
      () => this.rebuild(),
    );
  }

  async remove(id: string): Promise<void> {
    await this.modify(
      (projects) => projects.filter((e) => e.id !== id),
      async () => undefined,
    );
  }

  /** Makes the entry for this project match its file, if it doesn't already. */
  async repairEntry(p: Project): Promise<void> {
    const mine = this.entryFor(p);
    const existing = (await this.read()).doc?.projects.find((e) => e.id === p.id);
    if (!existing || JSON.stringify(existing) !== JSON.stringify({ ...existing, ...mine })) {
      await this.upsert({ ...existing, ...mine }, true);
    }
  }

  async rebuild(): Promise<void> {
    for (let attempt = 0; attempt < RETRIES; attempt += 1) {
      const current = await this.storage.get(keys.index);
      const entries: IndexEntry[] = [];
      for (const key of await this.storage.list('projects/')) {
        if (key === keys.index || !key.endsWith('.json')) continue;
        const doc = await this.storage.get(key);
        const parsed = doc ? projectSchema.safeParse(JSON.parse(doc.data)) : null;
        if (parsed?.success && !parsed.data.deletedAt) {
          const summary = await this.summarize(parsed.data).catch(() => null);
          entries.push(this.entryFor(parsed.data, summary));
        }
      }
      const next: IndexDoc = {
        schemaVersion: SCHEMA_VERSION,
        asOf: this.clock.today(),
        projects: entries,
      };
      try {
        await this.storage.put(
          keys.index,
          JSON.stringify(next, null, 2),
          current ? { ifMatch: current.etag } : { ifNoneMatch: '*' },
        );
        return;
      } catch (e) {
        if (!(e instanceof ConflictError)) throw e;
        await sleep(Math.random() * 20);
      }
    }
    throw new HttpError(503, 'The project list is busy; try again');
  }

  private async modify(
    change: (projects: IndexEntry[]) => IndexEntry[] | null,
    whenMissing: () => Promise<void>,
  ): Promise<void> {
    for (let attempt = 0; attempt < RETRIES; attempt += 1) {
      const cur = await this.read();
      if (!cur.doc || !cur.etag) return whenMissing();
      const projects = change(cur.doc.projects);
      if (projects === null) return;
      try {
        await this.storage.put(keys.index, JSON.stringify({ ...cur.doc, projects }, null, 2), {
          ifMatch: cur.etag,
        });
        return;
      } catch (e) {
        if (!(e instanceof ConflictError)) throw e;
        await sleep(Math.random() * 20);
      }
    }
    throw new Error('The project list is busy');
  }
}
