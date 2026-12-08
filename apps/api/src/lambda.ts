import { buildApp } from './app.js';
import { lambdaHost } from './host/lambda.js';

// Entry point for the `aws-lambda` host. Config comes from PLANNER_CONFIG (a file in the bundle)
// and secrets from environment variables, as everywhere else.
const { api } = await buildApp();
export const handler = lambdaHost(api);
