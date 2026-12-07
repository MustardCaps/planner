import { rmSync } from 'node:fs';
import { loadConfig } from '../apps/api/src/config.js';

const config = loadConfig();
if (config.storage.adapter !== 'fs')
  throw new Error('reset only works with the fs storage adapter');
rmSync(String((config.storage.options as { dir?: string }).dir ?? './data'), {
  recursive: true,
  force: true,
});
console.log('Wiped local data. Run npm run seed to load the demo data again.');
