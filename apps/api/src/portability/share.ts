import { randomUUID } from 'node:crypto';
import { ConflictError, type Storage } from '@planner/adapters';
import {
  calendarDoc,
  peopleDoc,
  project as projectSchema,
  SCHEMA_VERSION,
  type Project,
} from '@planner/schema';
import { z } from 'zod';
import { HistoryStore } from '../core/historyStore.js';
import { keys } from '../keys.js';
import { ArchiveError } from './validate.js';
import { readZip, writeZip, type ZipEntry } from './zip.js';

export const SHARE_FORMAT = 'planner-share';
const MANIFEST = 'planner-share.json';

const shareManifest = z.object({
  format: z.literal(SHARE_FORMAT),
  version: z.literal(1),
  createdAt: z.string(),
  projects: z.array(z.string()),
});
/** People as a share holds them: a name and an alias, never an email. */
const sharedPeople = z.array(z.object({ alias: z.string(), name: z.string() }));
/** Time off as a share holds it: only the dates, which is all a forecast needs. */
const sharedTimeOff = z.array(
  z.object({
    alias: z.string(),
    from: z.string(),
    to: z.string(),
    countsAsUnavailable: z.boolean(),
  }),
);

const read = async <T>(storage: Storage, key: string, schema: z.ZodType<T>): Promise<T | null> => {
  const doc = await storage.get(key);
  return doc ? schema.parse(JSON.parse(doc.data)) : null;
};

/**
 * A shareable export of chosen projects. It leaves out emails, time-off types and notes, History,
 * trash and settings, and who a project was shared with, so it can move a plan between instances.
 */
export async function createShare(
  storage: Storage,
  ids: readonly string[],
  createdAt: string,
): Promise<Buffer> {
  const projects: Project[] = [];
  for (const id of ids) {
    const p = await read(storage, keys.project(id), projectSchema);
    if (!p || p.deletedAt) throw new Error(`No project with id ${id}`);
    projects.push({ ...p, editors: [], viewers: [] });
  }
  const aliases = new Set(projects.flatMap((p) => p.members.map((m) => m.alias)));
  const people = (await read(storage, keys.people, peopleDoc))?.people ?? [];
  const calendar = await read(storage, keys.calendar, calendarDoc);
  const entries: ZipEntry[] = [
    {
      name: MANIFEST,
      data: Buffer.from(
        JSON.stringify({
          format: SHARE_FORMAT,
          version: 1,
          createdAt,
          projects: projects.map((p) => p.id),
        }),
      ),
    },
    {
      name: 'people.json',
      data: Buffer.from(
        JSON.stringify(
          people.filter((p) => aliases.has(p.alias)).map(({ alias, name }) => ({ alias, name })),
        ),
      ),
    },
    {
      name: 'time-off.json',
      data: Buffer.from(
        JSON.stringify(
          (calendar?.timeOff ?? [])
            .filter((t) => aliases.has(t.alias))
            .map(({ alias, from, to, countsAsUnavailable }) => ({
              alias,
              from,
              to,
              countsAsUnavailable,
            })),
        ),
      ),
    },
    ...projects.map((p) => ({
      name: `projects/${p.id}.json`,
      data: Buffer.from(JSON.stringify(p, null, 2)),
    })),
  ];
  return writeZip(entries);
}

export interface ShareImportOptions {
  storage: Storage;
  archive: Buffer;
  /** The person running the import: they own every project it adds. */
  asAlias: string;
  now: () => string;
}

/** Adds the projects as new ones (new ids, nothing overwritten), plus any people they need. */
export async function importShare(o: ShareImportOptions): Promise<Project[]> {
  const files = new Map(
    readZip(o.archive).map((e) => [e.name, JSON.parse(e.data.toString('utf8'))]),
  );
  const manifest = shareManifest.safeParse(files.get(MANIFEST));
  if (!manifest.success)
    throw new ArchiveError(['planner-share.json is missing or invalid: not a shareable export']);
  const people = sharedPeople.parse(files.get('people.json') ?? []);
  const timeOff = sharedTimeOff.parse(files.get('time-off.json') ?? []);
  const incoming = manifest.data.projects.map((id) => {
    const p = projectSchema.safeParse(files.get(`projects/${id}.json`));
    if (!p.success) throw new ArchiveError([`projects/${id}.json is missing or invalid`]);
    return p.data;
  });

  await addPeople(o.storage, people);
  await addTimeOff(o.storage, timeOff);

  const history = new HistoryStore(o.storage);
  const added: Project[] = [];
  for (const p of incoming) {
    const at = o.now();
    const fresh: Project = {
      ...p,
      id: randomUUID(),
      revision: 1,
      ownerAlias: o.asAlias,
      editors: [],
      viewers: [],
      deletedAt: null,
      lastChange: {
        revision: 1,
        by: o.asAlias,
        at,
        via: 'import',
        changes: [{ path: '', old: null, new: 'imported' }],
      },
    };
    await o.storage.put(keys.project(fresh.id), JSON.stringify(fresh, null, 2), {
      ifNoneMatch: '*',
    });
    await history.append(fresh);
    added.push(fresh);
  }
  return added;
}

async function addPeople(storage: Storage, incoming: z.infer<typeof sharedPeople>) {
  const doc = await storage.get(keys.people);
  const current = doc
    ? peopleDoc.parse(JSON.parse(doc.data))
    : { schemaVersion: SCHEMA_VERSION as 1, people: [] };
  const have = new Set(current.people.map((p) => p.alias));
  const missing = incoming.filter((p) => !have.has(p.alias)).map((p) => ({ ...p, email: '' }));
  if (missing.length === 0) return;
  const next = { ...current, people: [...current.people, ...missing] };
  await storage.put(
    keys.people,
    JSON.stringify(next, null, 2),
    doc ? { ifMatch: doc.etag } : { ifNoneMatch: '*' },
  );
}

async function addTimeOff(storage: Storage, incoming: z.infer<typeof sharedTimeOff>) {
  if (incoming.length === 0) return;
  const doc = await storage.get(keys.calendar);
  const current = doc
    ? calendarDoc.parse(JSON.parse(doc.data))
    : { schemaVersion: SCHEMA_VERSION as 1, timeOff: [], extraHolidays: [], blockedWindows: [] };
  const same = (a: { alias: string; from: string; to: string }, b: typeof a) =>
    a.alias === b.alias && a.from === b.from && a.to === b.to;
  const fresh = incoming
    .filter((t) => !current.timeOff.some((x) => same(x, t)))
    .map((t) => ({ ...t, id: randomUUID(), type: 'Other' as const, note: '' }));
  if (fresh.length === 0) return;
  try {
    await storage.put(
      keys.calendar,
      JSON.stringify({ ...current, timeOff: [...current.timeOff, ...fresh] }, null, 2),
      doc ? { ifMatch: doc.etag } : { ifNoneMatch: '*' },
    );
  } catch (e) {
    if (e instanceof ConflictError)
      throw new Error('The calendar changed during the import; run it again');
    throw e;
  }
}
