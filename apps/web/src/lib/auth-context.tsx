import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { authStore, type AuthUser } from './auth-store';
import { apiFetch } from './api';

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  login(email: string, password: string): Promise<AuthUser>;
  logout(): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(authStore.getState().user);

  useEffect(() => {
    const unsub = authStore.subscribe((s) => setUser(s.user));
    return () => {
      unsub();
    };
  }, []);

  const value: AuthContextValue = {
    user,
    isAuthenticated: !!user,
    async login(email, password) {
      const res = await apiFetch<{
        accessToken: string;
        refreshToken: string;
        user: AuthUser;
      }>('/auth/login', { method: 'POST', body: { email, password } });
      authStore.setSession(res);
      return res.user;
    },
    async logout() {
      await authStore.logout();
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
