import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setToken } from '@/api/token';
import { useSessionStore } from '@/features/session/sessionStore';
import { useUiStore } from '@/store/ui';
import { renderWithProviders } from '@/testing';
import { ProjectsPage } from '@/pages/ProjectsPage';

const card = (
  id: string,
  name: string,
  owner: string,
  isPrivate: boolean,
  membership: string | null,
) => ({ id, name, ownerAlias: owner, isPrivate, membership });
let me = { alias: 'olive', name: 'Olive', email: 'o@example.test', isAdmin: false };
const defaultCards = () => [
  card('1', 'Portal', 'olive', false, 'owner'),
  card('2', 'Secret', 'olive', true, 'owner'),
  card('3', 'Other', 'sam', false, null),
];
let cards = defaultCards();

const server = setupServer(
  http.get('/api/me', () => HttpResponse.json(me)),
  http.get('/api/projects', () => HttpResponse.json({ projects: cards })),
  http.get('/api/config/public', () =>
    HttpResponse.json({
      org: { name: 'Example', shortName: 'Ex', logoUrl: null, theme: { accent: '#5b5bd6' } },
      features: { mcp: false, chatbot: false },
      auth: { adapter: 'dev-stub' },
      devUsers: [],
      today: '2026-12-06',
    }),
  ),
);
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
beforeEach(() => {
  setToken('dev:olive');
  useSessionStore.setState({ token: 'dev:olive' });
  useUiStore.setState({ projectsFilter: 'all' });
  cards = defaultCards();
  me = { alias: 'olive', name: 'Olive', email: 'o@example.test', isAdmin: false };
});

describe('Projects page', () => {
  it('shows cards with a lock for private projects', async () => {
    renderWithProviders(<ProjectsPage />);
    expect(await screen.findByText('Portal')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Private project' })).toBeInTheDocument();
    expect(screen.getByText('Other')).toBeInTheDocument();
  });

  it('Mine hides projects you are not on', async () => {
    renderWithProviders(<ProjectsPage />);
    await screen.findByText('Portal');
    await userEvent.click(screen.getByRole('button', { name: 'Mine' }));
    expect(screen.queryByText('Other')).not.toBeInTheDocument();
    expect(screen.getByText('Secret')).toBeInTheDocument();
  });

  it('offers Sharing only on projects you own', async () => {
    renderWithProviders(<ProjectsPage />);
    await screen.findByText('Portal');
    expect(screen.getAllByRole('button', { name: 'Sharing' })).toHaveLength(2); // Portal and Secret, not Other
  });

  it('offers Sharing on every card to an admin', async () => {
    me = { ...me, alias: 'root', isAdmin: true };
    renderWithProviders(<ProjectsPage />);
    await screen.findByText('Portal');
    expect(await screen.findAllByRole('button', { name: 'Sharing' })).toHaveLength(3);
  });

  it('offers no Sharing action to a viewer', async () => {
    cards = [card('3', 'Other', 'sam', true, 'viewer')];
    me = { ...me, alias: 'vic' };
    renderWithProviders(<ProjectsPage />);
    await screen.findByText('Other');
    expect(screen.queryByRole('button', { name: 'Sharing' })).not.toBeInTheDocument();
  });

  it('keeps the list after the projects are refreshed (regression: the idle sharing query shared its key)', async () => {
    const { queryClient } = renderWithProviders(<ProjectsPage />);
    await screen.findByText('Portal');
    await queryClient.invalidateQueries({ queryKey: ['projects'] }); // what creating a project does
    expect(await screen.findByText('Portal')).toBeInTheDocument();
    expect(screen.queryByText('Could not load projects.')).not.toBeInTheDocument();
  });

  it('shows an empty state', async () => {
    cards = [];
    renderWithProviders(<ProjectsPage />);
    expect(await screen.findByText(/No projects yet/)).toBeInTheDocument();
  });
});
