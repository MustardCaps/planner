import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { buildApp } from '../apps/api/src/app.js';
import { keys } from '../apps/api/src/keys.js';

const CONFIG = process.env.PLANNER_CONFIG ?? './planner.config.json';
if (!existsSync(CONFIG)) {
  copyFileSync('./planner.config.example.json', CONFIG);
  const cfg = JSON.parse(readFileSync(CONFIG, 'utf8'));
  cfg.admins.aliases = ['avery']; // local dev: avery is the planner admin
  writeFileSync(CONFIG, JSON.stringify(cfg, null, 2) + '\n');
  console.log(`Created ${CONFIG} from the example (git-ignored).`);
}

const { storage, api, clock } = await buildApp();

// Invented people only.
const people = [
  { alias: 'avery', name: 'Avery Lin', email: 'avery@example.test' },
  { alias: 'blake', name: 'Blake Moreno', email: 'blake@example.test' },
  { alias: 'casey', name: 'Casey Ford', email: 'casey@example.test' },
  { alias: 'dana', name: 'Dana Reyes', email: 'dana@example.test' },
];
if (!(await storage.get(keys.people))) {
  await storage.put(keys.people, JSON.stringify({ schemaVersion: 1, people }, null, 2));
}

const existing = await api.projects.list({ alias: 'avery', isAdmin: true });
if (existing.length === 0) {
  const startDate = clock.today();
  const avery = { alias: 'avery', isAdmin: true };
  const blake = { alias: 'blake', isAdmin: false };
  await api.projects.create(avery, {
    name: 'Customer Portal',
    description: 'Demo project (invented).',
    startDate,
    editors: ['blake'],
    viewers: ['casey'],
  });
  await api.projects.create(blake, {
    name: 'Internal Pilot',
    description: 'A private demo project.',
    startDate,
    isPrivate: true,
    viewers: ['dana'],
  });
}
console.log('Seeded demo people and projects into the configured storage.');
