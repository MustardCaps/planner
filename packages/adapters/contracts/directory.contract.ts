import { describe, expect, it } from 'vitest';
import type { DirectoryProvider } from '../src/directory/types.js';

/** Every directory provider (built in or a company plug-in) must pass this suite. */
export function directoryContract(
  name: string,
  make: () => DirectoryProvider,
  /** For a searchable provider: a person it knows. */
  known?: { alias: string; query: string },
): void {
  describe(`directory contract: ${name}`, () => {
    it('never throws, whatever it is asked', async () => {
      const d = make();
      for (const q of ['', ' ', 'zzzz-nobody', '%', '"; drop', 'x'.repeat(2000)]) {
        expect(Array.isArray(await d.search(q))).toBe(true);
      }
      expect(await d.get('nobody-at-all')).toBeNull();
    });

    it('returns people with the full shape', async () => {
      const d = make();
      if (!known) return expect(await d.search('anything')).toEqual([]); // manual
      const found = await d.search(known.query);
      expect(found.length).toBeGreaterThan(0);
      for (const p of found) {
        expect(typeof p.alias).toBe('string');
        expect(typeof p.name).toBe('string');
        expect(typeof p.email).toBe('string');
      }
      expect((await d.get(known.alias))?.alias).toBe(known.alias);
    });

    it('says whether it can search, consistently', () => {
      expect(make().searchable).toBe(known !== undefined);
    });
  });
}
