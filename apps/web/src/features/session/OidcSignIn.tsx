import { getUserManager, type OidcSettings } from './oidcClient';
import { usePublicConfig } from './useSession';

/** Real sign-in: sends the browser to the company's identity provider. */
export function OidcSignIn({ settings }: { settings: OidcSettings }) {
  const { data } = usePublicConfig();
  return (
    <main className="mx-auto mt-24 max-w-md rounded-lg border border-slate-200 bg-white p-8 text-center shadow-sm">
      <h1 className="text-xl font-semibold">{data?.org.name ?? 'Planner'}</h1>
      <p className="mt-1 text-sm text-slate-600">Sign in with your work account to continue.</p>
      <button
        type="button"
        onClick={() => void getUserManager(settings).signinRedirect()}
        className="mt-6 rounded bg-accent px-4 py-2 text-white"
      >
        Sign in
      </button>
    </main>
  );
}
