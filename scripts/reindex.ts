import { buildApp } from '../apps/api/src/app.js';

const { api } = await buildApp();
await api.projects.rebuildIndex();
console.log('Rebuilt projects/index.json from the project files.');
