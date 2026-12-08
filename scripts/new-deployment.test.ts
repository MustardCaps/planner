import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { parseConfig } from '../apps/api/src/config.js';
import {
  loadPlugins,
  resolveAuth,
  resolveDirectory,
  resolveHolidays,
  resolveStorage,
} from '../apps/api/src/registry.js';
import { createDeployment, DeploymentError, TEMPLATES } from './new-deployment.js';

const repo = path.resolve(import.meta.dirname, '..');
const roots: string[] = [];
function scratchRepo(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'planner-deploy-'));
  roots.push(root);
  cpSync(path.join(repo, 'deploy', 'templates'), path.join(root, 'deploy', 'templates'), {
    recursive: true,
  });
  return root;
}
afterEach(() => roots.splice(0).forEach((r) => rmSync(r, { recursive: true, force: true })));

describe.each(TEMPLATES)('the %s template', (template) => {
  it('creates the folders the spec asks for, with the company filled in', () => {
    const root = scratchRepo();
    const { dir, files } = createDeployment({ company: 'acme-corp', template, root });
    for (const f of [
      'planner.config.json',
      'README.md',
      'ci/deploy.yml',
      'ci/backup.yml',
      'plugins/README.md',
    ])
      expect(files).toContain(f);
    expect(files.some((f) => f.startsWith('infra/'))).toBe(true);
    for (const f of files) {
      const text = readFileSync(path.join(dir, f), 'utf8');
      expect(text, f).not.toMatch(/\{\{(company|Company|companyCompact)\}\}/);
    }
    expect(readFileSync(path.join(dir, 'README.md'), 'utf8')).toContain('Acme Corp');
  });

  it('produces a config the app accepts, whose adapters all exist', async () => {
    const root = scratchRepo();
    const { dir } = createDeployment({ company: 'acme-corp', template, root });
    const config = parseConfig(
      JSON.parse(readFileSync(path.join(dir, 'planner.config.json'), 'utf8')),
    );
    // Every env var the config names must be set before the app starts, so set stand-ins.
    const names = JSON.stringify(config).match(/"[a-zA-Z]*Env":"([A-Z0-9_]+)"/g) ?? [];
    for (const n of names) process.env[/:"([A-Z0-9_]+)"/.exec(n)![1]!] = 'stand-in';
    await loadPlugins(config);
    const storage = resolveStorage(config);
    expect(() => [
      resolveAuth(config, storage),
      resolveHolidays(config),
      resolveDirectory(config),
    ]).not.toThrow();
    expect(config.auth.adapter).toBe('oidc');
    expect(config.restore.drainSeconds).toBeGreaterThan(0);
  });

  it('has CI files that are valid YAML with the pipeline stages in order', () => {
    const root = scratchRepo();
    const { dir } = createDeployment({ company: 'acme-corp', template, root });
    const deploy = parseYaml(readFileSync(path.join(dir, 'ci', 'deploy.yml'), 'utf8')) as {
      jobs: Record<string, { needs?: string; environment?: string; steps: { run?: string }[] }>;
    };
    const jobs = Object.keys(deploy.jobs);
    expect(jobs.at(-1)).toBe('deploy-production');
    expect(deploy.jobs['deploy-production']!.environment).toBe('production');
    expect(deploy.jobs['deploy-production']!.needs).toBe('deploy-test');
    const text = readFileSync(path.join(dir, 'ci', 'deploy.yml'), 'utf8');
    for (const step of ['npm run lint', 'npm run typecheck', 'npm test'])
      expect(text).toContain(step);
    expect(text.indexOf('npm run lint')).toBeLessThan(text.indexOf('deploy-test:'));
    const backup = parseYaml(readFileSync(path.join(dir, 'ci', 'backup.yml'), 'utf8')) as {
      on: { schedule: unknown[] };
    };
    expect(backup.on.schedule.length).toBeGreaterThan(0);
    expect(readFileSync(path.join(dir, 'ci', 'backup.yml'), 'utf8')).toContain('npm run export');
  });
});

describe('createDeployment', () => {
  it('refuses to overwrite an existing folder, and says so', () => {
    const root = scratchRepo();
    createDeployment({ company: 'acme-corp', root });
    expect(() => createDeployment({ company: 'acme-corp', root })).toThrow('already exists');
  });

  it.each(['', 'Acme', 'acme corp', '../evil', 'a', '-x', 'x-', 'templates'])(
    'rejects the name %j',
    (company) => {
      const root = scratchRepo();
      expect(() => createDeployment({ company, root })).toThrow(DeploymentError);
      if (company !== 'templates')
        expect(existsSync(path.join(root, 'deploy', company || 'x'))).toBe(false);
    },
  );

  it('rejects an unknown template', () => {
    expect(() =>
      createDeployment({ company: 'acme', template: 'mainframe', root: scratchRepo() }),
    ).toThrow('Unknown template');
  });

  it('names the company in the Azure storage account without hyphens', () => {
    const { dir } = createDeployment({
      company: 'acme-corp',
      template: 'azure',
      root: scratchRepo(),
    });
    expect(readFileSync(path.join(dir, 'planner.config.json'), 'utf8')).toContain(
      'acmecorpplanner.blob',
    );
  });
});
