import { UserManager, WebStorageStateStore } from 'oidc-client-ts';
import { useSessionStore } from './sessionStore';

export interface OidcSettings {
  authority: string;
  clientId: string;
  scope?: string | undefined;
}

let manager: UserManager | null = null;

/**
 * The browser side of sign-in: Authorization Code + PKCE (no client secret). One shared manager,
 * which also renews the token quietly before it expires.
 */
export function getUserManager(settings: OidcSettings): UserManager {
  if (manager) return manager;
  manager = new UserManager({
    authority: settings.authority,
    client_id: settings.clientId,
    redirect_uri: `${window.location.origin}/auth/callback`,
    post_logout_redirect_uri: window.location.origin,
    response_type: 'code',
    scope: settings.scope ?? 'openid profile email',
    automaticSilentRenew: true,
    userStore: new WebStorageStateStore({ store: window.sessionStorage }),
  });
  manager.events.addUserLoaded((user) => useSessionStore.getState().setToken(user.access_token));
  manager.events.addAccessTokenExpired(() => useSessionStore.getState().signOut());
  return manager;
}

export async function signOutOidc(settings: OidcSettings): Promise<void> {
  await getUserManager(settings).removeUser();
}
