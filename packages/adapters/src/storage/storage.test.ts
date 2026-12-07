import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { storageContract } from '../../contracts/storage.contract.js';
import { FsStorage } from './fs.js';
import { MemoryStorage } from './memory.js';

storageContract('memory', () => new MemoryStorage());

const dirs: string[] = [];
storageContract('fs', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'planner-fs-'));
  dirs.push(dir);
  return new FsStorage(dir);
});
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

describe('memory fault injection', () => {
  it('fails exactly the Nth write and leaves earlier ones in place', async () => {
    const s = new MemoryStorage();
    s.failNthWrite(2);
    await s.put('a', '1');
    await expect(s.put('b', '2')).rejects.toThrow('Injected');
    await s.put('c', '3');
    expect(await s.get('b')).toBeNull();
    expect((await s.get('c'))?.data).toBe('3');
  });
});

describe('fs storage', () => {
  it('rejects keys that escape the directory', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'planner-fs-'));
    dirs.push(dir);
    await expect(new FsStorage(dir).get('../outside')).rejects.toThrow('Invalid key');
  });
});
