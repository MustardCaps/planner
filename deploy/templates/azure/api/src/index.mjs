// The function app: registers the planner's API under /api/*. ci/deploy.yml copies the core's
// built API (apps/api/dist) and the config next to this file before publishing.
import { app } from '@azure/functions';
import { createHandler } from '../dist/azure.js';

const handler = await createHandler();

app.http('api', {
  route: 'api/{*rest}',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  authLevel: 'anonymous', // the planner signs callers in itself (OIDC); see docs/deploying.md
  handler,
});
