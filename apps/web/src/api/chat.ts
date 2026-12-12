import { applyResult, chatEvent, type ChatEvent, type ChatInput } from '@planner/schema';
import { http } from './client';

/**
 * POST /chat. The reply is one JSON event per line; each is handed on as soon as it arrives
 * (or all together at the end, on hosts that answer in one piece).
 */
export async function sendChat(
  input: ChatInput,
  onEvent: (event: ChatEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  let read = 0;
  const take = (text: string) => {
    for (let end = text.indexOf('\n', read); end >= 0; end = text.indexOf('\n', read)) {
      onEvent(chatEvent.parse(JSON.parse(text.slice(read, end))));
      read = end + 1;
    }
  };
  const res = await http.post<string>('/chat', input, {
    signal,
    responseType: 'text',
    onDownloadProgress: (progress) => {
      const xhr = progress.event?.target as XMLHttpRequest | undefined;
      // An error reply is not a list of events; the interceptor words it.
      if (xhr?.status === 200) take(xhr.responseText);
    },
  });
  take(res.data);
}

export async function applyProposal(id: string) {
  return applyResult.parse((await http.post(`/previews/${id}/apply`)).data);
}
