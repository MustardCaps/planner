import { describe, expect, it } from 'vitest';
import { findHits, parseDenylist } from './check-generic.js';

describe('check-generic', () => {
  it('ignores comments and blank lines in the denylist', () => {
    expect(parseDenylist('# my list\n\nAcme Corp\n  intranet.example  \n')).toEqual([
      'Acme Corp',
      'intranet.example',
    ]);
  });

  it('finds denylisted strings case-insensitively, with file and line', () => {
    const hits = findHits(
      [
        { path: 'a.ts', content: 'ok\nvisit ACME CORP today' },
        { path: 'b.ts', content: 'clean' },
      ],
      ['Acme Corp'],
    );
    expect(hits).toEqual([{ file: 'a.ts', line: 2, term: 'Acme Corp' }]);
  });

  it('finds nothing when the text is generic', () => {
    expect(findHits([{ path: 'a.ts', content: 'Example Co' }], ['Acme Corp'])).toEqual([]);
  });
});
