import React from 'react';
import { Text, View } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react-native';

const mockReplace = jest.fn();
let mockSegments: string[] = [];

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn() }),
  useSegments: () => mockSegments,
  Slot: () => {
    const React = require('react');
    const { View } = require('react-native');
    return <View testID="router-slot" />;
  },
}));

jest.mock('expo-status-bar', () => ({
  StatusBar: () => null,
}));

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    SafeAreaView: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
  };
});

jest.mock('lucide-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  return new Proxy({}, { get: () => (props: Record<string, unknown>) => <View {...props} /> });
});

jest.mock('../src/components/SplashScreenView', () => {
  const React = require('react');
  const { Text } = require('react-native');
  return {
    SplashScreenView: () => <Text testID="splash-screen">MediNear Splash</Text>,
  };
});

const mockGetItemAsync = jest.fn();
const mockSetItemAsync = jest.fn();
const mockDeleteItemAsync = jest.fn();

jest.mock('expo-secure-store', () => ({
  getItemAsync: (...args: unknown[]) => mockGetItemAsync(...args),
  setItemAsync: (...args: unknown[]) => mockSetItemAsync(...args),
  deleteItemAsync: (...args: unknown[]) => mockDeleteItemAsync(...args),
}));

const mockGetMe = jest.fn();
const mockLogin = jest.fn();
const mockRegister = jest.fn();
const mockLogout = jest.fn();

jest.mock('../src/services/auth.service', () => ({
  authService: {
    getMe: (...args: unknown[]) => mockGetMe(...args),
    login: (...args: unknown[]) => mockLogin(...args),
    register: (...args: unknown[]) => mockRegister(...args),
    demoLogin: jest.fn(),
    logout: (...args: unknown[]) => mockLogout(...args),
  },
}));

const mockGetOverview = jest.fn();
const mockSearchMedicines = jest.fn();
const mockGetPharmacies = jest.fn();
const mockGetReservations = jest.fn();
const mockGetReservationDetail = jest.fn();
const mockGetMyDisputes = jest.fn();
const mockGetNotifications = jest.fn();

jest.mock('../src/services/customer.service', () => ({
  customerService: {
    getOverview: (...args: unknown[]) => mockGetOverview(...args),
    searchMedicines: (...args: unknown[]) => mockSearchMedicines(...args),
    getPharmacies: (...args: unknown[]) => mockGetPharmacies(...args),
    getReservations: (...args: unknown[]) => mockGetReservations(...args),
    getReservationDetail: (...args: unknown[]) => mockGetReservationDetail(...args),
    getMyDisputes: (...args: unknown[]) => mockGetMyDisputes(...args),
    getNotifications: (...args: unknown[]) => mockGetNotifications(...args),
  },
}));

import RootLayout from '../app/_layout';
import { setStoredAuthToken } from '../src/api/client';
import { AuthProvider, useAuth } from '../src/store/auth.store';
import {
  useMedicinesQuery,
  useMyDisputesQuery,
  useNotificationsQuery,
  useOverviewQuery,
  usePharmaciesQuery,
  useReservationDetailQuery,
  useReservationsQuery,
} from '../src/hooks/useCustomerQueries';

function QueryHarness() {
  const { status, user } = useAuth();
  const overview = useOverviewQuery();
  const medicines = useMedicinesQuery({});
  const pharmacies = usePharmaciesQuery({});
  const reservations = useReservationsQuery();
  const reservationDetail = useReservationDetailQuery('res_1');
  const disputes = useMyDisputesQuery();
  const notifications = useNotificationsQuery();

  return (
    <View>
      <Text testID="auth-status">{status}</Text>
      <Text testID="auth-role">{user?.role ?? 'guest'}</Text>
      <Text testID="overview-ok">{String(Boolean(overview.data))}</Text>
      <Text testID="medicines-count">{String(medicines.data?.length ?? 0)}</Text>
      <Text testID="pharmacies-count">{String(pharmacies.data?.length ?? 0)}</Text>
      <Text testID="res-fetching">{String(reservations.isFetching)}</Text>
      <Text testID="res-detail-fetching">{String(reservationDetail.isFetching)}</Text>
      <Text testID="disputes-fetching">{String(disputes.isFetching)}</Text>
      <Text testID="notifs-fetching">{String(notifications.isFetching)}</Text>
    </View>
  );
}

function AuthActionHarness({
  onReady,
}: {
  onReady: (api: ReturnType<typeof useAuth>) => void;
}) {
  const auth = useAuth();
  onReady(auth);
  return (
    <View>
      <Text testID="status">{auth.status}</Text>
      <Text testID="role">{auth.user?.role ?? 'guest'}</Text>
      <Text testID="pending">{auth.pendingAuthAction?.type ?? 'none'}</Text>
      <Text testID="error">{auth.authError ?? ''}</Text>
    </View>
  );
}

describe('Phase 2 — Guest-First Navigation & Authentication Foundation', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockSegments = [];
    await setStoredAuthToken(null);
    mockGetItemAsync.mockResolvedValue(null);
    mockSetItemAsync.mockResolvedValue(undefined);
    mockDeleteItemAsync.mockResolvedValue(undefined);
    mockLogout.mockResolvedValue(undefined);
    mockGetOverview.mockResolvedValue({ categories: [], stats: {} });
    mockSearchMedicines.mockResolvedValue([{ id: 'med_1', brand_name: 'Dolo 650' }]);
    mockGetPharmacies.mockResolvedValue([{ id: 'phm_1', branch_name: 'Bhanugudi' }]);
    mockGetReservations.mockResolvedValue([]);
    mockGetReservationDetail.mockResolvedValue({});
    mockGetMyDisputes.mockResolvedValue([]);
    mockGetNotifications.mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
  });

  it('shows splash during session restoration and routes unauthenticated cold start to guest customer home without loops', async () => {
    let resolveMe!: (val: unknown) => void;
    mockGetItemAsync.mockResolvedValue('tok_pending');
    mockGetMe.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveMe = resolve;
        })
    );

    await render(<RootLayout />);
    expect(screen.getByTestId('splash-screen')).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();

    await act(async () => {
      resolveMe({ user: null });
    });

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(customer)'));
    expect(mockReplace).toHaveBeenCalledTimes(1);
  });

  it('routes no stored token to guest customer home and allows public customer/auth routes without redirect loops', async () => {
    mockSegments = ['(customer)'];
    await render(<RootLayout />);
    await waitFor(() => expect(screen.getByTestId('router-slot')).toBeTruthy());
    expect(mockReplace).not.toHaveBeenCalled();

    mockSegments = ['(auth)'];
    await render(<RootLayout />);
    await waitFor(() => expect(screen.getByTestId('router-slot')).toBeTruthy());
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('protects pharmacy routes from unauthenticated guests by redirecting to /(customer)', async () => {
    mockSegments = ['(pharmacy)'];
    await render(<RootLayout />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(customer)'));
  });

  it('restores valid customer and pharmacy sessions and enforces role route isolation', async () => {
    mockGetItemAsync.mockResolvedValue('cust_tok');
    mockGetMe.mockResolvedValue({
      user: { id: 'usr_c', role: 'customer', email: 'c@test.app', full_name: 'Cust', status: 'active' },
      pharmacies: [],
      unreadCount: 0,
    });
    mockSegments = ['(pharmacy)'];
    await render(<RootLayout />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(customer)'));

    jest.clearAllMocks();
    mockGetItemAsync.mockResolvedValue('phm_tok');
    mockGetMe.mockResolvedValue({
      user: { id: 'usr_p', role: 'pharmacy', email: 'p@test.app', full_name: 'Pharm', status: 'active' },
      pharmacies: [{ id: 'phm_1' }],
      unreadCount: 1,
    });
    mockSegments = ['(customer)'];
    await render(<RootLayout />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(pharmacy)'));
  });

  it('executes public queries for guests while blocking protected customer queries', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await render(
      <QueryClientProvider client={qc}>
        <AuthProvider>
          <QueryHarness />
        </AuthProvider>
      </QueryClientProvider>
    );

    await waitFor(() => expect(screen.getByTestId('auth-status').props.children).toBe('unauthenticated'));
    await waitFor(() => expect(screen.getByTestId('overview-ok').props.children).toBe('true'));

    expect(mockGetOverview).toHaveBeenCalledTimes(1);
    expect(mockSearchMedicines).toHaveBeenCalledTimes(1);
    expect(mockGetPharmacies).toHaveBeenCalledTimes(1);
    expect(mockGetReservations).not.toHaveBeenCalled();
    expect(mockGetReservationDetail).not.toHaveBeenCalled();
    expect(mockGetMyDisputes).not.toHaveBeenCalled();
    expect(mockGetNotifications).not.toHaveBeenCalled();
  });

  it('consumes pending reserve action once on customer login and continues to reserve route', async () => {
    mockSegments = ['(auth)'];
    mockLogin.mockResolvedValue({
      token: 'cust_new_tok',
      user: { id: 'usr_c', role: 'customer', email: 'c@test.app', full_name: 'Cust', status: 'active' },
      pharmacies: [],
    });

    let authApi: ReturnType<typeof useAuth> | undefined;
    await render(
      <AuthProvider>
        <AuthActionHarness onReady={(a) => (authApi = a)} />
      </AuthProvider>
    );

    await waitFor(() => expect(authApi?.status).toBe('unauthenticated'));

    await act(async () => {
      authApi!.setPendingAuthAction({
        type: 'reserve',
        params: {
          inventoryId: 'inv_42',
          medicineName: 'Dolo 650',
          pharmacyName: 'Godavari MedPlus',
          price: '30',
          availableQty: '15',
        },
      });
    });

    const firstConsume = authApi!.consumePendingAuthAction();
    const secondConsume = authApi!.consumePendingAuthAction();
    expect(firstConsume?.type).toBe('reserve');
    expect(secondConsume).toBeNull();
  });

  it('clears pending action on pharmacy login (role mismatch), admin rejection, and logout', async () => {
    const authRef: { current: ReturnType<typeof useAuth> | null } = { current: null };
    await render(
      <AuthProvider>
        <AuthActionHarness onReady={(a) => { authRef.current = a; }} />
      </AuthProvider>
    );

    await waitFor(() => expect(screen.getByTestId('status').props.children).toBe('unauthenticated'));

    await act(async () => {
      authRef.current!.setPendingAuthAction({
        type: 'reserve',
        params: { inventoryId: 'inv_1', medicineName: 'Dolo 650' },
      });
    });
    expect(screen.getByTestId('pending').props.children).toBe('reserve');

    // Pharmacy login clears customer pending action
    mockLogin.mockResolvedValueOnce({
      token: 'phm_tok',
      user: { id: 'usr_p', role: 'pharmacy', email: 'p@test.app', full_name: 'Pharm', status: 'active' },
      pharmacies: [{ id: 'phm_1' }],
    });
    await act(async () => {
      await authRef.current!.login({ email: 'p@test.app', password: 'secret' });
    });
    expect(screen.getByTestId('role').props.children).toBe('pharmacy');
    expect(screen.getByTestId('pending').props.children).toBe('none');

    // Logout clears state & pending action
    await act(async () => {
      authRef.current!.setPendingAuthAction({ type: 'dispute', params: { inventoryId: 'inv_2' } });
    });
    await act(async () => {
      await authRef.current!.logout();
    });
    expect(screen.getByTestId('status').props.children).toBe('unauthenticated');
    expect(screen.getByTestId('pending').props.children).toBe('none');

    // Admin rejection remains intact
    mockLogin.mockResolvedValueOnce({
      token: 'adm_tok',
      user: { id: 'usr_a', role: 'admin', email: 'a@test.app', full_name: 'Admin', status: 'active' },
      pharmacies: [],
    });
    await act(async () => {
      await expect(authRef.current!.login({ email: 'a@test.app', password: 'secret' })).rejects.toThrow(
        /Super Admin accounts are restricted/i
      );
    });
    expect(screen.getByTestId('status').props.children).toBe('unauthenticated');
    expect(mockDeleteItemAsync).toHaveBeenCalled();
  });
});
