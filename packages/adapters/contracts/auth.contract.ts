import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AuthAdapter } from '../src/auth/types.js';

export interface AuthHarness {
  adapter: AuthAdapter;
  /** Headers for a valid sign-in, and the alias that should come back. */
  valid(): Promise<{ headers: Record<string, string>; alias: string }>;
  /** Several kinds of bad credentials. */
  invalid(): Promise<Record<string, string>[]>;
  close?(): Promise<void>;
}

/** Every auth adapter (built in or a company plug-in) must pass this suite. */
export function authContract(name: string, make: () => Promise<AuthHarness>): void {
  describe(`auth contract: ${name}`, () => {
    let h: AuthHarness;
    beforeAll(async () => {
      h = await make();
    });
    afterAll(async () => {
      await h.close?.();
    });

    it('returns the user for valid credentials, with the full shape', async () => {
      const { headers, alias } = await h.valid();
      const user = await h.adapter.getUser(headers);
      expect(user?.alias).toBe(alias);
      expect(typeof user?.name).toBe('string');
      expect(typeof user?.email).toBe('string');
      expect(Array.isArray(user?.groups)).toBe(true);
    });

    it('returns null when there are no credentials', async () => {
      expect(await h.adapter.getUser({})).toBeNull();
    });

    it('returns null for every kind of bad credential, and never throws', async () => {
      for (const headers of await h.invalid()) expect(await h.adapter.getUser(headers)).toBeNull();
    });

    it('returns null for garbage', async () => {
      for (const authorization of [
        '',
        'Bearer',
        'Bearer ',
        'Basic Zm9vOmJhcg==',
        'Bearer a.b.c',
        'Bearer ' + 'x'.repeat(5000),
      ]) {
        expect(await h.adapter.getUser({ authorization })).toBeNull();
      }
    });
  });
}
