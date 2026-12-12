import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyProposal, sendChat } from '@/api/chat';
import { renderWithProviders } from '@/testing';
import { ChatPanel } from './ChatPanel';
import { useChatStore } from './chatStore';

vi.mock('@/api/chat', () => ({ sendChat: vi.fn(), applyProposal: vi.fn() }));
vi.mock('@/features/session/useSession', () => ({ useMe: () => ({ data: { alias: 'avery' } }) }));

const outcome = {
  summary: 'CP-1.01: status → Done',
  changes: [{ path: 'tasks[t1].status', old: 'In progress', new: 'Done' }],
  moved: [],
  warnings: [],
};
const proposal = (id: string) => ({ id, expiresAt: '2026-12-07T12:15:00Z', outcome });

async function ask(text: string) {
  const user = userEvent.setup();
  renderWithProviders(<ChatPanel />);
  await user.click(screen.getByRole('button', { name: 'Chat' }));
  await user.type(screen.getByLabelText('Message'), `${text}{Enter}`);
  return user;
}

describe('the chat panel', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    useChatStore.setState({ open: false, owner: null, messages: [] });
    vi.mocked(sendChat).mockImplementation(async (_input, onEvent) => {
      onEvent({ type: 'text', text: 'Here is the change.' });
      onEvent({ type: 'proposal', proposal: proposal('one') });
      onEvent({ type: 'done' });
    });
  });

  it('shows the reply and the proposed change, and applies it only on click', async () => {
    vi.mocked(applyProposal).mockResolvedValue({ applied: true, outcome });
    const user = await ask('mark CP-1.01 done');
    expect(await screen.findByText('Here is the change.')).toBeInTheDocument();
    expect(screen.getByText('tasks status: In progress → Done')).toBeInTheDocument();
    expect(applyProposal).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText('Applied')).toBeInTheDocument();
    expect(applyProposal).toHaveBeenCalledWith('one');
  });

  it('offers the new preview when the old one is out of date', async () => {
    vi.mocked(applyProposal).mockResolvedValue({
      applied: false,
      reason: 'Someone changed it since you were shown this.',
      preview: proposal('two'),
    });
    const user = await ask('mark it done');
    await user.click(await screen.findByRole('button', { name: 'Apply' }));
    expect(await screen.findByText(/Nothing was changed. Someone changed it/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Apply' })).toHaveLength(1));
  });

  it('cancels without calling the server, and tells the assistant next time', async () => {
    const user = await ask('mark it done');
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
    expect(applyProposal).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('Message'), 'thanks{Enter}');
    const sent = vi.mocked(sendChat).mock.calls[1]![0].messages;
    expect(sent[1]!.text).toContain('cancelled by the person');
  });
});
