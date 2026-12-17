import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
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

export type PendingAuthAction =
  | {
      type: 'reserve';
      params: {
        inventoryId: string;
        medicineId?: string;
        medicineName?: string;
        pharmacyName?: string;
        price?: string;
        availableQty?: string;
        quantity?: number;
      };
    }
  | {
      type: 'dispute';
      params: {
        inventoryId?: string;
        medicineName?: string;
      };
    };

interface AuthContextValue {
  status: AuthStatus;
  user: UserProfile | null;
  pharmacies: PharmacyBranch[];
  unreadCount: number;
  authError: string | null;
  sessionNotice: string | null;
  pendingAuthAction: PendingAuthAction | null;
  clearAuthError: () => void;
  clearSessionNotice: () => void;
  setPendingAuthAction: (action: PendingAuthAction | null) => void;
  consumePendingAuthAction: () => PendingAuthAction | null;
  clearPendingAuthAction: () => void;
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
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [pendingAuthAction, setPendingAuthActionState] = useState<PendingAuthAction | null>(null);
  const pendingAuthActionRef = useRef<PendingAuthAction | null>(null);

  const setPendingAuthAction = useCallback((action: PendingAuthAction | null) => {
    pendingAuthActionRef.current = action;
    setPendingAuthActionState(action);
  }, []);

  const clearPendingAuthAction = useCallback(() => {
    pendingAuthActionRef.current = null;
    setPendingAuthActionState(null);
  }, []);

  const consumePendingAuthAction = useCallback((): PendingAuthAction | null => {
    const current = pendingAuthActionRef.current;
    if (!current) return null;
    pendingAuthActionRef.current = null;
    setPendingAuthActionState(null);
    return current;
  }, []);

  const clearSessionState = useCallback(async () => {
    await setStoredAuthToken(null);
    clearPendingAuthAction();
    setUser(null);
    setPharmacies([]);
    setUnreadCount(0);
    setStatus('unauthenticated');
  }, [clearPendingAuthAction]);

  const applyAuthenticatedResponse = useCallback(
    async (res: AuthResponse) => {
      if (res.user.role === 'admin') {
        await clearSessionState();
        setAuthError(ADMIN_MOBILE_REJECTION);
        throw new Error(ADMIN_MOBILE_REJECTION);
      }

      if (res.user.role !== 'customer') {
        clearPendingAuthAction();
      }

      await setStoredAuthToken(res.token);
      setUser(res.user);
      setPharmacies(res.pharmacies ?? []);
      setAuthError(null);
      setSessionNotice(null);
      setStatus('authenticated');
    },
    [clearPendingAuthAction, clearSessionState]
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

      if (me.user.role !== 'customer') {
        clearPendingAuthAction();
      }

      setUser(me.user);
      setPharmacies(me.pharmacies ?? []);
      setUnreadCount(me.unreadCount ?? 0);
      setAuthError(null);
      setSessionNotice(null);
      setStatus('authenticated');
    } catch {
      await clearSessionState();
    }
  }, [clearPendingAuthAction, clearSessionState]);

  useEffect(() => {
    setOnUnauthorizedHandler(() => {
      clearPendingAuthAction();
      setUser(null);
      setPharmacies([]);
      setUnreadCount(0);
      setStatus('unauthenticated');
    });
    void restoreSession();

    return () => {
      setOnUnauthorizedHandler(null);
    };
  }, [clearPendingAuthAction, restoreSession]);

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
      setSessionNotice('Logged out successfully');
    }
  }, [clearSessionState]);

  const clearAuthError = useCallback(() => setAuthError(null), []);
  const clearSessionNotice = useCallback(() => setSessionNotice(null), []);
  const setUserProfile = useCallback((nextUser: UserProfile) => setUser(nextUser), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      pharmacies,
      unreadCount,
      authError,
      sessionNotice,
      pendingAuthAction,
      clearAuthError,
      clearSessionNotice,
      setPendingAuthAction,
      consumePendingAuthAction,
      clearPendingAuthAction,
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
      sessionNotice,
      pendingAuthAction,
      clearAuthError,
      clearSessionNotice,
      setPendingAuthAction,
      consumePendingAuthAction,
      clearPendingAuthAction,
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
