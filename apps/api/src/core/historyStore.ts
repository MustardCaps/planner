import type { Storage } from '@planner/adapters';
import { historyLine, type HistoryLine, type Project } from '@planner/schema';
import { keys } from '../keys.js';

/** History is derived from the project files: appended after each save, repaired on read. */
export class HistoryStore {
  constructor(private readonly storage: Storage) {}

  private lineFor(p: Project): HistoryLine {
    const c = p.lastChange;
    return {
      projectId: p.id,
      revision: c.revision,
      by: c.by,
      at: c.at,
      via: c.via,
      changes: c.changes,
    };
  }

  async append(p: Project): Promise<void> {
    await this.storage.append(
      keys.history(p.id, p.lastChange.at.slice(0, 7)),
      JSON.stringify(this.lineFor(p)),
    );
  }

  /** If History has no entry for the stored revision, append the stored lastChange. */
  async repair(p: Project): Promise<void> {
    const doc = await this.storage.get(keys.history(p.id, p.lastChange.at.slice(0, 7)));
    const has = doc?.data
      .split('\n')
      .filter(Boolean)
      .some((l) => (JSON.parse(l) as { revision?: number }).revision === p.revision);
    if (!has) await this.append(p);
  }

  /** Every line for a project, one per revision, oldest first. */
  async read(id: string): Promise<HistoryLine[]> {
    const byRevision = new Map<number, HistoryLine>();
    for (const key of await this.storage.list(keys.historyPrefix(id))) {
      const doc = await this.storage.get(key);
      for (const line of doc?.data.split('\n').filter(Boolean) ?? []) {
        const parsed = historyLine.safeParse(JSON.parse(line));
        if (parsed.success) byRevision.set(parsed.data.revision, parsed.data); // duplicates collapse
      }
    }
    return [...byRevision.values()].sort((a, b) => a.revision - b.revision);
  }
}
