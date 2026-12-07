import { settingsDoc } from '@planner/schema';
import { z } from 'zod';
import { http } from './client';

const settingsResponse = z.object({
  settings: settingsDoc,
  etag: z.string().nullable(),
});
const trashEntry = z.object({
  id: z.string(),
  name: z.string(),
  ownerAlias: z.string(),
  deletedAt: z.string(),
  deletedBy: z.string(),
});
export type TrashEntry = z.infer<typeof trashEntry>;

export interface AdminSettings {
  settings: z.infer<typeof settingsDoc>;
  etag: string | null;
  /** Aliases the config file makes admins; they can't be removed here. */
  configAdmins: string[];
}

export async function getAdminSettings(): Promise<AdminSettings> {
  const res = await http.get('/admin/settings');
  const body = settingsResponse
    .extend({ config: z.object({ admins: z.object({ aliases: z.array(z.string()) }) }) })
    .parse(res.data);
  return { settings: body.settings, etag: body.etag, configAdmins: body.config.admins.aliases };
}

export async function saveAdminSettings(
  input: { admins: string[]; redAfterWorkingDays: number },
  etag: string | null,
) {
  const res = await http.put(
    '/admin/settings',
    { admins: input.admins, health: { redAfterWorkingDays: input.redAfterWorkingDays } },
    etag ? { headers: { 'If-Match': `"${etag}"` } } : {},
  );
  return settingsResponse.parse(res.data);
}

export async function listTrash(): Promise<TrashEntry[]> {
  const res = await http.get('/admin/trash');
  return z.object({ trash: z.array(trashEntry) }).parse(res.data).trash;
}

export async function restoreProject(id: string): Promise<void> {
  await http.post(`/admin/trash/${id}/restore`);
}

export async function rebuildIndex(): Promise<void> {
  await http.post('/admin/reindex');
}
