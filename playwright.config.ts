import { defineConfig } from '@playwright/test';

const DEV = { port: 8788, config: 'tests/e2e/planner.e2e.config.json' };
const SSO = { port: 8789, config: 'tests/sso/planner.sso.config.json', idpPort: 8090 };

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { trace: 'retain-on-failure' },
  projects: [
    {
      name: 'dev-sign-in',
      testMatch: /(projects|calendar|workplan|baselines|resources|admin|chat)\.spec\.ts/,
      use: { baseURL: `http://localhost:${DEV.port}` },
    },
    { name: 'sso', testMatch: /sso\.spec\.ts/, use: { baseURL: `http://localhost:${SSO.port}` } },
  ],
  webServer: [
    {
      // Stands in for Claude's API, so the chatbot runs without a key.
      command: 'npx tsx tests/e2e/fake-claude.ts',
      url: 'http://localhost:8091',
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      // A fresh data folder every run, seeded with the invented demo people.
      command: `rm -rf .e2e-data && PLANNER_CONFIG=${DEV.config} npx tsx scripts/seed.ts && PLANNER_CONFIG=${DEV.config} node apps/api/dist/main.js`,
      env: { ANTHROPIC_API_KEY: 'not-a-real-key' },
      url: `http://localhost:${DEV.port}/api/config/public`,
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      // The mock identity provider, and the app configured to use it.
      command: 'npx tsx scripts/dev-sso.ts',
      url: `http://localhost:${SSO.idpPort}/.well-known/openid-configuration`,
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: `rm -rf .sso-data && PLANNER_CONFIG=${SSO.config} PORT=${SSO.port} node apps/api/dist/main.js`,
      url: `http://localhost:${SSO.port}/api/config/public`,
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
