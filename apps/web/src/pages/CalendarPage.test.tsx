import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { setToken } from '@/api/token';
import { useSessionStore } from '@/features/session/sessionStore';
import { renderWithProviders } from '@/testing';
import { CalendarPage } from '@/pages/CalendarPage';

let me = { alias: 'dana', name: 'Dana', email: 'd@example.test', isAdmin: false };
let posted: unknown = null;
const people = [
  { alias: 'casey', name: 'Casey Ford', email: 'c@example.test' },
  { alias: 'dana', name: 'Dana Reyes', email: 'd@example.test' },
];
// What the server sends Dana: her own entry in full, Casey's with the details removed.
const danaView = {
  id: 'o1',
  alias: 'dana',
  from: '2026-12-14',
  to: '2026-12-18',
  countsAsUnavailable: true,
  type: 'PTO',
  note: 'Dentist',
};
const caseyHidden = {
  id: 'o2',
  alias: 'casey',
  from: '2026-12-09',
  to: '2026-12-10',
  countsAsUnavailable: true,
};
let timeOff: unknown[] = [];

const server = setupServer(
  http.get('/api/me', () => HttpResponse.json(me)),
  http.get('/api/people', () => HttpResponse.json({ schemaVersion: 1, people })),
  http.get('/api/calendar', () =>
    HttpResponse.json({
      timeOff,
      holidays: [{ date: '2026-12-25', name: 'Christmas Day', removed: false, added: false }],
      blockedWindows: [
        { id: 'w1', name: 'Code freeze', from: '2026-12-20', to: '2026-12-31', note: '' },
      ],
    }),
  ),
  http.post('/api/calendar/time-off', async ({ request }) => {
    posted = await request.json();
    return HttpResponse.json({ timeOff: { ...(posted as object), id: 'new' } }, { status: 201 });
  }),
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
);
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
beforeEach(() => {
  setToken('dev:dana');
  useSessionStore.setState({ token: 'dev:dana' });
  me = { alias: 'dana', name: 'Dana', email: 'd@example.test', isAdmin: false };
  timeOff = [danaView, caseyHidden];
  posted = null;
});

describe('Calendar page', () => {
  it('shows a teammate’s dates and availability, but not their type or note', async () => {
    renderWithProviders(<CalendarPage />, '/calendar');
    const casey = await screen.findByRole('list', { name: 'Casey Ford: time off' });
    expect(within(casey).getByText('Unavailable')).toBeInTheDocument();
    expect(within(casey).queryByText(/PTO|Dentist/)).not.toBeInTheDocument();
    expect(within(casey).getByText(/Wed 12\/9 to Thu 12\/10/)).toBeInTheDocument();
  });

  it('shows you the type and note on your own entries, and lets you edit only those', async () => {
    renderWithProviders(<CalendarPage />, '/calendar');
    const own = await screen.findByRole('list', { name: 'Dana Reyes: time off' });
    expect(within(own).getByText('PTO: Dentist')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Edit$/ })).toHaveLength(1);
  });

  it('shows an admin everyone’s details and lets them edit every entry', async () => {
    me = { ...me, alias: 'avery', isAdmin: true };
    timeOff = [
      danaView,
      { ...caseyHidden, type: 'On-call', note: 'Pager', countsAsUnavailable: false },
    ];
    renderWithProviders(<CalendarPage />, '/calendar');
    expect(await screen.findByText('On-call: Pager')).toBeInTheDocument();
    expect(screen.getByText('PTO: Dentist')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Edit$/ })).toHaveLength(2);
  });

  it('adds time off with a note', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CalendarPage />, '/calendar');
    await user.click(await screen.findByRole('button', { name: 'Add time off' }));
    await user.type(screen.getByLabelText(/^Note/), 'Long weekend');
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Add time off' }),
    );
    expect(await screen.findByRole('list', { name: 'Dana Reyes: time off' })).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(posted).toMatchObject({
        alias: 'dana',
        type: 'PTO',
        from: '2026-12-07',
        to: '2026-12-07',
        note: 'Long weekend',
        countsAsUnavailable: true,
      }),
    );
  });

  it('rejects an end date before the start date', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CalendarPage />, '/calendar');
    await user.click(await screen.findByRole('button', { name: 'Add time off' }));
    await user.clear(screen.getByLabelText('To'));
    await user.type(screen.getByLabelText('To'), '2026-12-01');
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Add time off' }));
    expect(
      await screen.findByText('The end date must be on or after the start date'),
    ).toBeInTheDocument();
    expect(posted).toBeNull();
  });

  it('lists holidays and blocked windows, with admin controls only for admins', async () => {
    renderWithProviders(<CalendarPage />, '/calendar');
    expect(await screen.findByText(/Fri 12\/25: Christmas Day/)).toBeInTheDocument();
    expect(screen.getByText(/Code freeze: Sun 12\/20 to Thu 12\/31/)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Add holiday|Add window/ }),
    ).not.toBeInTheDocument();
  });
});
