import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getUserManager } from './oidcClient';
import { useSessionStore } from './sessionStore';
import { usePublicConfig } from './useSession';

// The one-time code can only be exchanged once, and React StrictMode runs effects twice in development.
let exchange: Promise<string> | null = null;

/** The page the identity provider sends you back to (/auth/callback). */
export function OidcCallback() {
  const { data: config } = usePublicConfig();
  const setToken = useSessionStore((s) => s.setToken);
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const auth = config?.auth;

  useEffect(() => {
    if (!auth?.authority || !auth.clientId) return;
    exchange ??= getUserManager({ authority: auth.authority, clientId: auth.clientId })
      .signinRedirectCallback()
      .then((u) => u.access_token);
    exchange
      .then((token) => {
        setToken(token);
        navigate('/projects', { replace: true });
      })
      .catch((e: unknown) => {
        exchange = null;
        setError(e instanceof Error ? e.message : 'Sign-in failed');
      });
  }, [auth, setToken, navigate]);

  if (error) {
    return (
      <p role="alert" className="mx-auto mt-24 max-w-md text-red-700">
        Sign-in failed: {error}.{' '}
        <a href="/" className="underline">
          Try again
        </a>
      </p>
    );
  }
  return <p className="mx-auto mt-24 max-w-md text-slate-600">Signing you in…</p>;
}
