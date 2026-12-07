import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { userInfo } from 'node:os';
import { runImport } from '../apps/api/src/portability/commands.js';
import { parseArgs, portabilityDeps } from './cli.js';

const args = parseArgs(process.argv.slice(2));
const file = args.positional[0];
if (!file) {
  console.error(
    'Usage: npm run import <file> [--force] [--drain-seconds <n>]\n       npm run import -- --share <file> --as <alias>',
  );
  process.exit(2);
}
const { deps, drainSeconds } = await portabilityDeps(args.values.config?.[0]);
try {
  await runImport(deps, {
    file,
    data: readFileSync(file),
    share: args.flags.has('share'),
    ...(args.values.as?.[0] ? { asAlias: args.values.as[0] } : {}),
    force: args.flags.has('force'),
    drainSeconds: args.values['drain-seconds']?.[0]
      ? Number(args.values['drain-seconds'][0])
      : drainSeconds,
    sleep: (ms) => sleep(ms),
    who: userInfo().username,
  });
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
