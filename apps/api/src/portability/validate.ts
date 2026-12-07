import {
  calendarDoc,
  historyLine,
  indexDoc,
  peopleDoc,
  project as projectSchema,
  settingsDoc,
  SCHEMA_VERSION,
  type Project,
} from '@planner/schema';
import { z } from 'zod';
import { keys } from '../keys.js';
import { BACKUP_FORMAT, inBackup, MANIFEST } from './backup.js';
import type { ZipEntry } from './zip.js';

export class ArchiveError extends Error {
  constructor(public readonly problems: string[]) {
    super(`This backup can't be restored:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  }
}

const manifestSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(1),
  createdAt: z.string(),
  keys: z.array(z.string()),
});

export interface Archive {
  createdAt: string;
  /** Storage key → document text. */
  docs: Map<string, string>;
}

const PROJECT = /^projects\/([^/]+)\.json$/;
const TRASH = /^trash\/([^/]+)\.json$/;
const HISTORY = /^history\/([^/]+)\/\d{4}-\d{2}\.jsonl$/;

/** Parses JSON, and checks a document's schema version is one this app understands. */
function parseDoc(key: string, text: string, problems: string[]): unknown {
  try {
    const value: unknown = JSON.parse(text);
    const version = (value as { schemaVersion?: unknown } | null)?.schemaVersion;
    if (typeof version === 'number' && version > SCHEMA_VERSION)
      problems.push(`${key}: written by a newer version (schemaVersion ${version})`);
    return value;
  } catch {
    problems.push(`${key}: not valid JSON`);
    return null;
  }
}

function check<T>(key: string, schema: z.ZodType<T>, value: unknown, problems: string[]): T | null {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  const first = r.error.issues[0];
  problems.push(`${key}: ${first?.path.join('.') || '(root)'} ${first?.message ?? 'is invalid'}`);
  return null;
}

/**
 * Validates a whole backup before anything is written: the manifest, every document against its
 * schema, and the references between documents. Throws one error naming every problem.
 */
export function validateBackup(entries: readonly ZipEntry[]): Archive {
  const problems: string[] = [];
  const files = new Map(entries.map((e) => [e.name, e.data.toString('utf8')]));
  const manifestText = files.get(MANIFEST);
  if (!manifestText) throw new ArchiveError(['planner-backup.json is missing: not a backup']);
  const manifest = check(
    MANIFEST,
    manifestSchema,
    parseDoc(MANIFEST, manifestText, problems),
    problems,
  );
  if (!manifest) throw new ArchiveError(problems);
  files.delete(MANIFEST);

  const listed = new Set(manifest.keys);
  for (const key of listed) if (!files.has(key)) problems.push(`${key}: listed but missing`);
  for (const key of files.keys()) {
    if (!listed.has(key)) problems.push(`${key}: in the archive but not listed`);
    if (!inBackup(key) || key.includes('..')) problems.push(`${key}: not a document of this app`);
  }
  if (problems.length > 0) throw new ArchiveError(problems);

  const projectIds = new Set<string>();
  const projects: Project[] = [];
  const historyOf: [key: string, id: string, text: string][] = [];
  let people: ReturnType<typeof peopleDoc.parse> | null = null;
  let calendar: ReturnType<typeof calendarDoc.parse> | null = null;

  for (const [key, text] of files) {
    const id = PROJECT.exec(key)?.[1] ?? TRASH.exec(key)?.[1];
    if (key === keys.index) {
      check(key, indexDoc, parseDoc(key, text, problems), problems);
    } else if (id) {
      const p = check(key, projectSchema, parseDoc(key, text, problems), problems);
      if (p && p.id !== id) problems.push(`${key}: holds project ${p.id}`);
      if (p) {
        projectIds.add(p.id);
        projects.push(p);
      }
    } else if (HISTORY.test(key)) {
      historyOf.push([key, HISTORY.exec(key)![1]!, text]);
    } else if (key === keys.people) {
      people = check(key, peopleDoc, parseDoc(key, text, problems), problems);
    } else if (key === keys.calendar) {
      calendar = check(key, calendarDoc, parseDoc(key, text, problems), problems);
    } else if (key === keys.settings) {
      check(key, settingsDoc, parseDoc(key, text, problems), problems);
    } else {
      problems.push(`${key}: not a document of this app`);
    }
  }

  for (const [key, id, text] of historyOf) {
    if (!projectIds.has(id))
      problems.push(`${key}: History for a project that isn't in the backup`);
    text
      .split('\n')
      .filter(Boolean)
      .forEach((line, i) => {
        let parsed: unknown;
        try {
          parsed = JSON.parse(line);
        } catch {
          problems.push(`${key}: line ${i + 1} is not valid JSON`);
          return;
        }
        const h = historyLine.safeParse(parsed);
        if (!h.success) problems.push(`${key}: line ${i + 1} is not a History entry`);
        else if (h.data.projectId !== id)
          problems.push(`${key}: line ${i + 1} is for another project`);
      });
  }

  // References between documents: who owns a project and who is away must be on the team.
  if (people) {
    const known = new Set(people.people.map((p) => p.alias));
    for (const p of projects)
      if (!known.has(p.ownerAlias))
        problems.push(`${p.name}: owner "${p.ownerAlias}" isn't in the people list`);
    for (const t of calendar?.timeOff ?? [])
      if (!known.has(t.alias))
        problems.push(
          `team/calendar.json: time off for "${t.alias}", who isn't in the people list`,
        );
  }

  if (problems.length > 0) throw new ArchiveError(problems);
  return { createdAt: manifest.createdAt, docs: files };
}
