import React from 'react';
import { Text, View } from 'react-native';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import type { AxiosError, InternalAxiosRequestConfig } from 'axios';

const mockGetItemAsync = jest.fn();
const mockSetItemAsync = jest.fn();
const mockDeleteItemAsync = jest.fn();

jest.mock('expo-secure-store', () => ({
  getItemAsync: (...args: unknown[]) => mockGetItemAsync(...args),
  setItemAsync: (...args: unknown[]) => mockSetItemAsync(...args),
  deleteItemAsync: (...args: unknown[]) => mockDeleteItemAsync(...args),
}));

import {
  apiClient,
  AUTH_TOKEN_STORAGE_KEY,
  extractApiErrorMessage,
  setOnUnauthorizedHandler,
  setStoredAuthToken,
} from '../src/api/client';
import { API_ENDPOINTS } from '../src/api/endpoints';
import { authService } from '../src/services/auth.service';
import { customerService } from '../src/services/customer.service';
import { pharmacyService } from '../src/services/pharmacy.service';
import { AuthProvider, useAuth } from '../src/store/auth.store';
import type { PharmacyBranch, UserProfile } from '../src/types/auth.types';

function makeAxiosError(status: number, errorMessage: string, code?: string): AxiosError {
  const config = {} as InternalAxiosRequestConfig;
  return {
    isAxiosError: true,
    name: 'AxiosError',
    message: `Request failed with status code ${status}`,
    code,
    config,
    toJSON: () => ({}),
    response: {
      status,
      statusText: String(status),
      headers: {},
      config,
      data: { error: errorMessage },
    },
  };
}

function makeUser(overrides: Partial<UserProfile>): UserProfile {
  return {
    id: 'usr_1',
    email: 'user@medinear.app',
    role: 'customer',
    full_name: 'Test User',
    phone: '9876543210',
    address: 'Kukatpally',
    city: 'Hyderabad',
    lat: 17.4849,
    lng: 78.4138,
    preferred_radius_km: 10,
    allergies: '',
    status: 'active',
    created_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeBranch(overrides: Partial<PharmacyBranch> = {}): PharmacyBranch {
  return {
    id: 'phm_1',
    owner_user_id: 'usr_p',
    parent_org_name: 'MedPlus',
    branch_name: 'Kukatpally',
    license_number: 'LIC-99',
    verification_status: 'verified',
    address: 'Kukatpally, Hyderabad',
    neighborhood: 'Kukatpally',
    city: 'Hyderabad',
    lat: 17.4849,
    lng: 78.4138,
    phone: '9876543210',
    hours: '8am-10pm',
    is_24_7: 0,
    reliability_score: 95,
    rating_avg: 4.6,
    review_count: 12,
    created_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function AuthProbe({
  onContext,
}: {
  onContext: (ctx: ReturnType<typeof useAuth>) => void;
}) {
  const ctx = useAuth();
  React.useEffect(() => {
    onContext(ctx);
  }, [ctx, onContext]);

  return (
    <View>
      <Text testID="auth-status">{ctx.status}</Text>
      <Text testID="auth-role">{ctx.user?.role ?? 'none'}</Text>
      <Text testID="auth-error">{ctx.authError ?? ''}</Text>
    </View>
  );
}

describe('Phase 6 — Cross-Role Integration, Security & HTTP Error Handling', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetItemAsync.mockResolvedValue(null);
    mockSetItemAsync.mockResolvedValue(undefined);
    mockDeleteItemAsync.mockResolvedValue(undefined);
    setOnUnauthorizedHandler(null);
  });

  describe('HTTP error status & network failure extraction', () => {
    it.each([
      [400, 'Quantity must be between 1 and 5'],
      [401, 'Invalid credentials'],
      [403, 'Branch ownership required'],
      [404, 'Reservation not found'],
      [409, 'QR code has already been fulfilled'],
      [429, 'Too many requests, please slow down'],
      [500, 'Internal server error'],
    ])('extracts backend error message for HTTP %i', (status, expected) => {
      const err = makeAxiosError(status, expected);
      expect(extractApiErrorMessage(err)).toBe(expected);
    });

    it('handles network timeout and offline errors without crashing', () => {
      const timeoutErr = {
        isAxiosError: true,
        name: 'AxiosError',
        message: 'timeout of 15000ms exceeded',
        code: 'ECONNABORTED',
        toJSON: () => ({}),
      } as AxiosError;

      const offlineErr = {
        isAxiosError: true,
        name: 'AxiosError',
        message: 'Network Error',
        toJSON: () => ({}),
      } as AxiosError;

      expect(extractApiErrorMessage(timeoutErr)).toBe(
        'Request timed out. The MediNear server may be waking up or taking longer than expected. Please try again.'
      );
      expect(extractApiErrorMessage(offlineErr)).toMatch(/Unable to reach the MediNear server/i);
      expect(extractApiErrorMessage(null, 'Fallback error')).toBe('Fallback error');
    });
  });

  describe('401 unauthorized interceptor & SecureStore clearing', () => {
    it('clears SecureStore token and invokes unauthorized handler on HTTP 401', async () => {
      await setStoredAuthToken('active-session-token');
      jest.clearAllMocks();

      const onUnauthorized = jest.fn();
      setOnUnauthorizedHandler(onUnauthorized);

      const responseHandlers = (
        apiClient.interceptors.response as unknown as {
          handlers: Array<{ rejected?: (err: unknown) => Promise<never> }>;
        }
      ).handlers;
      const rejectedHandler = responseHandlers.find((h) => typeof h?.rejected === 'function')?.rejected;
      expect(rejectedHandler).toBeDefined();

      await expect(rejectedHandler!(makeAxiosError(401, 'Session expired'))).rejects.toBeDefined();
      expect(mockDeleteItemAsync).toHaveBeenCalledWith(AUTH_TOKEN_STORAGE_KEY);
      expect(onUnauthorized).toHaveBeenCalledTimes(1);
    });

    it('does NOT clear SecureStore token on HTTP 403 Forbidden', async () => {
      const onUnauthorized = jest.fn();
      setOnUnauthorizedHandler(onUnauthorized);

      const responseHandlers = (
        apiClient.interceptors.response as unknown as {
          handlers: Array<{ rejected?: (err: unknown) => Promise<never> }>;
        }
      ).handlers;
      const rejectedHandler = responseHandlers.find((h) => typeof h?.rejected === 'function')?.rejected;

      await expect(rejectedHandler!(makeAxiosError(403, 'Forbidden'))).rejects.toBeDefined();
      expect(mockDeleteItemAsync).not.toHaveBeenCalled();
      expect(onUnauthorized).not.toHaveBeenCalled();
    });
  });

  describe('Role isolation in AuthProvider', () => {
    it('rejects Super Admin login on mobile and keeps session unauthenticated', async () => {
      jest.spyOn(authService, 'login').mockResolvedValue({
        token: 'admin-tok',
        user: makeUser({ id: 'adm_1', full_name: 'Admin', email: 'admin@medinear.app', role: 'admin' }),
        pharmacies: [],
      });

      let latestCtx!: ReturnType<typeof useAuth>;
      render(
        <AuthProvider>
          <AuthProbe onContext={(ctx) => (latestCtx = ctx)} />
        </AuthProvider>
      );

      await waitFor(() => expect(screen.getByTestId('auth-status').props.children).toBe('unauthenticated'));

      await act(async () => {
        await expect(
          latestCtx.login({ email: 'admin@medinear.app', password: 'secret' })
        ).rejects.toThrow(/Super Admin accounts are restricted/i);
      });

      expect(screen.getByTestId('auth-status').props.children).toBe('unauthenticated');
      expect(screen.getByTestId('auth-role').props.children).toBe('none');
      expect(mockSetItemAsync).not.toHaveBeenCalled();
      expect(mockDeleteItemAsync).toHaveBeenCalledWith(AUTH_TOKEN_STORAGE_KEY);
    });

    it('authenticates Customer and Pharmacy roles and clears session on logout', async () => {
      const loginSpy = jest.spyOn(authService, 'login').mockResolvedValueOnce({
        token: 'cust-tok',
        user: makeUser({ id: 'usr_c', full_name: 'Asha', email: 'asha@test.com', role: 'customer' }),
        pharmacies: [],
      });
      jest.spyOn(authService, 'logout').mockResolvedValue();

      let latestCtx!: ReturnType<typeof useAuth>;
      render(
        <AuthProvider>
          <AuthProbe onContext={(ctx) => (latestCtx = ctx)} />
        </AuthProvider>
      );

      await waitFor(() => expect(screen.getByTestId('auth-status').props.children).toBe('unauthenticated'));

      await act(async () => {
        await latestCtx.login({ email: 'asha@test.com', password: 'password123' });
      });

      expect(screen.getByTestId('auth-status').props.children).toBe('authenticated');
      expect(screen.getByTestId('auth-role').props.children).toBe('customer');
      expect(mockSetItemAsync).toHaveBeenCalledWith(AUTH_TOKEN_STORAGE_KEY, 'cust-tok');

      await act(async () => {
        await latestCtx.logout();
      });

      expect(screen.getByTestId('auth-status').props.children).toBe('unauthenticated');
      expect(latestCtx.sessionNotice).toBe('Logged out successfully');
      expect(mockDeleteItemAsync).toHaveBeenCalledWith(AUTH_TOKEN_STORAGE_KEY);

      loginSpy.mockResolvedValueOnce({
        token: 'phm-tok',
        user: makeUser({ id: 'usr_p', full_name: 'Raj', email: 'raj@phm.com', role: 'pharmacy' }),
        pharmacies: [makeBranch()],
      });

      await act(async () => {
        await latestCtx.login({ email: 'raj@phm.com', password: 'password123' });
      });

      expect(screen.getByTestId('auth-role').props.children).toBe('pharmacy');
      expect(latestCtx.pharmacies).toHaveLength(1);
    });
  });

  describe('Cross-role reservation, QR verification, dispute & notification flow', () => {
    it('executes Customer -> Pharmacy reservation -> QR verify -> duplicate 409 -> dispute -> notification flow', async () => {
      const postSpy = jest.spyOn(apiClient, 'post');
      const patchSpy = jest.spyOn(apiClient, 'patch');

      postSpy.mockResolvedValueOnce({
        data: {
          reservation: {
            id: 'res_100',
            inventory_id: 'inv_1',
            pharmacy_id: 'phm_1',
            medicine_id: 'med_1',
            quantity: 2,
            status: 'pending',
            qr_token: 'MN-QR-100',
            expires_at: '2026-12-15T12:00:00.000Z',
          },
        },
      });

      const created = await customerService.createReservation({
        inventory_id: 'inv_1',
        quantity: 2,
      });
      expect(created.id).toBe('res_100');
      expect(created.qr_token).toBe('MN-QR-100');
      expect(postSpy).toHaveBeenCalledWith(API_ENDPOINTS.RESERVATIONS.CREATE, {
        inventory_id: 'inv_1',
        quantity: 2,
      });

      postSpy.mockResolvedValueOnce({ data: { ok: true } });
      const confirmed = await pharmacyService.confirmReservation('res_100');
      expect(confirmed.ok).toBe(true);
      expect(postSpy).toHaveBeenCalledWith(API_ENDPOINTS.PHARMACY.RESERVATION_CONFIRM('res_100'));

      postSpy.mockResolvedValueOnce({
        data: {
          ok: true,
          reservation: {
            code: 'RES-100',
            brand_name: 'Dolo 650',
            quantity: 2,
            total_price: 60,
            customer_name: 'Asha',
            branch_name: 'Kukatpally',
          },
        },
      });
      const verified = await pharmacyService.verifyReservationQr('MN-QR-100');
      expect(verified.ok).toBe(true);
      expect(verified.reservation.code).toBe('RES-100');
      expect(postSpy).toHaveBeenCalledWith(API_ENDPOINTS.PHARMACY.RESERVATION_VERIFY_QR, {
        code: 'MN-QR-100',
      });

      // Duplicate QR scan rejected with 409 Conflict
      postSpy.mockRejectedValueOnce(makeAxiosError(409, 'QR code already used'));
      await expect(pharmacyService.verifyReservationQr('MN-QR-100')).rejects.toMatchObject({
        response: { status: 409 },
      });

      // Customer creates dispute -> Pharmacy responds
      postSpy.mockResolvedValueOnce({ data: { id: 'dsp_100', status: 'open' } });
      const dispute = await customerService.createDispute({
        inventory_id: 'inv_1',
        reason: 'Wrong batch',
        details: 'Expired strip shown at counter',
      });
      expect(dispute.id).toBe('dsp_100');
      expect(postSpy).toHaveBeenCalledWith(API_ENDPOINTS.DISPUTES.CREATE, {
        inventory_id: 'inv_1',
        reason: 'Wrong batch',
        details: 'Expired strip shown at counter',
      });

      postSpy.mockResolvedValueOnce({ data: { ok: true } });
      const responded = await pharmacyService.respondToDispute('dsp_100', {
        response: 'Stock updated and batch verified.',
        corrected_qty: 10,
      });
      expect(responded.ok).toBe(true);
      expect(postSpy).toHaveBeenCalledWith(API_ENDPOINTS.PHARMACY.DISPUTE_RESPOND('dsp_100'), {
        response: 'Stock updated and batch verified.',
        corrected_qty: 10,
      });

      // Notifications mark read & read-all
      patchSpy.mockResolvedValueOnce({ data: { ok: true } });
      await customerService.markNotificationRead('ntf_1');
      expect(patchSpy).toHaveBeenCalledWith(API_ENDPOINTS.AUTH.NOTIFICATION_READ('ntf_1'));

      postSpy.mockResolvedValueOnce({ data: { ok: true } });
      await customerService.markAllNotificationsRead();
      expect(postSpy).toHaveBeenCalledWith(API_ENDPOINTS.AUTH.NOTIFICATIONS_READ_ALL);
    });
  });
});
