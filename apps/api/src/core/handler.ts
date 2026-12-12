import { ConflictError, type Storage } from '@planner/adapters';
import type { Actor } from '@planner/permissions';
import { chatInput, mutation, peopleDoc, type ChatEvent } from '@planner/schema';
import { z, ZodError } from 'zod';
import type { AiAdapter, AuthAdapter, AuthUser } from '@planner/adapters';
import { requireUser } from '../auth.js';
import type { Clock } from '../clock.js';
import { publicAuth, type Config } from '../config.js';
import { HttpError } from '../errors.js';
import { keys } from '../keys.js';
import { resolveAi, resolveDirectory, resolveHolidays } from '../registry.js';
import { applyPreview } from './applyPreview.js';
import { createChat } from './chat.js';
import { CalendarService, type Scope } from './calendar.js';
import { createMcpHandler, type McpHandler } from '@planner/mcp';
import { AdminService } from './admin.js';
import { MutationService } from './mutations.js';
import type { Via } from './projectBase.js';
import { PeopleService } from './people.js';
import { ProjectService } from './projects.js';

export interface ApiRequest {
  method: string;
  path: string;
  user: AuthUser | null;
  body?: unknown;
  headers: Record<string, string | undefined>;
  /**
   * How the change is made, for History. Only code running inside the server sets it (the MCP
   * server, the chatbot); HTTP hosts never pass it on, so a browser request is always `ui`.
   */
  via?: Via;
}
export interface ApiResponse {
  status: number;
  body: unknown;
  headers: Record<string, string>;
  /** Set instead of `body` for a reply that is written as it goes (the chatbot). */
  stream?: (emit: (event: ChatEvent) => void, signal?: AbortSignal) => Promise<void>;
}

const json = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): ApiResponse => ({ status, body, headers });
const withEtag = (etag: string) => ({ etag: `"${etag}"` });
const ifMatch = (h: Record<string, string | undefined>) =>
  h['if-match']?.replace(/^W\//, '').replace(/"/g, '') || undefined;

export interface ApiDeps {
  config: Config;
  storage: Storage;
  clock: Clock;
  auth: AuthAdapter;
  /** Overrides the configured AI provider (tests). */
  ai?: AiAdapter;
}

export function createApi({ config, storage, clock, auth, ai = undefined }: ApiDeps) {
  const holidays = resolveHolidays(config);
  const projects = new ProjectService(storage, clock, {
    workWeek: config.calendar.workWeek,
    holidays,
    key: `${config.holidays.adapter}:${config.calendar.workWeek.join('')}`,
  });
  const admin = new AdminService(storage, projects);
  const changed = (scope: Scope) => projects.recalculate(scope);
  const calendar = new CalendarService(storage, clock, holidays, changed);
  const team = new PeopleService(storage, resolveDirectory(config), changed);
  const mutations = new MutationService(storage, clock, projects, calendar);

  /** Admins are the config's aliases and group, plus anyone an admin added in Admin → settings. */
  const actorFor = async (user: AuthUser): Promise<Actor> => ({
    alias: user.alias,
    isAdmin:
      config.admins.aliases.includes(user.alias) ||
      (config.admins.group !== null && user.groups.includes(config.admins.group)) ||
      (await admin.settings()).settings.admins.includes(user.alias),
  });

  function assertAllowedIn(user: AuthUser, actor: Actor) {
    const { allowedGroups, allowedEmails } = config.access;
    if (actor.isAdmin || (allowedGroups.length === 0 && allowedEmails.length === 0)) return;
    const ok =
      user.groups.some((g) => allowedGroups.includes(g)) || allowedEmails.includes(user.email);
    if (!ok) throw new HttpError(403, 'You are not allowed to use this tool');
  }

  /** People and calendar routes. Returns null when the path isn't one of them. */
  async function teamRoutes(
    method: string,
    path: string,
    req: ApiRequest,
    actor: Actor,
  ): Promise<ApiResponse | null> {
    if (path === '/people' && method === 'GET') return json(200, await team.list());
    if (path === '/people' && method === 'POST')
      return json(201, { person: await team.add(req.body) });
    if (path === '/people/search' && method === 'GET') {
      const q = new URLSearchParams(req.path.split('?')[1] ?? '').get('q') ?? '';
      return json(200, { searchable: team.searchable, results: await team.search(q) });
    }
    const person = path.match(/^\/people\/([^/]+)$/);
    if (person && method === 'PUT')
      return json(200, {
        person: await team.update(actor, decodeURIComponent(person[1]!), req.body),
      });
    if (person && method === 'DELETE') {
      await team.remove(actor, decodeURIComponent(person[1]!));
      return json(204, null);
    }

    if (path === '/calendar' && method === 'GET') return json(200, await calendar.view(actor));
    if (path === '/calendar/time-off' && method === 'POST')
      return json(201, { timeOff: await calendar.addTimeOff(actor, req.body) });
    const off = path.match(/^\/calendar\/time-off\/([^/]+)$/);
    if (off && method === 'PUT')
      return json(200, { timeOff: await calendar.updateTimeOff(actor, off[1]!, req.body) });
    if (off && method === 'DELETE') {
      await calendar.deleteTimeOff(actor, off[1]!);
      return json(204, null);
    }
    if (path === '/calendar/holidays' && method === 'PUT')
      return json(200, await calendar.setHolidays(actor, req.body));
    if (path === '/calendar/blocked-windows' && method === 'PUT')
      return json(200, await calendar.setBlockedWindows(actor, req.body));
    return null;
  }

  /** Admin page routes. Every one is refused for non-admins by the service. */
  async function adminRoutes(
    method: string,
    path: string,
    req: ApiRequest,
    actor: Actor,
  ): Promise<ApiResponse | null> {
    if (path === '/admin/settings' && method === 'GET') {
      const { settings, etag } = await admin.getSettings(actor);
      return json(200, { settings, config: { admins: config.admins }, etag });
    }
    if (path === '/admin/settings' && method === 'PUT') {
      const { settings, etag } = await admin.saveSettings(actor, req.body, ifMatch(req.headers));
      return json(200, { settings, etag });
    }
    if (path === '/admin/trash' && method === 'GET')
      return json(200, { trash: await admin.listTrash(actor) });
    const restore = path.match(/^\/admin\/trash\/([^/]+)\/restore$/);
    if (restore && method === 'POST') {
      await admin.restore(actor, restore[1]!);
      return json(204, null);
    }
    if (method === 'POST' && path === '/admin/reindex') {
      await admin.rebuildIndex(actor);
      return json(200, { ok: true });
    }
    return null;
  }

  /** The chat panel's two routes. Only a browser request may apply: no tool can reach it. */
  async function chatRoutes(
    method: string,
    path: string,
    req: ApiRequest,
    user: AuthUser,
    actor: Actor,
  ): Promise<ApiResponse | null> {
    if (!chat || method !== 'POST') return null;
    if (path === '/chat') {
      const input = chatInput.parse(req.body);
      return {
        ...json(200, null),
        stream: (emit, signal) => chat(user, input, emit, signal),
      };
    }
    const apply = path.match(/^\/previews\/([^/]+)\/apply$/);
    if (apply && !req.via)
      return json(200, await applyPreview({ storage, clock, mutations }, actor, apply[1]!));
    return null;
  }

  async function route(req: ApiRequest): Promise<ApiResponse> {
    const method = req.method.toUpperCase();
    const path = req.path.split('?')[0]!.replace(/\/+$/, '') || '/';

    if (method === 'GET' && path === '/config/public') {
      // Only the local dev-stub sign-in lists people, so the header switcher can offer them.
      const people = config.auth.adapter === 'dev-stub' ? await storage.get(keys.people) : null;
      return json(200, {
        devUsers: people
          ? peopleDoc
              .parse(JSON.parse(people.data))
              .people.map((p) => ({ alias: p.alias, name: p.name }))
          : [],
        org: config.org,
        features: config.features,
        auth: publicAuth(config),
        directory: { searchable: team.searchable },
        workWeek: config.calendar.workWeek,
        today: clock.today(),
      });
    }

    if (await storage.get(keys.restoreMarker)) throw new HttpError(503, 'Restore in progress');
    const user = requireUser(req.user);
    const actor = await actorFor(user);
    assertAllowedIn(user, actor);

    if (method === 'GET' && path === '/me') return json(200, { ...user, isAdmin: actor.isAdmin });

    const chatted = await chatRoutes(method, path, req, user, actor);
    if (chatted) return chatted;

    const routed = await teamRoutes(method, path, req, actor);
    if (routed) return routed;

    if (path === '/projects') {
      if (method === 'GET') return json(200, { projects: await projects.list(actor) });
      if (method === 'POST') {
        const saved = await projects.create(actor, req.body);
        return json(
          201,
          { project: saved.project, warnings: saved.warnings },
          withEtag(saved.etag),
        );
      }
    }

    if (method === 'POST' && (path === '/mutations' || path === '/previews')) {
      const { mutation: m } = z.object({ mutation }).parse(req.body);
      if (path === '/mutations')
        return json(200, { outcome: await mutations.apply(actor, m, req.via ?? 'ui') });
      const preview = await mutations.preview(actor, m);
      return json(201, {
        id: preview.id,
        expiresAt: preview.expiresAt,
        outcome: preview.outcome,
      });
    }

    const adminRoute = await adminRoutes(method, path, req, actor);
    if (adminRoute) return adminRoute;

    const bl = path.match(/^\/projects\/([^/]+)\/baselines(?:\/([^/]+?)(\/activate)?)?$/);
    if (bl) {
      const [, id, bid, activate] = bl;
      const etag = ifMatch(req.headers);
      let saved: Awaited<ReturnType<typeof projects.setBaseline>> | null = null;
      if (!bid && method === 'POST') saved = await projects.setBaseline(actor, id!, req.body, etag);
      else if (bid && activate && method === 'POST')
        saved = await projects.activateBaseline(actor, id!, bid, etag);
      else if (bid && !activate && method === 'DELETE')
        saved = await projects.deleteBaseline(actor, id!, bid, etag);
      if (saved) {
        return json(
          200,
          { project: saved.project, warnings: saved.warnings },
          withEtag(saved.etag),
        );
      }
    }

    const ws = path.match(/^\/projects\/([^/]+)\/weekly-status\/([^/]+)\/publish$/);
    if (ws && method === 'POST') {
      const saved = await projects.publishStatus(actor, ws[1]!, ws[2]!, ifMatch(req.headers));
      return json(200, { project: saved.project, warnings: saved.warnings }, withEtag(saved.etag));
    }

    const m = path.match(/^\/projects\/([^/]+)(?:\/(sharing|history))?$/);
    if (m) {
      const id = m[1]!;
      const sub = m[2];
      if (!sub && method === 'GET') {
        const { project, etag, computed } = await projects.get(actor, id);
        return json(200, { project, computed }, withEtag(etag));
      }
      if (!sub && method === 'PUT') {
        const saved = await projects.savePlan(actor, id, req.body, ifMatch(req.headers));
        return json(
          200,
          { project: saved.project, warnings: saved.warnings },
          withEtag(saved.etag),
        );
      }
      if (!sub && method === 'DELETE') {
        await projects.remove(actor, id, ifMatch(req.headers));
        return json(204, null);
      }
      if (sub === 'sharing' && method === 'PUT') {
        const saved = await projects.saveSharing(actor, id, req.body, ifMatch(req.headers));
        return json(
          200,
          { project: saved.project, warnings: saved.warnings },
          withEtag(saved.etag),
        );
      }
      if (sub === 'history' && method === 'GET')
        return json(200, { history: await projects.historyOf(actor, id) });
    }

    throw new HttpError(404, 'Not found');
  }

  async function handle(req: ApiRequest): Promise<ApiResponse> {
    try {
      return await route(req);
    } catch (e) {
      if (e instanceof HttpError) return json(e.status, { error: e.message, details: e.details });
      if (e instanceof ConflictError) return json(409, { error: 'Someone else changed this' });
      if (e instanceof ZodError) return json(400, { error: 'Invalid request', details: e.issues });
      console.error(e);
      return json(500, { error: 'Something went wrong' });
    }
  }

  const authenticate = (headers: Record<string, string | undefined>) => auth.getUser(headers);

  const provider = config.features.chatbot ? (ai ?? resolveAi(config)) : null;
  const chat = provider
    ? createChat({
        ai: provider,
        backend: { handle, authenticate },
        maxToolCalls: config.ai.maxToolCalls,
        today: () => clock.today(),
      })
    : null;

  // The MCP server calls the routes above in-process, so it gets the same permission checks.
  const mcp: McpHandler | null = config.features.mcp
    ? createMcpHandler({
        backend: { handle, authenticate },
        issuer: publicAuth(config).authority ?? null,
        name: config.org.name
          ? `planner-${config.org.name}`.toLowerCase().replace(/\W+/g, '-')
          : 'planner',
      })
    : null;

  return { handle, authenticate, mcp, projects, calendar, people: team };
}
export type Api = ReturnType<typeof createApi>;
