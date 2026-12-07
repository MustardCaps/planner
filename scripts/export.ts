import { writeFileSync } from 'node:fs';
import { runExport } from '../apps/api/src/portability/commands.js';
import { parseArgs, portabilityDeps } from './cli.js';

const args = parseArgs(process.argv.slice(2));
const { deps } = await portabilityDeps(args.values.config?.[0]);
const out = await runExport(
  deps,
  args.flags.has('share') ? { projects: args.values.project ?? [] } : {},
);
const file = args.values.out?.[0] ?? out.fileName;
writeFileSync(file, out.data);
console.log(
  `Wrote ${file}${args.flags.has('share') ? '' : ' (confidential: it holds emails and notes)'}.`,
);
