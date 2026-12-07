import type { ReactNode } from 'react';
import { DevSignIn } from '@/features/session/DevSignIn';
import { OidcSignIn } from '@/features/session/OidcSignIn';
import { useSessionStore } from '@/features/session/sessionStore';
import { usePublicConfig } from '@/features/session/useSession';
import { useTheme } from '@/features/session/useTheme';

/** Shows the right sign-in screen until there is a session. */
export function SessionGate({ children }: { children: ReactNode }) {
  useTheme();
  const token = useSessionStore((s) => s.token);
  const { data: config } = usePublicConfig();
  if (token) return <>{children}</>;
  if (!config) return <p className="mx-auto mt-24 max-w-md text-slate-600">Loading…</p>;
  const { auth } = config;
  if (auth.adapter === 'oidc' && auth.authority && auth.clientId) {
    return (
      <OidcSignIn
        settings={{ authority: auth.authority, clientId: auth.clientId, scope: auth.scope }}
      />
    );
  }
  return <DevSignIn />;
}
