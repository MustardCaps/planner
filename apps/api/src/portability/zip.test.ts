import { describe, expect, it } from 'vitest';
import { readZip, writeZip, ZipError } from './zip.js';

describe('zip', () => {
  it('round-trips files, including empty ones and UTF-8 names', () => {
    const entries = [
      { name: 'projects/a.json', data: Buffer.from('{"a":1}'.repeat(500)) },
      { name: 'empty.txt', data: Buffer.alloc(0) },
      { name: 'café/ñ.json', data: Buffer.from('é') },
    ];
    const back = readZip(writeZip(entries));
    expect(back.map((e) => e.name)).toEqual(entries.map((e) => e.name));
    expect(back.map((e) => e.data.toString())).toEqual(entries.map((e) => e.data.toString()));
  });

  it('refuses something that is not a zip, and a damaged one', () => {
    expect(() => readZip(Buffer.from('hello'))).toThrow(ZipError);
    const zip = writeZip([{ name: 'a.txt', data: Buffer.from('hello world') }]);
    zip[40] = zip[40]! ^ 0xff; // flip a byte of the compressed data
    expect(() => readZip(zip)).toThrow();
  });
});
