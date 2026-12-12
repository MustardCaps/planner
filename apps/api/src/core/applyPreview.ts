import { ConflictError, type Storage } from '@planner/adapters';
import type { Actor } from '@planner/permissions';
import {
  previewDoc,
  type ApplyResult,
  type MutationOutcome,
  type PreviewDoc,
} from '@planner/schema';
import { Temporal } from '@planner/schema';
import type { Clock } from '../clock.js';
import { HttpError } from '../errors.js';
import { keys } from '../keys.js';
import type { MutationService } from './mutations.js';

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/**
 * What the person saw: the summary, the field changes and the dates. New items get a fresh random
 * id on every run, so ids that are new are not a difference.
 */
function visible({ summary, changes, moved, warnings }: MutationOutcome): string {
  const dates = moved.map((d) => [d.projectId, d.kind, d.code, d.name, d.field, d.from, d.to]);
  return JSON.stringify([summary, changes, dates, warnings]).replace(UUID, '#');
}

/**
 * The Apply button. It runs the stored mutation, never anything the client sends, and only if the
 * person would still see exactly what they approved. Otherwise it offers a new preview.
 */
export async function applyPreview(
  { storage, clock, mutations }: { storage: Storage; clock: Clock; mutations: MutationService },
  actor: Actor,
  id: string,
): Promise<ApplyResult> {
  const gone = () => new HttpError(404, 'That proposed change no longer exists. Ask again.');
  if (!/^[0-9a-f-]+$/i.test(id)) throw gone();
  const stored = await storage.get(keys.preview(id));
  if (!stored) throw gone();
  const doc: PreviewDoc = previewDoc.parse(JSON.parse(stored.data));
  if (doc.user !== actor.alias) throw gone();
  const used: ApplyResult = { applied: false, reason: 'It was already applied.', preview: null };
  if (doc.appliedAt) return used;

  const again = async (reason: string): Promise<ApplyResult> => {
    try {
      const next = await mutations.preview(actor, doc.mutation);
      return {
        applied: false,
        reason,
        preview: { id: next.id, expiresAt: next.expiresAt, outcome: next.outcome },
      };
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
      return { applied: false, reason: `${reason} ${e.message}`, preview: null };
    }
  };

  const now = clock.now();
  if (Temporal.Instant.compare(doc.expiresAt, now) < 0)
    return again('That proposal is more than 15 minutes old.');

  let current;
  try {
    current = await mutations.build(actor, doc.mutation);
  } catch (e) {
    if (!(e instanceof HttpError)) throw e;
    return { applied: false, reason: e.message, preview: null };
  }
  if (JSON.stringify(current.target) !== JSON.stringify(doc.target))
    return again('Someone changed it since you were shown this.');
  if (visible(current.outcome) !== visible(doc.outcome))
    return again('The result would now be different from what you were shown.');

  try {
    // Taking the preview is a conditional write, so two clicks can't both apply it.
    await storage.put(keys.preview(id), JSON.stringify({ ...doc, appliedAt: now }, null, 2), {
      ifMatch: stored.etag,
    });
  } catch (e) {
    if (e instanceof ConflictError) return used;
    throw e;
  }
  try {
    return {
      applied: true,
      outcome: await mutations.apply(actor, doc.mutation, 'chatbot', doc.target),
    };
  } catch (e) {
    if (e instanceof ConflictError) return again('Someone changed it just now.');
    if (e instanceof HttpError) return { applied: false, reason: e.message, preview: null };
    throw e;
  }
}
