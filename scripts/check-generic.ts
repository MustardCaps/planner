import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const DENYLIST = '.genericity-denylist';

/** Lines of the denylist: one string per line, `#` comments and blanks ignored. */
export const parseDenylist = (text: string): string[] =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));

export interface Hit {
  file: string;
  line: number;
  term: string;
}

/** Case-insensitive search of file contents for any denylisted string. */
export function findHits(files: { path: string; content: string }[], terms: string[]): Hit[] {
  const hits: Hit[] = [];
  for (const f of files) {
    f.content.split('\n').forEach((text, i) => {
      for (const term of terms)
        if (text.toLowerCase().includes(term.toLowerCase()))
          hits.push({ file: f.path, line: i + 1, term });
    });
  }
  return hits;
}

function stagedFiles(): { path: string; content: string }[] {
  const names = execFileSync(
    'git',
    ['diff', '--cached', '--name-only', '--diff-filter=ACM', '-z'],
    { encoding: 'utf8' },
  )
    .split('\0')
    .filter(Boolean);
  return names
    .filter((n) => n !== DENYLIST)
    .map((path) => ({
      path,
      content: execFileSync('git', ['show', `:${path}`], {
        encoding: 'utf8',
        maxBuffer: 50 * 1024 * 1024,
      }),
    }));
}

function main(): void {
  if (!existsSync(DENYLIST)) {
    console.log(
      `check-generic: no ${DENYLIST} on this machine, so nothing to check against (see CLAUDE.md).`,
    );
    return;
  }
  const terms = parseDenylist(readFileSync(DENYLIST, 'utf8'));
  const hits = findHits(stagedFiles(), terms);
  if (hits.length === 0) return;
  console.error('Commit blocked: company-specific text found in the core.');
  for (const h of hits) console.error(`  ${h.file}:${h.line} contains a denylisted string`); // never print the string itself
  process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
