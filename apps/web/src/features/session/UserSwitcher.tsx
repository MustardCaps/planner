import { useQueryClient } from '@tanstack/react-query';
import { usePublicConfig, useMe } from './useSession';
import { signOutOidc } from './oidcClient';
import { useSessionStore } from './sessionStore';

/** Header control: shows who you are, and (dev sign-in only) lets you switch person. */
export function UserSwitcher() {
  const { data: me } = useMe();
  const { data: config } = usePublicConfig();
  const signInAs = useSessionStore((s) => s.signInAs);
  const signOut = useSessionStore((s) => s.signOut);
  const queryClient = useQueryClient();
  if (!me) return null;

  const switchTo = (alias: string) => {
    queryClient.clear();
    signInAs(alias);
  };

  return (
    <div className="flex items-center gap-3 text-sm">
      {config?.auth.adapter === 'dev-stub' && config.devUsers.length > 0 ? (
        <>
          <label htmlFor="switch-user" className="text-slate-500">
            Signed in as
          </label>
          <select
            id="switch-user"
            value={me.alias}
            onChange={(e) => switchTo(e.target.value)}
            className="rounded border border-slate-300 bg-white px-2 py-1"
          >
            {config.devUsers.map((u) => (
              <option key={u.alias} value={u.alias}>
                {u.alias}
              </option>
            ))}
          </select>
        </>
      ) : (
        <span>{me.name}</span>
      )}
      {me.isAdmin && <span className="rounded bg-slate-200 px-2 py-0.5 text-xs">Admin</span>}
      <button
        type="button"
        onClick={() => {
          queryClient.clear();
          const { auth } = config ?? {};
          if (auth?.adapter === 'oidc' && auth.authority && auth.clientId)
            void signOutOidc({ authority: auth.authority, clientId: auth.clientId });
          signOut();
        }}
        className="text-slate-600 underline"
      >
        Sign out
      </button>
    </div>
  );
}
