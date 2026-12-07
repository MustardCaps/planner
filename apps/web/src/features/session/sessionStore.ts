import { create } from 'zustand';
import { clearToken, getToken, setToken as saveToken } from '@/api/token';

interface SessionState {
  token: string | null;
  /** Used by real sign-in: the access token the identity provider issued. */
  setToken: (token: string) => void;
  signInAs: (alias: string) => void;
  signOut: () => void;
}

/** UI state only: whether someone is signed in. Who they are comes from GET /me. */
export const useSessionStore = create<SessionState>((set) => ({
  token: getToken(),
  setToken: (token) => {
    saveToken(token);
    set({ token });
  },
  signInAs: (alias) => {
    const token = `dev:${alias}`;
    saveToken(token);
    set({ token });
  },
  signOut: () => {
    clearToken();
    set({ token: null });
  },
}));

// The Axios client announces a 401 here, so the app returns to the sign-in screen.
window.addEventListener('planner:signed-out', () => useSessionStore.setState({ token: null }));
