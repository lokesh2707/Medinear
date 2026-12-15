import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  extractApiErrorMessage,
  getStoredAuthToken,
  setOnUnauthorizedHandler,
  setStoredAuthToken,
} from '../api/client';
import { authService } from '../services/auth.service';
import type {
  AuthResponse,
  DemoLoginRequest,
  LoginRequest,
  PharmacyBranch,
  RegisterRequest,
  UserProfile,
} from '../types/auth.types';

export type AuthStatus = 'initializing' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  status: AuthStatus;
  user: UserProfile | null;
  pharmacies: PharmacyBranch[];
  unreadCount: number;
  authError: string | null;
  clearAuthError: () => void;
  restoreSession: () => Promise<void>;
  setUserProfile: (nextUser: UserProfile) => void;
  setUnreadCount: (count: number) => void;
  login: (payload: LoginRequest) => Promise<void>;
  register: (payload: RegisterRequest) => Promise<void>;
  demoLogin: (payload: DemoLoginRequest) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const ADMIN_MOBILE_REJECTION =
  'Super Admin accounts are restricted to the MediNear web portal. Please sign in with a Customer or Pharmacy account.';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('initializing');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [pharmacies, setPharmacies] = useState<PharmacyBranch[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearSessionState = useCallback(async () => {
    await setStoredAuthToken(null);
    setUser(null);
    setPharmacies([]);
    setUnreadCount(0);
    setStatus('unauthenticated');
  }, []);

  const applyAuthenticatedResponse = useCallback(
    async (res: AuthResponse) => {
      if (res.user.role === 'admin') {
        await clearSessionState();
        setAuthError(ADMIN_MOBILE_REJECTION);
        throw new Error(ADMIN_MOBILE_REJECTION);
      }

      await setStoredAuthToken(res.token);
      setUser(res.user);
      setPharmacies(res.pharmacies ?? []);
      setAuthError(null);
      setStatus('authenticated');
    },
    [clearSessionState]
  );

  const restoreSession = useCallback(async () => {
    setStatus('initializing');
    try {
      const token = await getStoredAuthToken();
      if (!token) {
        await clearSessionState();
        return;
      }

      const me = await authService.getMe();
      if (!me.user) {
        await clearSessionState();
        return;
      }

      if (me.user.role === 'admin') {
        await clearSessionState();
        setAuthError(ADMIN_MOBILE_REJECTION);
        return;
      }

      setUser(me.user);
      setPharmacies(me.pharmacies ?? []);
      setUnreadCount(me.unreadCount ?? 0);
      setAuthError(null);
      setStatus('authenticated');
    } catch {
      await clearSessionState();
    }
  }, [clearSessionState]);

  useEffect(() => {
    setOnUnauthorizedHandler(() => {
      setUser(null);
      setPharmacies([]);
      setUnreadCount(0);
      setStatus('unauthenticated');
    });
    void restoreSession();

    return () => {
      setOnUnauthorizedHandler(null);
    };
  }, [restoreSession]);

  const login = useCallback(
    async (payload: LoginRequest) => {
      setAuthError(null);
      try {
        const res = await authService.login(payload);
        await applyAuthenticatedResponse(res);
      } catch (err) {
        const message = extractApiErrorMessage(err, 'Unable to sign in.');
        setAuthError(message);
        throw new Error(message);
      }
    },
    [applyAuthenticatedResponse]
  );

  const register = useCallback(
    async (payload: RegisterRequest) => {
      setAuthError(null);
      try {
        const res = await authService.register(payload);
        await applyAuthenticatedResponse(res);
      } catch (err) {
        const message = extractApiErrorMessage(err, 'Registration failed.');
        setAuthError(message);
        throw new Error(message);
      }
    },
    [applyAuthenticatedResponse]
  );

  const demoLogin = useCallback(
    async (payload: DemoLoginRequest) => {
      setAuthError(null);
      try {
        const res = await authService.demoLogin(payload);
        await applyAuthenticatedResponse(res);
      } catch (err) {
        const message = extractApiErrorMessage(err, 'Demo sign-in is unavailable.');
        setAuthError(message);
        throw new Error(message);
      }
    },
    [applyAuthenticatedResponse]
  );

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // Ignore if session already expired on the server
    } finally {
      setAuthError(null);
      await clearSessionState();
    }
  }, [clearSessionState]);

  const clearAuthError = useCallback(() => setAuthError(null), []);
  const setUserProfile = useCallback((nextUser: UserProfile) => setUser(nextUser), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      pharmacies,
      unreadCount,
      authError,
      clearAuthError,
      restoreSession,
      setUserProfile,
      setUnreadCount,
      login,
      register,
      demoLogin,
      logout,
    }),
    [
      status,
      user,
      pharmacies,
      unreadCount,
      authError,
      clearAuthError,
      restoreSession,
      setUserProfile,
      login,
      register,
      demoLogin,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
