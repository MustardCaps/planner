import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { usePublicConfig } from './useSession';
import { useSessionStore } from './sessionStore';

/** Local development only: pick who to sign in as, to test owner, editor and viewer views. */
export function DevSignIn() {
  const { data } = usePublicConfig();
  const signInAs = useSessionStore((s) => s.signInAs);
  const queryClient = useQueryClient();
  const [alias, setAlias] = useState('');

  const signIn = (a: string) => {
    queryClient.clear();
    signInAs(a);
  };

  return (
    <main className="mx-auto mt-24 max-w-md rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
      <h1 className="text-xl font-semibold">{data?.org.name ?? 'Planner'}</h1>
      <p className="mt-1 text-sm text-slate-600">
        Development sign-in. Pick a person to sign in as.
      </p>
      <ul className="mt-4 space-y-2">
        {data?.devUsers.map((u) => (
          <li key={u.alias}>
            <button
              type="button"
              onClick={() => signIn(u.alias)}
              className="w-full rounded border border-slate-300 px-3 py-2 text-left hover:bg-slate-50"
            >
              {u.name} <span className="text-slate-500">({u.alias})</span>
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (alias.trim()) signIn(alias.trim());
        }}
      >
        <label className="sr-only" htmlFor="alias">
          Other alias
        </label>
        <input
          id="alias"
          value={alias}
          onChange={(e) => setAlias(e.target.value)}
          placeholder="Other alias"
          className="flex-1 rounded border border-slate-300 px-3 py-2"
        />
        <button type="submit" className="rounded bg-accent px-3 py-2 text-white">
          Sign in
        </button>
      </form>
    </main>
  );
}
