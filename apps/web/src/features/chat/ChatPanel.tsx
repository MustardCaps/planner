import * as Dialog from '@radix-ui/react-dialog';
import { ChatForm } from './ChatForm';
import { ChatMessage } from './ChatMessage';
import { useChatStore } from './chatStore';
import { useChat } from './useChat';

/** The button in the header and the side panel it opens. The page stays usable beside it. */
export function ChatPanel() {
  const open = useChatStore((s) => s.open);
  const setOpen = useChatStore((s) => s.setOpen);
  const { messages, busy, send, clear } = useChat();
  return (
    <Dialog.Root open={open} onOpenChange={setOpen} modal={false}>
      <Dialog.Trigger className="rounded border border-slate-300 px-3 py-1 text-sm">
        Chat
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Content
          onInteractOutside={(e) => e.preventDefault()}
          className="fixed bottom-0 right-0 top-0 z-30 flex w-full max-w-sm flex-col border-l border-slate-200 bg-white shadow-xl"
        >
          <header className="flex items-center justify-between border-b border-slate-200 p-3">
            <Dialog.Title className="font-semibold">Chat</Dialog.Title>
            <span className="flex gap-3 text-sm text-slate-600">
              <button type="button" onClick={clear}>
                Clear
              </button>
              <Dialog.Close>Close</Dialog.Close>
            </span>
          </header>
          <Dialog.Description className="px-3 pt-2 text-xs text-slate-600">
            Ask about your projects. Nothing changes until you click Apply.
          </Dialog.Description>
          <ul aria-live="polite" className="flex-1 space-y-3 overflow-y-auto p-3">
            {messages.map((m, i) => (
              <ChatMessage
                key={i}
                index={i}
                message={m}
                pending={busy && i === messages.length - 1}
              />
            ))}
          </ul>
          <ChatForm busy={busy} onSend={send} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
