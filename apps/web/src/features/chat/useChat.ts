import type { ChatEvent } from '@planner/schema';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useMatch } from 'react-router-dom';
import { sendChat } from '@/api/chat';
import { useMe } from '@/features/session/useSession';
import { useChatStore, type Message } from './chatStore';
import { historyOf } from './history';

function withEvent(m: Message, event: ChatEvent): Message {
  if (event.type === 'text') return { ...m, text: m.text + event.text };
  if (event.type === 'error') return { ...m, error: event.message };
  if (event.type === 'proposal')
    return { ...m, proposals: [...m.proposals, { proposal: event.proposal, state: 'open' }] };
  return m;
}

export function useChat() {
  const alias = useMe().data?.alias ?? null;
  const projectId = useMatch('/projects/:id/*')?.params.id;
  const { messages, owner, add, update, reset } = useChatStore();
  const stop = useRef<AbortController | null>(null);

  useEffect(() => {
    if (alias && owner !== alias) reset(alias);
  }, [alias, owner, reset]);

  const send = useMutation({
    mutationFn: async (text: string) => {
      const asked: Message = { role: 'user', text, proposals: [] };
      const history = historyOf([...useChatStore.getState().messages, asked]);
      add(asked, { role: 'assistant', text: '', proposals: [] });
      const reply = useChatStore.getState().messages.length - 1;
      stop.current = new AbortController();
      try {
        await sendChat(
          { messages: history, projectId },
          (event) => update(reply, (m) => withEvent(m, event)),
          stop.current.signal,
        );
      } catch (e) {
        update(reply, (m) => ({ ...m, error: (e as Error).message }));
      }
    },
  });

  return {
    messages: owner === alias ? messages : [],
    busy: send.isPending,
    send: (text: string) => send.mutate(text),
    clear: () => {
      stop.current?.abort();
      reset(alias);
    },
  };
}
