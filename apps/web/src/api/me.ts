import { z } from 'zod';
import { http } from './client';

const me = z.object({
  alias: z.string(),
  name: z.string(),
  email: z.string(),
  isAdmin: z.boolean(),
});
export type Me = z.infer<typeof me>;

export async function getMe(): Promise<Me> {
  return me.parse((await http.get('/me')).data);
}
