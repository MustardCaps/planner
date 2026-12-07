import type { AuthUser } from '@planner/adapters';
import { HttpError } from './errors.js';

export function requireUser(user: AuthUser | null): AuthUser {
  if (!user) throw new HttpError(401, 'Sign in required');
  return user;
}
