import type { Project } from '@planner/schema';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { setToken } from '@/api/token';
import { useSessionStore } from '@/features/session/sessionStore';
import { testProject } from '@/features/workplan/testProject';
import { usePlanDraft } from '@/features/workplan/usePlanDraft';
import { renderWithProviders } from '@/testing';
import { ProjectPage } from '@/pages/ProjectPage';

let me = { alias: 'avery', name: 'Avery', email: 'a@example.test', isAdmin: false };
let stored: Project;
let saved: Project[] = [];
let posted: { path: string; body: unknown; ifMatch: string | null }[] = [];
let deleted = false;
let history: unknown[] = [];

const people = ['avery', 'blake', 'casey', 'dana', 'eve'].map((alias) => ({
  alias,
  name: alias[0]!.toUpperCase() + alias.slice(1),
  email: `${alias}@example.test`,
}));

const server = setupServer(
  http.get('/api/me', () => HttpResponse.json(me)),
  http.get('/api/people', () => HttpResponse.json({ schemaVersion: 1, people })),
  http.get('/api/calendar', () =>
    HttpResponse.json({ timeOff: [], holidays: [], blockedWindows: [] }),
  ),
  http.get('/api/config/public', () =>
    HttpResponse.json({
      org: { name: 'Example', shortName: 'Ex', logoUrl: null, theme: { accent: '#5b5bd6' } },
      features: { mcp: false, chatbot: false },
      auth: { adapter: 'dev-stub' },
      directory: { searchable: false },
      workWeek: [1, 2, 3, 4, 5],
      devUsers: [],
      today: '2026-12-07',
    }),
  ),
  http.get('/api/projects', () => HttpResponse.json({ projects: [] })),
  http.get('/api/projects/p1', () =>
    HttpResponse.json({ project: stored, computed: null }, { headers: { ETag: '"e1"' } }),
  ),
  http.put('/api/projects/p1', async ({ request }) => {
    const body = (await request.json()) as Project;
    stored = { ...stored, ...body, revision: stored.revision + 1 };
    saved.push(stored);
    return HttpResponse.json({ project: stored, warnings: [] }, { headers: { ETag: '"e2"' } });
  }),
  http.post('/api/projects/p1/baselines', async ({ request }) => {
    const { label } = (await request.json()) as { label: string };
    posted.push({ path: 'baselines', body: { label }, ifMatch: request.headers.get('if-match') });
    stored = {
      ...stored,
      baselines: [
        {
          id: 'b1',
          label,
          setBy: 'avery',
          setAt: '2026-12-07T10:00:00Z',
          active: true,
          launch: '2027-01-15',
          items: {},
        },
      ],
    };
    return HttpResponse.json({ project: stored, warnings: [] }, { headers: { ETag: '"e3"' } });
  }),
  http.get('/api/projects/p1/history', () => HttpResponse.json({ history })),
  http.post('/api/projects/p1/weekly-status/:week/publish', async ({ request, params }) => {
    posted.push({
      path: `publish ${String(params.week)}`,
      body: null,
      ifMatch: request.headers.get('if-match'),
    });
    stored = {
      ...stored,
      weeklyStatus: stored.weeklyStatus.map((w) =>
        w.weekOf === params.week
          ? {
              ...w,
              draft: false,
              published: true,
              snapshot: {
                facts: {
                  weekOf: w.weekOf,
                  health: 'green',
                  healthReason: 'Green: no health rule fired',
                  percentComplete: 10,
                  launch: { forecast: null, kind: 'none', target: null, varianceWd: null },
                  milestones: [],
                  finished: [],
                  started: [],
                  slips: [],
                  newRaid: [],
                  escalatedRaid: [],
                },
                sections: w.sections,
                publishedBy: 'avery',
                publishedAt: '2026-12-07T11:00:00Z',
              },
            }
          : w,
      ),
    };
    return HttpResponse.json({ project: stored, warnings: [] }, { headers: { ETag: '"e4"' } });
  }),
  http.delete('/api/projects/p1', ({ request }) => {
    deleted = request.headers.get('if-match') === '"e1"';
    return new HttpResponse(null, { status: 204 });
  }),
);
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
beforeEach(() => {
  setToken('dev:avery');
  useSessionStore.setState({ token: 'dev:avery' });
  me = { alias: 'avery', name: 'Avery', email: 'a@example.test', isAdmin: false };
  stored = testProject();
  saved = [];
  posted = [];
  deleted = false;
  history = [];
  usePlanDraft.getState().discard();
});

const open = (tab: string) =>
  renderWithProviders(
    <Routes>
      <Route path="/projects/:id/*" element={<ProjectPage />} />
      <Route path="/projects" element={<p>Projects list</p>} />
    </Routes>,
    `/projects/p1/${tab}`,
  );
const withBaseline = (finishes: Record<string, string>, launch = '2027-01-08'): Project => ({
  ...testProject(),
  baselines: [
    {
      id: 'b1',
      label: 'Plan approved',
      setBy: 'avery',
      setAt: '2026-12-01T10:00:00Z',
      active: true,
      launch,
      items: Object.fromEntries(
        testProject().tasks.map((t) => [
          t.id,
          { start: null, finish: finishes[t.code] ?? '2027-06-01' },
        ]),
      ),
    },
  ],
});

describe('Milestones tab', () => {
  it('shows target, baseline, forecast and variance for each milestone', async () => {
    stored = {
      ...withBaseline({}),
      baselines: [
        {
          ...withBaseline({}).baselines[0]!,
          items: { 'm-launch': { start: null, finish: '2027-01-13' } },
        },
      ],
    };
    open('milestones');
    const row = (await screen.findByText('Launch')).closest('tr')!;
    expect(within(row).getByText('Mon 1/18')).toBeInTheDocument(); // target
    expect(within(row).getByText('Wed 1/13')).toBeInTheDocument(); // baseline
    expect(within(row).getByText('+2 wd')).toBeInTheDocument(); // forecast Fri 1/15
    expect(screen.getByText(/Compared with the baseline “Plan approved”/)).toBeInTheDocument();
  });

  it('adds a milestone and saves it', async () => {
    const user = userEvent.setup();
    open('milestones');
    await user.click(await screen.findByRole('button', { name: '+ Milestone' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Name'), 'Pilot live');
    await user.selectOptions(within(dialog).getByLabelText('Confidence'), 'High');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Pilot live')).toBeInTheDocument();
    await vi.waitFor(() => expect(saved).toHaveLength(1), { timeout: 4000 });
    expect(saved[0]!.milestones.at(-1)).toMatchObject({
      code: 'M3',
      name: 'Pilot live',
      confidence: 'High',
    });
  });

  it('lets an editor delete a milestone, which unlinks its tasks', async () => {
    const user = userEvent.setup();
    open('milestones');
    await user.click(await screen.findByRole('button', { name: 'Beta ready' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete milestone' }),
    );
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await vi.waitFor(() => expect(saved).toHaveLength(1), { timeout: 4000 });
    expect(saved[0]!.milestones.map((m) => m.id)).toEqual(['m-launch']);
    expect(saved[0]!.tasks.some((t) => t.milestoneIds.includes('m-beta'))).toBe(false);
  });

  it('is read-only for a viewer', async () => {
    me = { alias: 'casey', name: 'Casey', email: 'c@example.test', isAdmin: false };
    open('milestones');
    expect(await screen.findByText('Beta ready')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ Milestone' })).not.toBeInTheDocument();
  });
});

describe('Summary tab', () => {
  it('shows health, the launch forecast against target and baseline, and slips', async () => {
    stored = withBaseline({ 'CP-1.02': '2026-12-10' });
    open('summary');
    const launch = await screen.findByRole('region', { name: 'Launch' });
    expect(within(launch).getByText(/Plan approved/)).toBeInTheDocument();
    expect(await within(launch).findByText(/\+\d+ wd/)).toBeInTheDocument();
    const slips = screen.getByRole('region', { name: 'Slips since the baseline' });
    expect(await within(slips).findByText(/CP-1\.02 Visual design/)).toBeInTheDocument();
    expect(within(slips).getByText('+4 wd')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Health' })).toHaveTextContent(/complete/);
  });

  it('says what to do when there is no baseline', async () => {
    open('summary');
    expect(await screen.findByText(/Set a baseline in Settings/)).toBeInTheDocument();
    expect(screen.getByText('No open risks recorded.')).toBeInTheDocument();
  });
});

describe('Settings tab', () => {
  it('saves a change to the project details', async () => {
    const user = userEvent.setup();
    open('settings');
    const name = await screen.findByLabelText('Name');
    await user.clear(name);
    await user.type(name, 'Customer Portal 2');
    await vi.waitFor(() => expect(saved).toHaveLength(1), { timeout: 4000 });
    expect(saved[0]!.name).toBe('Customer Portal 2');
    expect(await screen.findByText('All changes saved')).toBeInTheDocument();
  });

  it('adds a member, and will not remove one who owns tasks', async () => {
    const user = userEvent.setup();
    open('settings');
    const add = await screen.findByLabelText('Add a member');
    await screen.findByRole('option', { name: 'Eve' });
    await user.selectOptions(add, 'eve');
    const row = (await screen.findByText('Eve')).closest('tr')!;
    expect(within(row).getByLabelText('Capacity for Eve')).toHaveValue(100);
    expect(screen.getByRole('button', { name: 'Remove Blake' })).toBeDisabled();
    await user.click(within(row).getByRole('button', { name: 'Remove Eve' }));
    expect(screen.queryByLabelText('Capacity for Eve')).not.toBeInTheDocument();
  });

  it('sets a baseline with the current ETag', async () => {
    const user = userEvent.setup();
    open('settings');
    await user.click(await screen.findByRole('button', { name: 'Set baseline' }));
    await user.type(await screen.findByLabelText('Label'), 'Plan approved');
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Set baseline' }),
    );
    expect(await screen.findByText('Plan approved')).toBeInTheDocument();
    expect(posted).toEqual([
      { path: 'baselines', body: { label: 'Plan approved' }, ifMatch: '"e1"' },
    ]);
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('deletes the project after asking, and goes back to the list', async () => {
    const user = userEvent.setup();
    open('settings');
    await user.click(await screen.findByRole('button', { name: 'Delete this project' }));
    await user.click(await screen.findByRole('button', { name: 'Delete project' }));
    expect(await screen.findByText('Projects list')).toBeInTheDocument();
    expect(deleted).toBe(true);
  });

  it('is read-only for a viewer, with no danger zone', async () => {
    me = { alias: 'casey', name: 'Casey', email: 'c@example.test', isAdmin: false };
    open('settings');
    expect(await screen.findByText(/view these settings but not change them/)).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Set baseline' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Danger zone' })).not.toBeInTheDocument();
  });
});

describe('RAID tab', () => {
  it('adds a high-impact issue and saves it', async () => {
    const user = userEvent.setup();
    open('raid');
    await user.click(await screen.findByRole('button', { name: '+ Item' }));
    const dialog = await screen.findByRole('dialog');
    await user.selectOptions(within(dialog).getByLabelText('Type'), 'Issue');
    await user.type(within(dialog).getByLabelText('Description'), 'Test environment is down');
    await user.selectOptions(within(dialog).getByLabelText('Impact'), 'High');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    const row = (await screen.findByText('Test environment is down')).closest('tr')!;
    expect(within(row).getAllByText('High')).toHaveLength(2); // severity and impact
    await vi.waitFor(() => expect(saved).toHaveLength(1), { timeout: 4000 });
    expect(saved[0]!.raid[0]).toMatchObject({
      code: 'R-1',
      type: 'Issue',
      impact: 'High',
      probability: null,
    });
  });

  it('sorts by severity, hides closed items until asked, and filters by type', async () => {
    const user = userEvent.setup();
    const item = (id: string, over: object) => ({
      id,
      code: id,
      category: 'risk-issue' as const,
      type: 'Risk',
      description: `Item ${id}`,
      probability: 'Low' as const,
      impact: 'Low' as const,
      mitigation: '',
      ownerAlias: null,
      trigger: '',
      due: null,
      status: 'Open',
      escalated: false,
      relatedTaskIds: [],
      ...over,
    });
    stored = {
      ...testProject(),
      raid: [
        item('R-1', { description: 'Minor' }),
        item('R-2', { description: 'Serious', probability: 'High', impact: 'High' }),
        item('R-3', { description: 'Done already', status: 'Closed' }),
        item('R-4', {
          description: 'Happened',
          type: 'Issue',
          probability: null,
          impact: 'Medium',
        }),
      ],
    };
    open('raid');
    await screen.findByText('Serious');
    const names = () =>
      screen
        .getAllByRole('row')
        .slice(1)
        .map((r) => r.textContent);
    expect(names()[0]).toContain('Serious');
    expect(screen.queryByText('Done already')).not.toBeInTheDocument();
    await user.click(screen.getByLabelText('Show closed'));
    expect(screen.getByText('Done already')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Type'), 'Issue');
    expect(screen.queryByText('Serious')).not.toBeInTheDocument();
    expect(screen.getByText('Happened')).toBeInTheDocument();
  });

  it('switches to Decisions & Assumptions without risk fields', async () => {
    const user = userEvent.setup();
    open('raid');
    await user.click(await screen.findByRole('tab', { name: 'Decisions & Assumptions' }));
    await user.click(screen.getByRole('button', { name: '+ Item' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByLabelText('Impact')).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText('Type')).toHaveDisplayValue('Decision');
  });

  it('is read-only for a viewer', async () => {
    me = { alias: 'casey', name: 'Casey', email: 'c@example.test', isAdmin: false };
    open('raid');
    expect(await screen.findByRole('tab', { name: 'Risks & Issues' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ Item' })).not.toBeInTheDocument();
  });
});

describe('Resources tab', () => {
  it('lists each member with allocation and a weekly heatmap', async () => {
    open('resources');
    const people = await screen.findByRole('table', { name: 'People' });
    expect(await within(people).findByRole('button', { name: 'Blake' })).toBeInTheDocument();
    expect(await screen.findByRole('table', { name: 'Weekly load' })).toBeInTheDocument();
    expect(screen.getByText(/Window:/)).toBeInTheDocument();
  });

  it('opens the Work Plan filtered to the person', async () => {
    const user = userEvent.setup();
    open('resources');
    await user.click(await screen.findByRole('button', { name: 'Blake' }));
    expect(await screen.findByLabelText('Owner')).toHaveValue('blake');
  });
});

describe('Weekly Status tab', () => {
  it('drafts the week from the plan, saves what you type, and publishes it', async () => {
    const user = userEvent.setup();
    open('weekly-status');
    await user.click(await screen.findByRole('button', { name: 'Draft this week' }));
    expect(await screen.findByRole('heading', { name: 'Week of Mon 12/7' })).toBeInTheDocument();
    const highlights = screen.getByLabelText('Highlights');
    await user.type(highlights, 'Shipped the beta');
    await vi.waitFor(() => expect(saved.length).toBeGreaterThan(0), { timeout: 4000 });
    expect(saved.at(-1)!.weeklyStatus[0]).toMatchObject({
      weekOf: '2026-12-07',
      draft: true,
      published: false,
    });
    expect(saved.at(-1)!.weeklyStatus[0]!.sections.highlights).toContain('Shipped the beta');

    await screen.findByText('All changes saved');
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    expect(await screen.findByText(/Published 2026-12-07 by avery/)).toBeInTheDocument();
    expect(posted[0]).toMatchObject({ path: 'publish 2026-12-07' });
    expect(posted[0]!.ifMatch).toMatch(/^"/);
    // A published week is frozen.
    expect(screen.getByLabelText('Highlights')).toHaveAttribute('readonly');
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();
  });

  it('only offers each week once', async () => {
    const user = userEvent.setup();
    open('weekly-status');
    await user.click(await screen.findByRole('button', { name: 'Draft this week' }));
    expect(await screen.findByRole('button', { name: 'Draft this week' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Draft last week' })).toBeEnabled();
  });

  it('is read-only for a viewer', async () => {
    me = { alias: 'casey', name: 'Casey', email: 'c@example.test', isAdmin: false };
    stored = {
      ...testProject(),
      weeklyStatus: [
        {
          weekOf: '2026-12-07',
          draft: true,
          published: false,
          sections: { highlights: 'x', lowlights: '', asks: '' },
          snapshot: null,
        },
      ],
    };
    open('weekly-status');
    expect(await screen.findByRole('heading', { name: 'Week of Mon 12/7' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Draft this week' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Highlights')).toHaveAttribute('readonly');
  });
});

describe('History tab', () => {
  const line = (revision: number, by: string, via: string, changes: object[]) => ({
    projectId: 'p1',
    revision,
    by,
    at: `2026-12-0${revision}T10:00:00Z`,
    via,
    changes,
  });

  it('lists changes newest first, with names for tasks, and filters them', async () => {
    const user = userEvent.setup();
    const t = testProject().tasks[0]!;
    history = [
      line(1, 'avery', 'ui', [{ path: '', old: null, new: 'created' }]),
      line(2, 'blake', 'ui', [{ path: `tasks[${t.id}].loe`, old: 2, new: 5 }]),
      line(3, 'avery', 'mcp', [{ path: 'description', old: '', new: 'Hello' }]),
    ];
    open('history');
    const rows = await screen.findAllByRole('row');
    expect(rows[1]).toHaveTextContent('Description');
    expect(rows[1]).toHaveTextContent('mcp');
    expect(screen.getByText(`Task ${t.code} · Estimate`)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Who'), 'blake');
    expect(screen.queryByText('Description')).not.toBeInTheDocument();
    expect(screen.getByText(`Task ${t.code} · Estimate`)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Who'), '');
    await user.selectOptions(screen.getByLabelText('How'), 'mcp');
    expect(screen.getAllByRole('row')).toHaveLength(2);
    await user.selectOptions(screen.getByLabelText('How'), '');
    await user.type(screen.getByLabelText('Search'), 'created');
    expect(screen.getAllByRole('row')).toHaveLength(2);
  });

  it('is open to a viewer', async () => {
    me = { alias: 'casey', name: 'Casey', email: 'c@example.test', isAdmin: false };
    history = [line(1, 'avery', 'ui', [{ path: '', old: null, new: 'created' }])];
    open('history');
    expect(await screen.findByRole('table', { name: 'History' })).toBeInTheDocument();
  });
});
