import { ConflictError, type Storage } from '@planner/adapters';
import { canRestoreOrReindex, type Actor } from '@planner/permissions';
import {
  alias,
  defaultSettings,
  project as projectSchema,
  settingsDoc,
  SCHEMA_VERSION,
  type SettingsDoc,
} from '@planner/schema';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import { keys } from '../keys.js';
import { ignoreFailure } from './projectBase.js';
import type { ProjectService } from './projects.js';

export const settingsInput = z.object({
  admins: z.array(alias),
  health: z.object({ redAfterWorkingDays: z.number().int().min(0).max(60) }),
});

export interface TrashEntry {
  id: string;
  name: string;
  ownerAlias: string;
  deletedAt: string;
  deletedBy: string;
}

const adminsOnly = (actor: Actor) => {
  if (!canRestoreOrReindex(actor)) throw new HttpError(403, 'Admins only');
};

/** What only planner admins can do: settings (extra admins, health rule), trash, and the index. */
export class AdminService {
  constructor(
    private readonly storage: Storage,
    private readonly projects: ProjectService,
  ) {}

  async settings(): Promise<{ settings: SettingsDoc; etag: string | null }> {
    const doc = await this.storage.get(keys.settings);
    const parsed = doc ? settingsDoc.safeParse(JSON.parse(doc.data)) : null;
    return parsed?.success
      ? { settings: parsed.data, etag: doc!.etag }
      : { settings: defaultSettings(), etag: doc?.etag ?? null };
  }

  async getSettings(actor: Actor) {
    adminsOnly(actor);
    return this.settings();
  }

  async saveSettings(actor: Actor, raw: unknown, ifMatch: string | undefined) {
    adminsOnly(actor);
    const input = settingsInput.parse(raw);
    const { etag } = await this.settings();
    if ((etag ?? undefined) !== ifMatch && !(etag === null && ifMatch === undefined))
      throw new HttpError(409, 'Someone else changed the settings');
    const next: SettingsDoc = {
      schemaVersion: SCHEMA_VERSION,
      admins: [...new Set(input.admins)],
      health: input.health,
    };
    try {
      const saved = await this.storage.put(
        keys.settings,
        JSON.stringify(next, null, 2),
        etag ? { ifMatch: etag } : { ifNoneMatch: '*' },
      );
      // The health rule changed, so every project's results are out of date. Best effort.
      await ignoreFailure(() => this.projects.recalculate('all'));
      return { settings: next, etag: saved.etag };
    } catch (e) {
      if (e instanceof ConflictError) throw new HttpError(409, 'Someone else changed the settings');
      throw e;
    }
  }

  async listTrash(actor: Actor): Promise<TrashEntry[]> {
    adminsOnly(actor);
    const out: TrashEntry[] = [];
    for (const key of await this.storage.list('trash/')) {
      const doc = await this.storage.get(key);
      const parsed = doc ? projectSchema.safeParse(JSON.parse(doc.data)) : null;
      if (!parsed?.success) continue;
      const p = parsed.data;
      out.push({
        id: p.id,
        name: p.name,
        ownerAlias: p.ownerAlias,
        deletedAt: p.deletedAt ?? p.lastChange.at,
        deletedBy: p.lastChange.by,
      });
    }
    return out.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
  }

  async restore(actor: Actor, id: string): Promise<void> {
    adminsOnly(actor);
    await this.projects.restoreFromTrash(actor, id);
  }

  async rebuildIndex(actor: Actor): Promise<void> {
    adminsOnly(actor);
    await this.projects.rebuildIndex();
  }
}
