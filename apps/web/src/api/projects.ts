import {
  PLAN_FIELDS,
  historyLine,
  computedDoc,
  createProjectInput,
  project,
  projectCard,
  sharingInput,
  type CreateProjectInput,
  type Project,
  type SharingInput,
} from '@planner/schema';
import { z } from 'zod';
import { http } from './client';

const etagOf = (header: unknown): string => String(header ?? '').replace(/"/g, '');

export async function listProjects() {
  const res = await http.get('/projects');
  return z.object({ projects: z.array(projectCard) }).parse(res.data).projects;
}

export async function getProject(id: string) {
  const res = await http.get(`/projects/${id}`);
  const body = z.object({ project, computed: computedDoc.nullable().optional() }).parse(res.data);
  return { project: body.project, computed: body.computed ?? null, etag: etagOf(res.headers.etag) };
}

/** The part of a project people edit through the Work Plan: everything the server accepts on PUT. */
export type PlanFields = Pick<Project, (typeof PLAN_FIELDS)[number]>;

export const planFieldsOf = (p: Project): PlanFields =>
  Object.fromEntries(PLAN_FIELDS.map((f) => [f, p[f]])) as PlanFields;

/** PUT /projects/:id with the ETag we loaded. A stale ETag becomes a ConflictError. */
export async function savePlan(id: string, fields: PlanFields, etag: string) {
  const res = await http.put(`/projects/${id}`, fields, { headers: { 'If-Match': `"${etag}"` } });
  const body = z.object({ project, warnings: z.array(z.string()).default([]) }).parse(res.data);
  return { project: body.project, warnings: body.warnings, etag: etagOf(res.headers.etag) };
}

export async function createProject(input: CreateProjectInput) {
  const res = await http.post('/projects', createProjectInput.parse(input));
  return z.object({ project }).parse(res.data).project;
}

export async function saveSharing(id: string, input: SharingInput, etag: string) {
  const res = await http.put(`/projects/${id}/sharing`, sharingInput.parse(input), {
    headers: { 'If-Match': `"${etag}"` },
  });
  return z.object({ project }).parse(res.data).project;
}

const saved = z.object({ project, warnings: z.array(z.string()).default([]) });
const ifMatch = (etag: string) => ({ headers: { 'If-Match': `"${etag}"` } });
const result = (res: { data: unknown; headers: { etag?: unknown } }) => ({
  project: saved.parse(res.data).project,
  etag: etagOf(res.headers.etag),
});

export async function setBaseline(id: string, label: string, etag: string) {
  return result(await http.post(`/projects/${id}/baselines`, { label }, ifMatch(etag)));
}

export async function activateBaseline(id: string, baselineId: string, etag: string) {
  return result(
    await http.post(`/projects/${id}/baselines/${baselineId}/activate`, undefined, ifMatch(etag)),
  );
}

export async function deleteBaseline(id: string, baselineId: string, etag: string) {
  return result(await http.delete(`/projects/${id}/baselines/${baselineId}`, ifMatch(etag)));
}

/** Moves the project to the trash. */
export async function deleteProject(id: string, etag: string): Promise<void> {
  await http.delete(`/projects/${id}`, ifMatch(etag));
}

export async function getHistory(id: string) {
  const res = await http.get(`/projects/${id}/history`);
  return z.object({ history: z.array(historyLine) }).parse(res.data).history;
}

/** Freezes a week's status. The server builds the snapshot from a fresh calculation. */
export async function publishWeeklyStatus(id: string, weekOf: string, etag: string) {
  return result(
    await http.post(`/projects/${id}/weekly-status/${weekOf}/publish`, undefined, ifMatch(etag)),
  );
}
