import {
  createProjectInput,
  project,
  projectCard,
  sharingInput,
  type CreateProjectInput,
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
  return { project: z.object({ project }).parse(res.data).project, etag: etagOf(res.headers.etag) };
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
