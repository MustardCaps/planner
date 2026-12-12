import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

const schema = z.object({ text: z.string().trim().min(1).max(20000) });

export function ChatForm({ busy, onSend }: { busy: boolean; onSend: (text: string) => void }) {
  const { register, handleSubmit, reset } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { text: '' },
  });
  const submit = handleSubmit(({ text }) => {
    if (busy) return;
    onSend(text);
    reset();
  });
  return (
    <form onSubmit={submit} className="flex gap-2 border-t border-slate-200 p-3">
      <input
        {...register('text')}
        aria-label="Message"
        placeholder="Ask about a project…"
        autoComplete="off"
        className="min-w-0 flex-1 rounded border border-slate-300 px-2 py-1 text-sm"
      />
      <button
        type="submit"
        disabled={busy}
        className="rounded bg-accent px-3 py-1 text-sm text-white disabled:opacity-60"
      >
        Send
      </button>
    </form>
  );
}
