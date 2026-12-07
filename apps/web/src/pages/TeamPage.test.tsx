import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { setToken } from '@/api/token';
import { useSessionStore } from '@/features/session/sessionStore';
import { renderWithProviders } from '@/testing';
import { TeamPage } from '@/pages/TeamPage';

let me = { alias: 'dana', name: 'Dana', email: 'd@example.test', isAdmin: false };
let searchable = false;
let posted: unknown = null;
const people = [
  { alias: 'casey', name: 'Casey Ford', email: 'c@example.test' },
  { alias: 'dana', name: 'Dana Reyes', email: 'd@example.test' },
];

const server = setupServer(
  http.get('/api/me', () => HttpResponse.json(me)),
  http.get('/api/people', () => HttpResponse.json({ schemaVersion: 1, people })),
  http.get('/api/people/search', () =>
    HttpResponse.json({
      searchable,
      results: [{ alias: 'sam', name: 'Sam Ito', email: 's@example.test' }],
    }),
  ),
  http.post('/api/people', async ({ request }) => {
    posted = await request.json();
    return HttpResponse.json({ person: posted }, { status: 201 });
  }),
  http.get('/api/config/public', () =>
    HttpResponse.json({
      org: { name: 'Example', shortName: 'Ex', logoUrl: null, theme: { accent: '#5b5bd6' } },
      features: { mcp: false, chatbot: false },
      auth: { adapter: 'dev-stub' },
      directory: { searchable },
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
  searchable = false;
  posted = null;
});

describe('Team page', () => {
  it('lists everyone with their email, and lets you edit only yourself', async () => {
    renderWithProviders(<TeamPage />, '/team');
    expect(await screen.findByText('c@example.test')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit Dana Reyes' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Casey Ford' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument();
  });

  it('lets an admin edit and remove anyone', async () => {
    me = { ...me, alias: 'avery', isAdmin: true };
    renderWithProviders(<TeamPage />, '/team');
    expect(await screen.findByRole('button', { name: 'Edit Casey Ford' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Casey Ford' })).toBeInTheDocument();
  });

  it('adds a person', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TeamPage />, '/team');
    await user.click(await screen.findByRole('button', { name: 'Add person' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Alias'), 'sam');
    await user.type(within(dialog).getByLabelText('Name'), 'Sam Ito');
    await user.type(within(dialog).getByLabelText('Email'), 's@example.test');
    await user.click(within(dialog).getByRole('button', { name: 'Add person' }));
    await vi.waitFor(() =>
      expect(posted).toEqual({ alias: 'sam', name: 'Sam Ito', email: 's@example.test' }),
    );
  });

  it('fills in the alias and name from just an email address', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TeamPage />, '/team');
    await user.click(await screen.findByRole('button', { name: 'Add person' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Email'), 'jane.doe@example.test');
    expect(within(dialog).getByLabelText('Alias')).toHaveValue('jane.doe');
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Jane Doe');
    await user.click(within(dialog).getByRole('button', { name: 'Add person' }));
    await vi.waitFor(() =>
      expect(posted).toEqual({
        alias: 'jane.doe',
        name: 'Jane Doe',
        email: 'jane.doe@example.test',
      }),
    );
  });

  it('checks the alias before sending it', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TeamPage />, '/team');
    await user.click(await screen.findByRole('button', { name: 'Add person' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Alias'), 'Not Valid');
    await user.type(within(dialog).getByLabelText('Name'), 'X');
    await user.type(within(dialog).getByLabelText('Email'), 'x@example.test');
    await user.click(within(dialog).getByRole('button', { name: 'Add person' }));
    expect(await within(dialog).findByText(/Use lowercase letters/)).toBeInTheDocument();
    expect(posted).toBeNull();
  });

  it('offers directory search only when a directory is configured', async () => {
    const { unmount } = renderWithProviders(<TeamPage />, '/team');
    await screen.findByText('c@example.test');
    expect(screen.queryByLabelText('Search the company directory')).not.toBeInTheDocument();
    unmount();

    searchable = true;
    const user = userEvent.setup();
    renderWithProviders(<TeamPage />, '/team');
    await user.type(await screen.findByLabelText('Search the company directory'), 'sam');
    expect(await screen.findByText('Sam Ito (sam)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add Sam Ito' }));
    await vi.waitFor(() => expect(posted).toMatchObject({ alias: 'sam' }));
  });
});
