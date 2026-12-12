import type { Proposal } from '@planner/schema';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface ProposalItem {
  proposal: Proposal;
  state: 'open' | 'applying' | 'applied' | 'cancelled' | 'replaced';
  note?: string;
}
export interface Message {
  role: 'user' | 'assistant';
  text: string;
  proposals: ProposalItem[];
  error?: string;
}

interface ChatState {
  open: boolean;
  /** Whose conversation this is, so another person in the same tab starts fresh. */
  owner: string | null;
  messages: Message[];
  setOpen: (open: boolean) => void;
  reset: (owner: string | null) => void;
  add: (...messages: Message[]) => void;
  /** Changes the message at `index`, if it is still there. */
  update: (index: number, change: (m: Message) => Message) => void;
}

/** The conversation lives only in this browser session: the server keeps nothing. */
export const useChatStore = create<ChatState>()(
  persist(
    (set) => ({
      open: false,
      owner: null,
      messages: [],
      setOpen: (open) => set({ open }),
      reset: (owner) => set({ owner, messages: [] }),
      add: (...added) => set((s) => ({ messages: [...s.messages, ...added] })),
      update: (index, change) =>
        set((s) => ({ messages: s.messages.map((m, i) => (i === index ? change(m) : m)) })),
    }),
    {
      name: 'planner-chat',
      storage: createJSONStorage(() => sessionStorage),
      partialize: ({ owner, messages }) => ({ owner, messages }),
    },
  ),
);
