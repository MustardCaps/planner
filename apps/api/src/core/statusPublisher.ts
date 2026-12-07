import { canEditPlan } from '@planner/permissions';
import { mondayOf, statusFacts, WorkCalendar } from '@planner/scheduler';
import { statusSnapshot, type Project } from '@planner/schema';
import type { Actor } from '@planner/permissions';
import { diff } from '../diff.js';
import { HttpError } from '../errors.js';
import type { ProjectBase, Saved } from './projectBase.js';

/**
 * POST /projects/:id/weekly-status/:weekOf/publish. Freezes the week: its facts come from a fresh
 * scheduler run, never from the cache, and who and when come from the server.
 */
export async function publishStatus(
  base: ProjectBase,
  actor: Actor,
  id: string,
  weekOf: string,
  ifMatch: string | undefined,
): Promise<Saved> {
  const { project, etag } = await base.loadForWrite(actor, id, ifMatch, canEditPlan);
  if (mondayOf(weekOf) !== weekOf) throw new HttpError(400, 'A week starts on a Monday');
  const entry = project.weeklyStatus.find((w) => w.weekOf === weekOf);
  if (!entry) throw new HttpError(404, 'No draft for that week; save one first');
  if (entry.published) throw new HttpError(409, 'That week is already published');

  const ctx = await base.computed.context();
  const calc = await base.computed.calculate(project, ctx);
  const history = await base.history.read(project.id);
  const facts = statusFacts(
    project,
    calc,
    new WorkCalendar(await base.computed.calendarConfig(project, ctx)),
    weekOf,
    history,
  );
  const snapshot = statusSnapshot.parse({
    facts,
    sections: entry.sections,
    publishedBy: actor.alias,
    publishedAt: base.clock.now(),
  });
  const next: Project = {
    ...project,
    weeklyStatus: project.weeklyStatus.map((w) =>
      w.weekOf === weekOf ? { ...w, draft: false, published: true, snapshot } : w,
    ),
  };
  return base.commit(
    actor,
    project,
    etag,
    next,
    diff({ weeklyStatus: project.weeklyStatus }, { weeklyStatus: next.weeklyStatus }),
    'ui',
  );
}
