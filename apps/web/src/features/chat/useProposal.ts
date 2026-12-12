import { useMutation, useQueryClient } from '@tanstack/react-query';
import { applyProposal } from '@/api/chat';
import { useChatStore, type ProposalItem } from './chatStore';

/** Apply and Cancel for one proposed change, shown in the message at `index`. */
export function useProposal(index: number, id: string) {
  const update = useChatStore((s) => s.update);
  const queryClient = useQueryClient();
  const change = (patch: Partial<ProposalItem>, added: ProposalItem[] = []) =>
    update(index, (m) => ({
      ...m,
      proposals: [
        ...m.proposals.map((p) => (p.proposal.id === id ? { ...p, ...patch } : p)),
        ...added,
      ],
    }));

  const apply = useMutation({
    mutationFn: () => applyProposal(id),
    onMutate: () => change({ state: 'applying', note: undefined }),
    onSuccess: async (result) => {
      if (result.applied) {
        change({ state: 'applied' });
        await queryClient.invalidateQueries();
        return;
      }
      change(
        { state: 'replaced', note: `Nothing was changed. ${result.reason}` },
        result.preview ? [{ proposal: result.preview, state: 'open' }] : [],
      );
    },
    onError: (e) => change({ state: 'open', note: e.message }),
  });

  return { apply: () => apply.mutate(), cancel: () => change({ state: 'cancelled' }) };
}
