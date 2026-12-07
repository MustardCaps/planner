import { beforeEach, describe, expect, it } from 'vitest';
import { ConflictError, type Storage } from '../src/storage/types.js';

/** Every storage adapter (built in or a company plug-in) must pass this suite. */
export function storageContract(name: string, make: () => Promise<Storage> | Storage): void {
  describe(`storage contract: ${name}`, () => {
    let s: Storage;
    beforeEach(async () => {
      s = await make();
    });

    it('returns null for a missing key', async () => {
      expect(await s.get('nope.json')).toBeNull();
    });

    it('round-trips a document with a stable etag', async () => {
      const { etag } = await s.put('a/b.json', '{"x":1}');
      const got = await s.get('a/b.json');
      expect(got).toEqual({ data: '{"x":1}', etag });
    });

    it('changes the etag when the content changes', async () => {
      const first = await s.put('k', 'one');
      const second = await s.put('k', 'two');
      expect(second.etag).not.toBe(first.etag);
    });

    it('accepts a put with the current etag and rejects a stale one', async () => {
      const { etag } = await s.put('k', 'one');
      await s.put('k', 'two', { ifMatch: etag });
      await expect(s.put('k', 'three', { ifMatch: etag })).rejects.toBeInstanceOf(ConflictError);
      expect((await s.get('k'))?.data).toBe('two');
    });

    it('rejects ifMatch on a missing key', async () => {
      await expect(s.put('missing', 'x', { ifMatch: 'abc' })).rejects.toBeInstanceOf(ConflictError);
    });

    it('ifNoneMatch "*" fails when the key exists', async () => {
      await s.put('k', 'one', { ifNoneMatch: '*' });
      await expect(s.put('k', 'two', { ifNoneMatch: '*' })).rejects.toBeInstanceOf(ConflictError);
      expect((await s.get('k'))?.data).toBe('one');
    });

    it('lets exactly one of N racing writers win', async () => {
      const { etag } = await s.put('race', 'start');
      const results = await Promise.allSettled(
        Array.from({ length: 10 }, (_, i) => s.put('race', `writer-${i}`, { ifMatch: etag })),
      );
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      for (const r of results) {
        if (r.status === 'rejected') expect(r.reason).toBeInstanceOf(ConflictError);
      }
    });

    it('lets exactly one of N racing creators win with ifNoneMatch', async () => {
      const results = await Promise.allSettled(
        Array.from({ length: 10 }, (_, i) => s.put('new', `c-${i}`, { ifNoneMatch: '*' })),
      );
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    });

    it('appends whole lines, even concurrently', async () => {
      await Promise.all(Array.from({ length: 20 }, (_, i) => s.append('log.jsonl', `{"n":${i}}`)));
      const lines = (await s.get('log.jsonl'))!.data.split('\n').filter(Boolean);
      expect(lines).toHaveLength(20);
      for (const l of lines) expect(() => JSON.parse(l)).not.toThrow();
    });

    it('lists keys by prefix', async () => {
      await s.put('projects/a.json', '1');
      await s.put('projects/b.json', '2');
      await s.put('team/people.json', '3');
      expect(await s.list('projects/')).toEqual(['projects/a.json', 'projects/b.json']);
    });

    it('moves a document', async () => {
      await s.put('projects/a.json', 'doc');
      await s.move('projects/a.json', 'trash/a.json');
      expect(await s.get('projects/a.json')).toBeNull();
      expect((await s.get('trash/a.json'))?.data).toBe('doc');
    });

    it('deletes a document and ignores a missing one', async () => {
      await s.put('k', 'v');
      await s.delete('k');
      await s.delete('k');
      expect(await s.get('k')).toBeNull();
    });
  });
}
