// A tiny zustand-style store without zustand: keeps auth state in memory + localStorage,
// supports refresh-token rotation, and notifies subscribers (used by AuthProvider).

export type AuthRole = 'RECEPTION' | 'EMPLOYEE' | 'ADMIN';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: AuthRole;
}

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthUser | null;
}

type Listener = (s: AuthState) => void;

const STORAGE_KEY = 'visitorapp.auth.v1';

function load(): AuthState {
  if (typeof window === 'undefined') return { accessToken: null, refreshToken: null, user: null };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { accessToken: null, refreshToken: null, user: null };
    const parsed = JSON.parse(raw);
    return {
      accessToken: parsed.accessToken ?? null,
      refreshToken: parsed.refreshToken ?? null,
      user: parsed.user ?? null,
    };
  } catch {
    return { accessToken: null, refreshToken: null, user: null };
  }
}

function save(s: AuthState) {
  if (typeof window === 'undefined') return;
  if (!s.accessToken && !s.refreshToken) {
    window.localStorage.removeItem(STORAGE_KEY);
  } else {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  }
}

let state: AuthState = load();
const listeners = new Set<Listener>();

function setState(next: Partial<AuthState>) {
  state = { ...state, ...next };
  save(state);
  listeners.forEach((l) => l(state));
}

let inFlightRefresh: Promise<boolean> | null = null;

export const authStore = {
  getState: () => state,
  subscribe(l: Listener) {
    listeners.add(l);
    return () => listeners.delete(l);
  },

  setSession(input: { accessToken: string; refreshToken: string; user: AuthUser }) {
    setState(input);
  },

  clear() {
    setState({ accessToken: null, refreshToken: null, user: null });
  },

  async refresh(): Promise<boolean> {
    if (!state.refreshToken) return false;
    if (inFlightRefresh) return inFlightRefresh;
    inFlightRefresh = (async () => {
      try {
        const res = await fetch('/api/v1/auth/refresh', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ refreshToken: state.refreshToken }),
        });
        if (!res.ok) {
          authStore.clear();
          return false;
        }
        const data = (await res.json()) as { accessToken: string; refreshToken: string };
        setState({ accessToken: data.accessToken, refreshToken: data.refreshToken });
        return true;
      } catch {
        authStore.clear();
        return false;
      } finally {
        inFlightRefresh = null;
      }
    })();
    return inFlightRefresh;
  },

  async logout(): Promise<void> {
    const rt = state.refreshToken;
    authStore.clear();
    if (!rt) return;
    await fetch('/api/v1/auth/logout', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken: rt }),
    }).catch(() => undefined);
  },
};
