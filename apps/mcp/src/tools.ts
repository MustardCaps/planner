import { mutation, type MutationOutcome, type ProjectCard } from '@planner/schema';
import { z } from 'zod';
import { ToolError, type Call } from './backend.js';
import {
  cardView,
  changesSince,
  milestonesView,
  raidView,
  resourcesView,
  summaryView,
  taskDetail,
  weeklyView,
  workPlan,
  type Loaded,
} from './views.js';

export type ToolKind = 'read' | 'write' | 'propose';

/** One tool, independent of who offers it: the MCP server offers all, the chatbot never `write`. */
export interface ToolDefinition {
  name: string;
  kind: ToolKind;
  description: string;
  input: Record<string, z.ZodType>;
  annotations: Record<string, boolean>;
  run(args: Record<string, unknown>): Promise<unknown>;
}

const projectId = z.string().min(1).describe('The project id, from list_projects');
const READ = { readOnlyHint: true, openWorldHint: false } as const;
const WRITE = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
} as const;

/** The write tools reuse the shared mutation schema, minus its `tool` tag. */
function writeShape(name: string): Record<string, z.ZodType> {
  const member = mutation.options.find((o) => o.shape.tool.value === name);
  if (!member) throw new Error(`No mutation named ${name}`);
  return Object.fromEntries(Object.entries(member.shape).filter(([key]) => key !== 'tool'));
}

/** What a write reports: the summary, the field changes, and every date that moved and why. */
const written = (o: MutationOutcome) => ({
  done: o.summary,
  changes: o.changes,
  datesThatMoved: o.moved,
  warnings: o.warnings,
});

/** Every tool. Each runs through `call`, as one signed-in user, so their permissions apply. */
export function toolDefinitions(call: Call): ToolDefinition[] {
  const tools: ToolDefinition[] = [];
  const define = <S extends Record<string, z.ZodType>>(
    name: string,
    {
      description,
      inputSchema,
      annotations,
      kind = annotations.readOnlyHint ? 'read' : 'write',
    }: {
      description: string;
      inputSchema?: S;
      annotations: Record<string, boolean>;
      kind?: ToolKind;
    },
    run: (args: z.output<z.ZodObject<S>>) => Promise<unknown>,
  ) =>
    tools.push({
      name,
      kind,
      description,
      input: inputSchema ?? {},
      annotations,
      run: run as ToolDefinition['run'],
    });
  const load = (id: string) => call<Loaded>('GET', `/projects/${encodeURIComponent(id)}`);

  // ---------- read ----------
  define(
    'list_projects',
    {
      description: 'The projects you can see, with health, percent complete and launch forecast.',
      annotations: READ,
    },
    async () =>
      (await call<{ projects: ProjectCard[] }>('GET', '/projects')).projects.map(cardView),
  );
  define(
    'get_project_summary',
    {
      description:
        'Health, launch forecast against target and baseline, milestones, top risks and scheduler warnings.',
      inputSchema: { projectId },
      annotations: READ,
    },
    async ({ projectId: id }) => summaryView(await load(id)),
  );
  define(
    'get_work_plan',
    {
      description:
        'The tasks with their calculated dates. Finished tasks are left out unless you filter by status or ask for them.',
      inputSchema: {
        projectId,
        status: z.enum(['Not started', 'In progress', 'Blocked', 'Done']).optional(),
        owner: z.string().optional().describe("A person's alias"),
        workstream: z.string().optional().describe('A workstream name or id'),
        milestone: z.string().optional().describe('A milestone code, name or id'),
        includeDone: z.boolean().optional(),
      },
      annotations: READ,
    },
    async ({ projectId: id, ...filters }) => workPlan(await load(id), filters),
  );
  define(
    'get_task',
    {
      description: 'One task in full, including why the scheduler chose its dates.',
      inputSchema: { projectId, task: z.string().describe('The task code (CP-1.01) or id') },
      annotations: READ,
    },
    async ({ projectId: id, task }) => {
      const found = taskDetail(await load(id), task);
      if (!found) throw new ToolError(`No task "${task}" in this project`);
      return found;
    },
  );
  define(
    'get_milestones',
    {
      description: 'Milestones with target, baseline, forecast, variance and confidence.',
      inputSchema: { projectId },
      annotations: READ,
    },
    async ({ projectId: id }) => milestonesView(await load(id)),
  );
  define(
    'get_resources',
    {
      description: "Each member's capacity, open work, remaining effort and scheduler warnings.",
      inputSchema: { projectId },
      annotations: READ,
    },
    async ({ projectId: id }) => resourcesView(await load(id)),
  );
  define(
    'get_raid',
    {
      description:
        'Risks and issues, decisions and assumptions, and external dependencies. Closed items are left out by default.',
      inputSchema: {
        projectId,
        category: z.enum(['risk-issue', 'decision-assumption', 'external-dependency']).optional(),
        includeClosed: z.boolean().optional(),
      },
      annotations: READ,
    },
    async ({ projectId: id, ...filters }) => raidView((await load(id)).project, filters),
  );
  define(
    'get_weekly_status',
    {
      description: 'Weekly status entries, newest first (the latest four unless you give a week).',
      inputSchema: {
        projectId,
        weekOf: z.string().optional().describe('The Monday of the week, YYYY-MM-DD'),
      },
      annotations: READ,
    },
    async ({ projectId: id, weekOf }) => weeklyView((await load(id)).project, weekOf),
  );
  define(
    'whats_changed',
    {
      description:
        'Changes made since a date or time, across your projects or one of them, newest first.',
      inputSchema: {
        since: z.string().min(10).describe('A date (2026-01-31) or an ISO time'),
        projectId: projectId.optional(),
      },
      annotations: READ,
    },
    async ({ since, projectId: only }) => {
      const cards = (await call<{ projects: ProjectCard[] }>('GET', '/projects')).projects;
      const lines = await Promise.all(
        cards
          .filter((c) => !only || c.id === only)
          .map(async (c) =>
            changesSince(
              c.name,
              (
                await call<{ history: Parameters<typeof changesSince>[1] }>(
                  'GET',
                  `/projects/${c.id}/history`,
                )
              ).history,
              since,
            ),
          ),
      );
      return lines
        .flat()
        .sort((a, b) => b.at.localeCompare(a.at) || b.revision - a.revision)
        .slice(0, 100);
    },
  );

  // ---------- write ----------
  const write = async (tool: string, args: Record<string, unknown>) =>
    written(
      (
        await call<{ outcome: MutationOutcome }>('POST', '/mutations', {
          mutation: { tool, ...args },
        })
      ).outcome,
    );

  const writers: [string, string][] = [
    [
      'update_task',
      "Change a task's status, remaining days, owner or notes. Returns any dates that moved and why.",
    ],
    [
      'add_task',
      'Add a task to a workstream, optionally with an owner, estimate and predecessors.',
    ],
    [
      'add_dependency',
      'Make one task wait for another to finish. Refused if it would make a loop.',
    ],
    ['add_raid_item', 'Add a risk, issue, decision, assumption or external dependency.'],
    ['update_raid_item', 'Change a RAID item, such as its status, owner or mitigation.'],
    [
      'add_time_off',
      'Add time off or on-call for yourself (admins can add it for anyone). Returns any dates that moved.',
    ],
    [
      'draft_weekly_status',
      'Start a weekly status draft for a week, written from the plan unless you give the text.',
    ],
  ];
  for (const [name, description] of writers)
    define(
      name,
      { description, inputSchema: writeShape(name), annotations: WRITE },
      (args: Record<string, unknown>) => write(name, args),
    );

  define(
    'set_baseline',
    {
      description:
        'Record the current forecast dates as a new baseline, which becomes the active one that variance is measured against. ' +
        'Call it without confirm to see what will happen, then again with confirm: true.',
      inputSchema: {
        projectId,
        label: z
          .string()
          .trim()
          .min(1)
          .max(100)
          .describe('A name for the baseline, such as "Plan of record"'),
        confirm: z.boolean().optional(),
      },
      annotations: { ...WRITE, destructiveHint: true },
    },
    async ({ confirm, ...args }) => {
      if (confirm !== true) {
        const { project, computed } = await load(args.projectId);
        const active = project.baselines.find((b) => b.active);
        return (
          `Not done yet. This would record "${args.label}" as a new baseline for ${project.name}, ` +
          `capturing the forecast dates of ${project.tasks.length} tasks` +
          (computed.project.launchForecast?.date
            ? ` and a launch of ${computed.project.launchForecast.date}`
            : '') +
          `, and make it the active baseline` +
          (active ? ` in place of "${active.label}"` : '') +
          `. Variance will be measured against it from now on. Call set_baseline again with confirm: true to go ahead.`
        );
      }
      return write('set_baseline', args);
    },
  );

  // ---------- propose ----------
  define(
    'propose_change',
    {
      description:
        'Work out what a change would do without making it. Takes the same mutation the write tools take (a tool name and its arguments). ' +
        'Returns a preview id (valid 15 minutes), the field changes and any dates that would move. Nothing is written.',
      inputSchema: { mutation },
      annotations: { readOnlyHint: true, openWorldHint: false },
      kind: 'propose',
    },
    async (args: { mutation: z.input<typeof mutation> }) => {
      const r = await call<{ id: string; expiresAt: string; outcome: MutationOutcome }>(
        'POST',
        '/previews',
        args,
      );
      return { previewId: r.id, expiresAt: r.expiresAt, ...written(r.outcome) };
    },
  );

  return tools;
}
