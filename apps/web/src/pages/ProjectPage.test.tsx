import type { Project } from '@planner/schema';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { setToken } from '@/api/token';
import { useSessionStore } from '@/features/session/sessionStore';
import { testProject } from '@/features/workplan/testProject';
import { usePlanDraft } from '@/features/workplan/usePlanDraft';
import { NO_FILTERS, useWorkPlanUi } from '@/features/workplan/useWorkPlanUi';
import { renderWithProviders } from '@/testing';
import { ProjectPage } from '@/pages/ProjectPage';

let me = { alias: 'dana', name: 'Dana', email: 'd@example.test', isAdmin: false };
let stored: Project;
let saved: { body: Project; ifMatch: string | null }[] = [];
let conflict = false;

const people = ['avery', 'blake', 'casey', 'dana'].map((alias) => ({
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
  http.get('/api/projects/p1', () =>
    HttpResponse.json({ project: stored, computed: null }, { headers: { ETag: '"e1"' } }),
  ),
  http.put('/api/projects/p1', async ({ request }) => {
    if (conflict) return HttpResponse.json({ error: 'Someone else changed this' }, { status: 409 });
    const body = (await request.json()) as Project;
    saved.push({ body, ifMatch: request.headers.get('if-match') });
    stored = { ...stored, ...body, revision: stored.revision + 1 };
    return HttpResponse.json({ project: stored, warnings: [] }, { headers: { ETag: '"e2"' } });
  }),
  http.get('/api/projects', () => HttpResponse.json({ projects: [] })),
);
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
beforeEach(() => {
  setToken('dev:dana');
  useSessionStore.setState({ token: 'dev:dana' });
  me = { alias: 'dana', name: 'Dana', email: 'd@example.test', isAdmin: false };
  stored = testProject();
  saved = [];
  conflict = false;
  usePlanDraft.getState().discard();
  useWorkPlanUi.setState({
    selectedTaskId: null,
    collapsed: [],
    groupBy: 'workstream',
    filters: NO_FILTERS,
  });
});

const open = () =>
  renderWithProviders(
    <Routes>
      <Route path="/projects/:id/*" element={<ProjectPage />} />
    </Routes>,
    '/projects/p1/work-plan',
  );
const grid = () => screen.findByRole('table', { name: 'Work plan' });
const rowOf = async (text: string) =>
  within(await grid())
    .getAllByRole('row')
    .find((r) => within(r).queryByText(text))!;

describe('the project page', () => {
  it('shows all eight tabs', async () => {
    open();
    const nav = await screen.findByRole('navigation', { name: 'Project sections' });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual([
      'Summary',
      'Work Plan',
      'Milestones',
      'Resources',
      'RAID',
      'Weekly Status',
      'History',
      'Settings',
    ]);
  });
});

describe('the work plan grid', () => {
  it('shows groups with counts, and dates worked out in the browser', async () => {
    open();
    expect(await screen.findByRole('button', { name: /1\. Design/ })).toHaveTextContent(
      '3 tasks · 1 done',
    );
    const row = await rowOf('Visual design');
    // Blake finishes CP-1.01 (2 days left, from today Mon 12/7) on Tue 12/8, so design starts Wed 12/9.
    expect(await within(row).findByText('12/9 – 12/16')).toBeInTheDocument();
    expect(within(row).getByText('CP-1.01')).toBeInTheDocument();
  });

  it('collapses and expands a group', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('button', { name: /1\. Design/ }));
    expect(screen.queryByText('Visual design')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Expand all' }));
    expect(await screen.findByText('Visual design')).toBeInTheDocument();
  });

  it('filters by status and says when a task has no forecast', async () => {
    stored = testProject({
      tasks: testProject().tasks.map((t) => (t.code === 'CP-1.02' ? { ...t, loe: null } : t)),
    });
    const user = userEvent.setup();
    open();
    const row = await rowOf('Visual design');
    expect(await within(row).findByText('No forecast')).toBeInTheDocument();
    expect(within(row).getByText(/CP-1\.02 has no estimate/)).toBeInTheDocument();
    // Dependents are not left blank either.
    const dependent = await rowOf('Dashboard screens');
    expect(within(dependent).getByText(/CP-1\.02 has no estimate/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Status'), 'Done');
    expect(screen.queryByText('Visual design')).not.toBeInTheDocument();
    expect(screen.getByText('Kickoff meeting')).toBeInTheDocument();
  });

  it('draws the chart with a bar for each scheduled task', async () => {
    open();
    expect(
      await screen.findByRole('button', {
        name: /^CP-1\.02 Visual design, Wed 12\/9 to Wed 12\/16/,
      }),
    ).toBeInTheDocument();
  });
});

describe('editing', () => {
  it('lets an editor add tasks, link them and sees dates appear, then saves automatically', async () => {
    stored = testProject({ tasks: [], workstreams: [], milestones: [], launchMilestoneId: null });
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('button', { name: '+ Task' }));
    const panel = await screen.findByRole('complementary', { name: 'Task details' });
    const name = within(panel).getByLabelText('Name');
    await user.clear(name);
    await user.type(name, 'Draft');
    await user.type(within(panel).getByLabelText(/Estimate/), '2');
    await user.selectOptions(within(panel).getByLabelText('Owner'), 'avery');
    expect(await within(await grid()).findByText('12/7 – 12/8')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '+ Task' }));
    const second = within(await screen.findByRole('complementary', { name: 'Task details' }));
    await user.type(second.getByLabelText(/Estimate/), '3');
    await user.selectOptions(second.getByLabelText('Owner'), 'avery');
    await user.type(second.getByLabelText('Search tasks to add as a predecessor'), 'Draft');
    await user.click(await second.findByRole('button', { name: /Draft/ }));
    expect(await within(await grid()).findByText('12/9 – 12/11')).toBeInTheDocument();

    await vi.waitFor(() => expect(saved).toHaveLength(1), { timeout: 4000 });
    expect(saved[0]!.ifMatch).toBe('"e1"');
    expect(saved[0]!.body.tasks.map((t) => t.name)).toEqual(['Draft', 'New task']);
    expect(await screen.findByText('All changes saved')).toBeInTheDocument();
  });

  it('turns dependents into "Earliest possible" when an estimate is removed', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('button', { name: 'Visual design' }));
    const panel = within(await screen.findByRole('complementary', { name: 'Task details' }));
    await user.clear(panel.getByLabelText(/Estimate/));
    const own = await rowOf('Visual design');
    expect(await within(own).findByText('No forecast')).toBeInTheDocument();
    const dependent = await rowOf('Dashboard screens');
    expect(await within(dependent).findByText(/Earliest possible/)).toBeInTheDocument();
    expect(within(dependent).getByText(/CP-1\.02 has no estimate/)).toBeInTheDocument();
  });

  it('refuses a predecessor that would make a loop', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('button', { name: 'Research and wireframes' }));
    const panel = within(await screen.findByRole('complementary', { name: 'Task details' }));
    await user.type(panel.getByLabelText('Search tasks to add as a predecessor'), 'CP-1.02');
    expect(panel.queryByRole('button', { name: /CP-1\.02 Visual design/ })).not.toBeInTheDocument();
  });

  it('shows the forecast and the reason in the panel', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('button', { name: 'Visual design' }));
    const panel = within(await screen.findByRole('complementary', { name: 'Task details' }));
    expect(await panel.findByText(/Earliest start is Wed 12\/9/)).toBeInTheDocument();
  });

  it('asks to reload when someone else saved first', async () => {
    conflict = true;
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('button', { name: 'Visual design' }));
    const panel = within(await screen.findByRole('complementary', { name: 'Task details' }));
    await user.type(panel.getByLabelText('Name'), '!');
    expect(
      await screen.findByRole(
        'dialog',
        { name: 'Someone else changed this plan' },
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();
  });
});

describe('the chart', () => {
  const drag = (bar: HTMLElement, pixels: number, shiftKey = false) => {
    fireEvent.pointerDown(bar, { clientX: 100, pointerId: 1, shiftKey });
    fireEvent.pointerMove(bar, { clientX: 100 + pixels, pointerId: 1 });
    fireEvent.pointerUp(bar, { clientX: 100 + pixels, pointerId: 1 });
  };
  const barOf = () => screen.findByRole('button', { name: /^CP-1\.02 Visual design/ });

  it('pins the start when a bar is dragged', async () => {
    open();
    drag(await barOf(), 20); // 10 px a day at week zoom: two days
    expect(
      await within(await rowOf('Visual design')).findByText('12/11 – 12/18'),
    ).toBeInTheDocument();
    await vi.waitFor(() => expect(saved).toHaveLength(1), { timeout: 4000 });
    expect(saved[0]!.body.tasks.find((t) => t.code === 'CP-1.02')!.start).toEqual({
      mode: 'pinned',
      date: '2026-12-11',
    });
  });

  it('pins the end instead when Shift is held', async () => {
    open();
    drag(await barOf(), 20, true);
    expect(
      await within(await rowOf('Visual design')).findByText('12/9 – 12/18'),
    ).toBeInTheDocument();
  });

  it('opens the task when a bar is clicked without moving', async () => {
    open();
    drag(await barOf(), 0);
    expect(await screen.findByRole('complementary', { name: 'Task details' })).toBeInTheDocument();
  });
});

describe('a viewer', () => {
  it("can read the plan but can't change anything", async () => {
    me = { alias: 'casey', name: 'Casey', email: 'c@example.test', isAdmin: false };
    const user = userEvent.setup();
    open();
    expect(await screen.findByRole('button', { name: /1\. Design/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ Task' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ Workstream' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Visual design' }));
    const panel = within(await screen.findByRole('complementary', { name: 'Task details' }));
    expect(panel.getByText(/view this plan but not change it/)).toBeInTheDocument();
    expect(panel.getByLabelText('Name')).toBeDisabled();
    expect(panel.queryByRole('button', { name: 'Delete task' })).not.toBeInTheDocument();
  });

  it('cannot move a bar', async () => {
    me = { alias: 'casey', name: 'Casey', email: 'c@example.test', isAdmin: false };
    open();
    const bar = await screen.findByRole('button', { name: /^CP-1\.02 Visual design/ });
    fireEvent.pointerDown(bar, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(bar, { clientX: 140, pointerId: 1 });
    fireEvent.pointerUp(bar, { clientX: 140, pointerId: 1 });
    expect(within(await rowOf('Visual design')).getByText('12/9 – 12/16')).toBeInTheDocument();
    expect(saved).toHaveLength(0);
  });
});
