import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { setToken } from '@/api/token';
import { useSessionStore } from '@/features/session/sessionStore';
import { renderWithProviders } from '@/testing';
import { AdminPage } from '@/pages/AdminPage';

let me = { alias: 'avery', name: 'Avery', email: 'a@example.test', isAdmin: true };
let trash: {
  id: string;
  name: string;
  ownerAlias: string;
  deletedAt: string;
  deletedBy: string;
}[] = [];
let saved: { body: unknown; ifMatch: string | null }[] = [];
let restored: string[] = [];
let reindexed = 0;
const people = ['avery', 'blake', 'casey'].map((alias) => ({
  alias,
  name: alias[0]!.toUpperCase() + alias.slice(1),
  email: `${alias}@example.test`,
}));

const server = setupServer(
  http.get('/api/me', () => HttpResponse.json(me)),
  http.get('/api/people', () => HttpResponse.json({ schemaVersion: 1, people })),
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
  http.get('/api/admin/settings', () =>
    HttpResponse.json({
      settings: { schemaVersion: 1, admins: ['blake'], health: { redAfterWorkingDays: 5 } },
      config: { admins: { aliases: ['avery'], group: null } },
      etag: 'abc',
    }),
  ),
  http.put('/api/admin/settings', async ({ request }) => {
    saved.push({ body: await request.json(), ifMatch: request.headers.get('if-match') });
    return HttpResponse.json({
      settings: {
        schemaVersion: 1,
        admins: ['blake', 'casey'],
        health: { redAfterWorkingDays: 3 },
      },
      etag: 'def',
    });
  }),
  http.get('/api/admin/trash', () => HttpResponse.json({ trash })),
  http.post('/api/admin/trash/:id/restore', ({ params }) => {
    restored.push(String(params.id));
    trash = [];
    return new HttpResponse(null, { status: 204 });
  }),
  http.post('/api/admin/reindex', () => {
    reindexed += 1;
    return HttpResponse.json({ ok: true });
  }),
  http.get('/api/projects', () => HttpResponse.json({ projects: [] })),
);
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
beforeEach(() => {
  setToken('dev:avery');
  useSessionStore.setState({ token: 'dev:avery' });
  me = { alias: 'avery', name: 'Avery', email: 'a@example.test', isAdmin: true };
  trash = [
    {
      id: 'old',
      name: 'Old Portal',
      ownerAlias: 'blake',
      deletedAt: '2026-12-01T10:00:00Z',
      deletedBy: 'blake',
    },
  ];
  saved = [];
  restored = [];
  reindexed = 0;
});

describe('Admin page', () => {
  it('is for admins only', async () => {
    me = { ...me, alias: 'casey', isAdmin: false };
    renderWithProviders(<AdminPage />, '/admin');
    expect(await screen.findByRole('alert')).toHaveTextContent('Only planner admins');
  });

  it('shows who is an admin and saves a change with the ETag it loaded', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminPage />, '/admin');
    expect(
      await screen.findByText(/Always admins, from the configuration: Avery/),
    ).toBeInTheDocument();
    expect(await screen.findByLabelText('Blake')).toBeChecked();
    expect(screen.getByLabelText('Casey')).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Save settings' })).toBeDisabled();

    await user.click(screen.getByLabelText('Casey'));
    const days = screen.getByLabelText(/Red when the launch is more than/);
    await user.clear(days);
    await user.type(days, '3');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    await vi.waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toEqual({
      body: { admins: ['blake', 'casey'], health: { redAfterWorkingDays: 3 } },
      ifMatch: '"abc"',
    });
  });

  it('rejects a health threshold that is not a whole number of days', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminPage />, '/admin');
    const days = await screen.findByLabelText(/Red when the launch is more than/);
    await user.clear(days);
    await user.type(days, '2.5');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    expect(await screen.findByText('Whole days only')).toBeInTheDocument();
    expect(saved).toHaveLength(0);
  });

  it('lists deleted projects and restores one', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminPage />, '/admin');
    const table = await screen.findByRole('table', { name: 'Trash' });
    expect(within(table).getByText('Old Portal')).toBeInTheDocument();
    await user.click(within(table).getByRole('button', { name: 'Restore Old Portal' }));
    expect(await screen.findByText('The trash is empty.')).toBeInTheDocument();
    expect(restored).toEqual(['old']);
  });

  it('rebuilds the index', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminPage />, '/admin');
    await user.click(await screen.findByRole('button', { name: 'Rebuild index' }));
    expect(await screen.findByText('Rebuilt')).toBeInTheDocument();
    expect(reindexed).toBe(1);
  });
});
