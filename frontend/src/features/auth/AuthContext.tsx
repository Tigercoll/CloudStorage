import { createContext, useContext, useMemo, useState } from 'react';

import { apiClient } from '../../shared/api/client';

export type AuthUser = {
  id?: string;
  username: string;
  display_name: string;
  roles: string[];
};

type AuthState = {
  token: string | null;
  user: AuthUser | null;
};

type LoginPayload = {
  username: string;
  password: string;
};

type AuthContextValue = AuthState & {
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (payload: LoginPayload) => Promise<void>;
  logout: () => void;
};

const STORAGE_KEY = 'cloudstorage.auth';

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredAuth(): AuthState {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return { token: null, user: null };
  }
  try {
    return JSON.parse(raw) as AuthState;
  } catch {
    return { token: null, user: null };
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>(() => readStoredAuth());

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      isAuthenticated: Boolean(state.token && state.user),
      isAdmin: Boolean(state.user?.roles.includes('system_admin')),
      login: async (payload: LoginPayload) => {
        const response = await apiClient.post('/api/v1/auth/login', payload);
        const auth = {
          token: response.data.data.access_token as string,
          user: response.data.data.user as AuthUser,
        };
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(auth));
        setState(auth);
      },
      logout: () => {
        window.localStorage.removeItem(STORAGE_KEY);
        setState({ token: null, user: null });
      },
    }),
    [state],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
}
