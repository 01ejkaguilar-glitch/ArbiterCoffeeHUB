import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { AUTH_EXPIRED_EVENT, AUTH_REFRESHED_EVENT, IMPERSONATOR_TOKEN_KEY, TOKEN_KEY, getData, postData } from '@/lib/api';
import { canAccessFeature, hasAnyRole } from '@/lib/auth';
import { detachNativePushOnLogout } from '@/lib/nativePush';
import { detachPushSubscriptionOnLogout } from '@/lib/webPush';
import { ButtonLink } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/primitives';
import type { AuthLoginResult, AuthUser } from '@/types/api';

export type AuthModalMode = 'login' | 'register' | 'forgot' | 'reset';

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  password_confirmation: string;
  phone?: string;
}

export type GoogleLoginPayload =
  | string
  | {
      credential?: string;
      access_token?: string;
      code?: string;
      code_verifier?: string;
      redirect_uri?: string;
    };

export interface FacebookLoginPayload {
  code?: string;
  redirect_uri?: string;
  access_token?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  authModalOpen: boolean;
  authModalMode: AuthModalMode;
  authModalNextPath: string | null;
  openAuthModal: (mode?: AuthModalMode, nextPath?: string | null) => void;
  setAuthModalMode: (mode: AuthModalMode) => void;
  closeAuthModal: () => void;
  login: (email: string, password: string) => Promise<AuthLoginResult>;
  loginWithGoogle: (payload: GoogleLoginPayload) => Promise<AuthLoginResult>;
  loginWithFacebook: (payload: FacebookLoginPayload) => Promise<AuthLoginResult>;
  verifyTwoFa: (tempToken: string, code: string) => Promise<AuthUser | null>;
  register: (payload: RegisterPayload) => Promise<AuthUser | null>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  startImpersonation: (nextToken: string, nextUser: AuthUser) => void;
  exitImpersonation: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(localStorage.getItem(TOKEN_KEY)));
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('login');
  const [authModalNextPath, setAuthModalNextPath] = useState<string | null>(null);

  const openAuthModal = useCallback((mode: AuthModalMode = 'login', nextPath: string | null = null) => {
    setAuthModalMode(mode);
    setAuthModalNextPath(nextPath);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthModalNextPath(null);
  }, []);

  const clearPrivateSwCache = useCallback(() => {
    if (typeof caches !== 'undefined') {
      void caches.delete('api-private').catch(() => {});
    }
  }, []);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(IMPERSONATOR_TOKEN_KEY);
    setToken(null);
    setUser(null);
    queryClient.removeQueries({ queryKey: ['customer'] });
    queryClient.removeQueries({ queryKey: ['orders'] });
    queryClient.removeQueries({ queryKey: ['cart'] });
    queryClient.removeQueries({ queryKey: ['recommendations'] });
    queryClient.removeQueries({ queryKey: ['staff'] });
    queryClient.removeQueries({ queryKey: ['manage'] });
    queryClient.removeQueries({ queryKey: ['system'] });
    clearPrivateSwCache();
  }, [clearPrivateSwCache, queryClient]);

  const lastFocusRefreshRef = useRef<number>(0);

  const refreshUser = useCallback(async (opts?: { silent?: boolean }) => {
    const activeToken = localStorage.getItem(TOKEN_KEY);
    if (!activeToken) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const data = await getData<{ user: AuthUser }>('/auth/user');
      setUser(data.user);
      setToken(localStorage.getItem(TOKEN_KEY));
    } catch {
      if (!opts?.silent) {
        clearSession();
      }
    } finally {
      if (!opts?.silent) {
        setIsLoading(false);
      }
    }
  }, [clearSession]);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const onFocus = () => {
      if (!localStorage.getItem(TOKEN_KEY)) return;
      const now = Date.now();
      if (now - lastFocusRefreshRef.current < 15_000) return;
      lastFocusRefreshRef.current = now;
      void refreshUser({ silent: true });
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshUser]);

  useEffect(() => {
    const onExpired = () => {
      const savedAdminToken = sessionStorage.getItem(IMPERSONATOR_TOKEN_KEY);
      if (savedAdminToken) {
        sessionStorage.removeItem(IMPERSONATOR_TOKEN_KEY);
        queryClient.clear();
        localStorage.setItem(TOKEN_KEY, savedAdminToken);
        setToken(savedAdminToken);
        void refreshUser();
        return;
      }
      clearSession();
      setIsLoading(false);
    };
    const onRefreshed = (e: Event) => {
      const next = (e as CustomEvent<string>).detail;
      if (next) setToken(next);
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    window.addEventListener(AUTH_REFRESHED_EVENT, onRefreshed);
    return () => {
      window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
      window.removeEventListener(AUTH_REFRESHED_EVENT, onRefreshed);
    };
  }, [clearSession, queryClient, refreshUser]);

  const persistAuth = useCallback((nextToken: string, nextUser: AuthUser) => {
    localStorage.setItem(TOKEN_KEY, nextToken);
    setToken(nextToken);
    setUser(nextUser);
    void queryClient.invalidateQueries({ queryKey: ['recommendations'] });
    void queryClient.invalidateQueries({ queryKey: ['customer'] });
  }, [queryClient]);

  const login = useCallback(
    async (email: string, password: string): Promise<AuthLoginResult> => {
      const res = await postData<AuthLoginResult>('/auth/login', { email, password });
      const data = res.data;
      if (data.token && data.user) {
        persistAuth(data.token, data.user);
      }
      return data;
    },
    [persistAuth],
  );

  const loginWithGoogle = useCallback(
    async (payload: GoogleLoginPayload): Promise<AuthLoginResult> => {
      const body = typeof payload === 'string' ? { credential: payload } : payload;
      const res = await postData<AuthLoginResult>('/auth/google', body);
      const data = res.data;
      if (data.token && data.user) {
        persistAuth(data.token, data.user);
      }
      return data;
    },
    [persistAuth],
  );

  const loginWithFacebook = useCallback(
    async (payload: FacebookLoginPayload): Promise<AuthLoginResult> => {
      const res = await postData<AuthLoginResult>('/auth/facebook', payload);
      const data = res.data;
      if (data.token && data.user) {
        persistAuth(data.token, data.user);
      }
      return data;
    },
    [persistAuth],
  );

  const verifyTwoFa = useCallback(
    async (tempToken: string, code: string): Promise<AuthUser | null> => {
      const res = await postData<AuthLoginResult>('/auth/verify-2fa', { temp_token: tempToken, code });
      const data = res.data;
      if (data.token && data.user) {
        persistAuth(data.token, data.user);
        return data.user;
      }
      return null;
    },
    [persistAuth],
  );

  const register = useCallback(
    async (payload: RegisterPayload): Promise<AuthUser | null> => {
      const res = await postData<AuthLoginResult>('/auth/register', payload);
      const data = res.data;
      if (data.token && data.user) {
        persistAuth(data.token, data.user);
        return data.user;
      }
      return null;
    },
    [persistAuth],
  );

  const startImpersonation = useCallback((nextToken: string, nextUser: AuthUser) => {
    const current = localStorage.getItem(TOKEN_KEY);
    if (current && !sessionStorage.getItem(IMPERSONATOR_TOKEN_KEY)) {
      sessionStorage.setItem(IMPERSONATOR_TOKEN_KEY, current);
    }
    localStorage.setItem(TOKEN_KEY, nextToken);
    setToken(nextToken);
    setUser(nextUser);
    queryClient.clear();
    clearPrivateSwCache();
  }, [clearPrivateSwCache, queryClient]);

  const exitImpersonation = useCallback(async () => {
    const savedAdminToken = sessionStorage.getItem(IMPERSONATOR_TOKEN_KEY);
    try {
      if (localStorage.getItem(TOKEN_KEY)) {
        await postData('/auth/logout', {});
      }
    } catch {
      // Token may already be expired; still restore admin session
    } finally {
      sessionStorage.removeItem(IMPERSONATOR_TOKEN_KEY);
      queryClient.clear();
      clearPrivateSwCache();
      if (savedAdminToken) {
        localStorage.setItem(TOKEN_KEY, savedAdminToken);
        setToken(savedAdminToken);
        try {
          const data = await getData<{ user: AuthUser }>('/auth/user');
          setUser(data.user);
        } catch {
          clearSession();
        }
      } else {
        clearSession();
      }
    }
  }, [clearSession, queryClient]);

  const logout = useCallback(async () => {
    try {
      if (localStorage.getItem(TOKEN_KEY)) {
        await Promise.allSettled([
          detachPushSubscriptionOnLogout(),
          detachNativePushOnLogout(),
        ]);
        await postData('/auth/logout', {});
      }
    } catch {
      // Ignore network/token errors during logout
    } finally {
      clearSession();
    }
  }, [clearSession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(user && token),
        isLoading,
        authModalOpen,
        authModalMode,
        authModalNextPath,
        openAuthModal,
        setAuthModalMode,
        closeAuthModal,
        login,
        loginWithGoogle,
        loginWithFacebook,
        verifyTwoFa,
        register,
        logout,
        refreshUser,
        startImpersonation,
        exitImpersonation,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="container-page space-y-4 pt-32 pb-20">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-44 w-full rounded-3xl" />
      </div>
    );
  }

  if (!isAuthenticated) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/?auth=login&next=${next}`} replace />;
  }

  return <>{children}</>;
}

export { hasAnyRole };

export function RequireRole({
  roles,
  permissions,
  children,
}: {
  roles: readonly string[];
  permissions?: readonly string[];
  children: ReactNode;
}) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="container-page space-y-4 pt-24 pb-20">
        <Skeleton className="h-10 w-52" />
        <Skeleton className="h-56 w-full rounded-3xl" />
      </div>
    );
  }

  if (!isAuthenticated) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/?auth=login&next=${next}`} replace />;
  }

  const allowed =
    permissions && permissions.length > 0
      ? canAccessFeature(user, permissions, roles)
      : hasAnyRole(user, roles);

  if (!allowed) {
    return (
      <section className="flex min-h-[75dvh] items-center justify-center bg-brand-black p-6 text-white">
        <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white/5 p-8 text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-red-500/20 text-red-400">
            <ShieldAlert className="size-7" aria-hidden />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold">Access Restricted</h1>
          <p className="mt-2 text-sm text-white/70">
            Your account ({user?.role ?? 'customer'}) doesn't have permission to view this staff console.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <ButtonLink to="/account" size="sm">Customer Account</ButtonLink>
            <ButtonLink to="/" variant="light" size="sm">Public Site</ButtonLink>
          </div>
        </div>
      </section>
    );
  }

  return <>{children}</>;
}
