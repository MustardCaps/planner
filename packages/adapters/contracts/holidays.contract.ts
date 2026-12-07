import { describe, expect, it } from 'vitest';
import type { HolidayProvider } from '../src/holidays/types.js';

/** Every holiday provider (built in or a company plug-in) must pass this suite. */
export function holidaysContract(name: string, make: () => HolidayProvider): void {
  describe(`holidays contract: ${name}`, () => {
    const years = [2024, 2025, 2026, 2027, 2028, 2030];

    it('returns well-formed holidays that fall in the year asked for', async () => {
      const provider = make();
      for (const year of years) {
        for (const h of await provider.holidaysForYear(year)) {
          expect(h.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
          expect(h.date.startsWith(`${year}-`)).toBe(true);
          expect(h.name.length).toBeGreaterThan(0);
        }
      }
    });

    it('is sorted, with one entry per date', async () => {
      const provider = make();
      for (const year of years) {
        const dates = (await provider.holidaysForYear(year)).map((h) => h.date);
        expect(dates).toEqual([...new Set(dates)].sort());
      }
    });

    it('gives the same answer every time', async () => {
      const provider = make();
      expect(await provider.holidaysForYear(2026)).toEqual(await provider.holidaysForYear(2026));
    });
  });
}
