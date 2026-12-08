import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export class DeploymentError extends Error {}

export const TEMPLATES = ['container', 'azure', 'aws'] as const;
export type Template = (typeof TEMPLATES)[number];

/** `acme-corp` -> `Acme Corp`. */
const title = (slug: string) =>
  slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full) : [full];
  });
}

/**
 * Creates `deploy/<company>/` from `deploy/templates/<template>/`, filling in the company name.
 * Never overwrites: an existing folder is a mistake to surface, not something to merge into.
 * Returns the files created, relative to the new folder.
 */
export function createDeployment(opts: { company: string; template?: string; root?: string }): {
  dir: string;
  files: string[];
} {
  const { company, template = 'container', root = process.cwd() } = opts;
  if (!/^[a-z][a-z0-9-]{1,38}$/.test(company) || company.endsWith('-'))
    throw new DeploymentError(
      `"${company}" is not a usable name. Use lower-case letters, digits and hyphens, starting with a letter (2-39 characters), e.g. "acme-corp".`,
    );
  if (company === 'templates')
    throw new DeploymentError('"templates" is reserved for the starter templates.');
  if (!(TEMPLATES as readonly string[]).includes(template))
    throw new DeploymentError(
      `Unknown template "${template}". Choose one of: ${TEMPLATES.join(', ')}.`,
    );
  const source = path.join(root, 'deploy', 'templates', template);
  const dir = path.join(root, 'deploy', company);
  if (!existsSync(source)) throw new DeploymentError(`Template folder not found: ${source}`);
  if (existsSync(dir))
    throw new DeploymentError(`deploy/${company}/ already exists; nothing was changed.`);

  const tokens: Record<string, string> = {
    '{{company}}': company,
    '{{Company}}': title(company),
    '{{companyCompact}}': company.replace(/-/g, ''),
  };
  const files: string[] = [];
  mkdirSync(dir, { recursive: true });
  for (const file of listFiles(source)) {
    const relative = path.relative(source, file);
    const target = path.join(dir, relative);
    mkdirSync(path.dirname(target), { recursive: true });
    let text = readFileSync(file, 'utf8');
    for (const [token, value] of Object.entries(tokens)) text = text.replaceAll(token, value);
    writeFileSync(target, text);
    files.push(relative);
  }
  return { dir, files: files.sort() };
}

function main(): void {
  const args = process.argv.slice(2);
  const t = args.indexOf('--template');
  const template = t >= 0 ? args.splice(t, 2)[1] : undefined;
  if (args.includes('--list')) return console.log(`Templates: ${TEMPLATES.join(', ')}`);
  const company = args[0];
  if (!company || company.startsWith('--')) {
    console.error('Usage: npm run new-deployment -- <company> [--template container|azure|aws]');
    process.exit(1);
  }
  try {
    const { files } = createDeployment({ company, template });
    console.log(`Created deploy/${company}/ (${template ?? 'container'} template):`);
    for (const f of files) console.log(`  ${f}`);
    console.log(
      `\nNext: open deploy/${company}/README.md and fill in the decisions table (docs/deploying.md has the checklist).`,
    );
    console.log(
      `Then copy ci/*.yml to .github/workflows/, and run the app with PLANNER_CONFIG=deploy/${company}/planner.config.json.`,
    );
  } catch (e) {
    if (e instanceof DeploymentError) {
      console.error(e.message);
      process.exit(1);
    }
    throw e;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
