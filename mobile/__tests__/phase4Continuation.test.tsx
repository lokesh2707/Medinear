import React from 'react';
import { Text, View } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};
let mockSegments: string[] = ['(auth)', 'login'];
let mockSlotRender: (() => React.ReactNode) | null = null;

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack }),
  useLocalSearchParams: () => mockParams,
  useSegments: () => mockSegments,
  Link: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  Slot: () => {
    const React = require('react');
    const { View } = require('react-native');
    return mockSlotRender ? <>{mockSlotRender()}</> : <View testID="router-slot" />;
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

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

jest.mock('../src/components/SplashScreenView', () => {
  const React = require('react');
  const { Text } = require('react-native');
  return {
    SplashScreenView: () => <Text testID="splash-screen">MediNear Splash</Text>,
  };
});

const mockSecureGet = jest.fn();
const mockSecureSet = jest.fn();
const mockSecureDelete = jest.fn();

jest.mock('expo-secure-store', () => ({
  getItemAsync: (...args: unknown[]) => mockSecureGet(...args),
  setItemAsync: (...args: unknown[]) => mockSecureSet(...args),
  deleteItemAsync: (...args: unknown[]) => mockSecureDelete(...args),
}));

const mockGetMe = jest.fn();
const mockLogin = jest.fn();
const mockRegister = jest.fn();
const mockLogout = jest.fn();
const mockCheckHealth = jest.fn().mockResolvedValue({ ok: true });

jest.mock('../src/services/auth.service', () => ({
  authService: {
    getMe: (...args: unknown[]) => mockGetMe(...args),
    login: (...args: unknown[]) => mockLogin(...args),
    register: (...args: unknown[]) => mockRegister(...args),
    logout: (...args: unknown[]) => mockLogout(...args),
    checkHealth: (...args: unknown[]) => mockCheckHealth(...args),
  },
}));

const mockMedicineDetailQuery = jest.fn();
const mockCreateReservationMut = jest.fn();
const mockMyDisputesQuery = jest.fn();
const mockCreateDisputeMut = jest.fn();

jest.mock('../src/hooks/useCustomerQueries', () => ({
  useMedicineDetailQuery: (...args: unknown[]) => mockMedicineDetailQuery(...args),
  useCreateReservationMutation: () => mockCreateReservationMut(),
  useMyDisputesQuery: () => mockMyDisputesQuery(),
  useCreateDisputeMutation: () => mockCreateDisputeMut(),
  useGeocodeSearchMutation: () => ({ isPending: false, mutateAsync: jest.fn() }),
  useReverseGeocodeMutation: () => ({ isPending: false, mutateAsync: jest.fn() }),
}));

import { setStoredAuthToken } from '../src/api/client';
import { AuthProvider, useAuth } from '../src/store/auth.store';
import RootLayout from '../app/_layout';
import MedicineDetailScreen from '../app/(customer)/medicine/[id]';
import CreateReservationScreen from '../app/(customer)/reserve';
import CustomerDisputesScreen from '../app/(customer)/disputes';
import LoginScreen from '../app/(auth)/login';
import RegisterScreen from '../app/(auth)/register';

const customerUser = {
  id: 'usr_cust_1',
  email: 'cust@medinear.app',
  role: 'customer' as const,
  full_name: 'Maya Patel',
  phone: '555-0100',
  address: '100 Main St',
  area: 'Mission',
  city: 'Hyderabad',
  state: 'TS',
  pin_code: '500001',
  preferred_radius_km: 10,
  allergies: '',
  lat: null,
  lng: null,
  status: 'active',
};

const pharmacyUser = {
  id: 'usr_pharm_1',
  email: 'pharm@medinear.app',
  role: 'pharmacy' as const,
  full_name: 'Apex Care',
  phone: '555-0200',
  address: '200 Market St',
  area: 'KPHB',
  city: 'Hyderabad',
  state: 'TS',
  pin_code: '500072',
  preferred_radius_km: 10,
  allergies: '',
  lat: null,
  lng: null,
  status: 'active',
};

const adminUser = {
  ...customerUser,
  id: 'usr_admin_1',
  role: 'admin' as const,
};

function renderWithAuthProvider(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider>{ui}</AuthProvider>
    </QueryClientProvider>,
  );
}

describe('Phase 4 Guest Reservation Continuation & Auth Integration', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    await setStoredAuthToken(null);
    mockParams = {};
    mockSegments = ['(auth)', 'login'];
    mockSlotRender = null;
    mockSecureGet.mockResolvedValue(null);
    mockSecureSet.mockResolvedValue(undefined);
    mockSecureDelete.mockResolvedValue(undefined);
    mockCreateReservationMut.mockReturnValue({ isPending: false, mutateAsync: jest.fn() });
    mockMyDisputesQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: [],
      refetch: jest.fn(),
    });
    mockCreateDisputeMut.mockReturnValue({ isPending: false, mutateAsync: jest.fn() });
    mockMedicineDetailQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isSuccess: false,
      data: undefined,
      refetch: jest.fn(),
    });
  });

  it('1-3. Guest tapping Reserve Stock saves pending action and navigates to customer login', async () => {
    mockParams = { id: 'med_1' };
    mockMedicineDetailQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isSuccess: true,
      refetch: jest.fn(),
      data: {
        medicine: {
          id: 'med_1',
          brand_name: 'FeverEase 650',
          molecule_name: 'Paracetamol',
          strength: '650mg',
          dosage_form: 'Tablet',
          pack_size: '15s',
          rx_required: 0,
          mrp: 40,
          manufacturer: 'MediCorp',
        },
        listings: [
          {
            id: 'inv_1',
            inventory_id: 'inv_1',
            pharmacy_id: 'phm_1',
            medicine_id: 'med_1',
            price: 35,
            total_qty: 20,
            locked_qty: 0,
            available_qty: 12,
            confirmation_status: 'confirmed',
            verified_at: null,
            verified_by: '',
            incorrect_flag_count: 0,
            updated_at: '',
            parent_org_name: 'Apollo Care',
            branch_name: 'KPHB',
            address: 'JNTU Rd',
            neighborhood: 'KPHB',
            phone: '999',
            hours: '24/7',
            is_24_7: 1,
            reliability_score: 98,
            rating_avg: 4.8,
            review_count: 10,
            distance_km: 1.2,
            savings: 5,
            freshness: { score: 95, label: 'Fresh', ageMinutes: 5 },
            smart_rank_score: 95,
          },
        ],
        alternatives: [],
      },
    });

    let capturedPending: unknown = null;
    function Inspector() {
      const auth = useAuth();
      capturedPending = auth.pendingAuthAction;
      return <MedicineDetailScreen />;
    }

    renderWithAuthProvider(<Inspector />);
    await waitFor(() => expect(screen.getByText('Reserve Stock')).toBeTruthy());

    fireEvent.press(screen.getByText('Reserve Stock'));

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/(auth)/login');
      expect(capturedPending).toEqual({
        type: 'reserve',
        params: expect.objectContaining({
          inventoryId: 'inv_1',
          medicineId: 'med_1',
          medicineName: 'FeverEase 650',
          pharmacyName: 'Apollo Care — KPHB',
        }),
      });
    });
  });

  it('4 & 14. Switching to registration preserves pending action, and login failure does not corrupt pending state', async () => {
    mockLogin.mockRejectedValueOnce(new Error('Invalid credentials'));

    function Harness() {
      const auth = useAuth();
      return (
        <View>
          <Text testID="pending-type">{auth.pendingAuthAction?.type ?? 'none'}</Text>
          <Text
            testID="seed-pending"
            onPress={() =>
              auth.setPendingAuthAction({
                type: 'reserve',
                params: {
                  inventoryId: 'inv_1',
                  medicineId: 'med_1',
                  medicineName: 'FeverEase 650',
                },
              })
            }
          >
            Seed
          </Text>
          <Text
            testID="try-bad-login"
            onPress={() => {
              auth.login({ email: 'bad@medinear.app', password: 'wrongpass' }).catch(() => {});
            }}
          >
            BadLogin
          </Text>
          <RegisterScreen />
        </View>
      );
    }

    renderWithAuthProvider(<Harness />);
    await waitFor(() => expect(screen.getByTestId('pending-type').props.children).toBe('none'));

    fireEvent.press(screen.getByTestId('seed-pending'));
    await waitFor(() => expect(screen.getByTestId('pending-type').props.children).toBe('reserve'));
    expect(
      screen.getByText('Create a customer account to continue reserving FeverEase 650.'),
    ).toBeTruthy();

    fireEvent.press(screen.getByTestId('try-bad-login'));
    await waitFor(() => expect(mockLogin).toHaveBeenCalled());
    expect(screen.getByTestId('pending-type').props.children).toBe('reserve');
  });

  it('5 & 6. Customer login resumes intended reservation and consumes pending action exactly once', async () => {
    mockLogin.mockResolvedValueOnce({
      token: 'tok_cust',
      user: customerUser,
      pharmacies: [],
      unreadNotifications: 0,
    });

    let authRef: ReturnType<typeof useAuth> | null = null;
    mockSlotRender = function SlotHarness() {
      const auth = useAuth();
      authRef = auth;
      return <Text testID="pending-after">{auth.pendingAuthAction?.type ?? 'none'}</Text>;
    };

    await render(<RootLayout />);
    await waitFor(() => expect(authRef?.status).toBe('unauthenticated'));

    await act(async () => {
      authRef?.setPendingAuthAction({
        type: 'reserve',
        params: {
          inventoryId: 'inv_1',
          medicineId: 'med_1',
          medicineName: 'FeverEase 650',
          pharmacyName: 'Apollo Care (KPHB)',
          price: '35',
          availableQty: '12',
          quantity: 2,
        },
      });
    });

    await act(async () => {
      await authRef?.login({ email: 'cust@medinear.app', password: 'Secret123!' });
    });

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith(
        expect.stringContaining('/(customer)/reserve?inventoryId=inv_1'),
      );
      expect(mockReplace).toHaveBeenCalledWith(expect.stringContaining('medicineId=med_1'));
      expect(mockReplace).toHaveBeenCalledWith(expect.stringContaining('quantity=2'));
      expect(screen.getByTestId('pending-after').props.children).toBe('none');
    });

    // Consuming again returns null
    expect((authRef as ReturnType<typeof useAuth> | null)?.consumePendingAuthAction()).toBeNull();
  });

  it('7 & 8. CreateReservationScreen refreshes live price/stock and requires reconfirmation when changed', async () => {
    mockParams = {
      inventoryId: 'inv_1',
      medicineId: 'med_1',
      medicineName: 'FeverEase 650',
      pharmacyName: 'Apollo Care (KPHB)',
      price: '35',
      availableQty: '12',
      quantity: '2',
    };
    mockSecureGet.mockResolvedValue('tok_cust');
    mockGetMe.mockResolvedValue({
      user: customerUser,
      pharmacies: [],
      unreadNotifications: 0,
    });
    mockMedicineDetailQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isSuccess: true,
      refetch: jest.fn(),
      data: {
        medicine: { id: 'med_1', brand_name: 'FeverEase 650' },
        listings: [
          {
            id: 'inv_1',
            inventory_id: 'inv_1',
            price: 42,
            available_qty: 5,
            parent_org_name: 'Apollo Care',
            branch_name: 'KPHB',
          },
        ],
        alternatives: [],
      },
    });

    const createMut = jest.fn().mockResolvedValue({ id: 'res_1' });
    mockCreateReservationMut.mockReturnValue({ isPending: false, mutateAsync: createMut });

    await renderWithAuthProvider(<CreateReservationScreen />);

    await waitFor(() => {
      expect(
        screen.getByText(
          'Live inventory updated: $42.00/unit · 5 available. Please confirm to proceed.',
        ),
      ).toBeTruthy();
    });

    // Confirm Stock Lock should be blocked until Confirm Updated Terms is tapped
    fireEvent.press(screen.getByText('Confirm Stock Lock'));
    expect(createMut).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Confirm Updated Terms'));
    await fireEvent.press(screen.getByText('Confirm Stock Lock'));

    await waitFor(() =>
      expect(createMut).toHaveBeenCalledWith({
        inventory_id: 'inv_1',
        quantity: 2,
        notes: '',
      }),
    );
  });

  it('9 & 10. Pharmacy login clears customer pending action and redirects to pharmacy dashboard', async () => {
    mockLogin.mockResolvedValueOnce({
      token: 'tok_pharm',
      user: pharmacyUser,
      pharmacies: [],
      unreadNotifications: 0,
    });

    let authRef: ReturnType<typeof useAuth> | null = null;
    mockSlotRender = function SlotHarness() {
      const auth = useAuth();
      authRef = auth;
      return <Text testID="pending-state">{auth.pendingAuthAction?.type ?? 'none'}</Text>;
    };

    await render(<RootLayout />);
    await waitFor(() => expect(authRef?.status).toBe('unauthenticated'));

    await act(async () => {
      authRef?.setPendingAuthAction({
        type: 'reserve',
        params: { inventoryId: 'inv_1', medicineId: 'med_1' },
      });
    });

    await act(async () => {
      await authRef?.login({ email: 'pharm@medinear.app', password: 'Secret123!' });
    });

    await waitFor(() => {
      expect(screen.getByTestId('pending-state').props.children).toBe('none');
      expect(mockReplace).toHaveBeenCalledWith('/(pharmacy)');
    });
  });

  it('11. Super Admin mobile rejection remains intact', async () => {
    mockLogin.mockResolvedValueOnce({
      token: 'tok_admin',
      user: adminUser,
      pharmacies: [],
      unreadNotifications: 0,
    });

    let authRef: ReturnType<typeof useAuth> | null = null;
    function Harness() {
      const auth = useAuth();
      authRef = auth;
      return <Text testID="status">{auth.status}</Text>;
    }

    await renderWithAuthProvider(<Harness />);
    await waitFor(() => expect(authRef?.status).toBe('unauthenticated'));

    let caughtError: unknown = null;
    await act(async () => {
      try {
        await authRef?.login({ email: 'admin@medinear.app', password: 'Secret123!' });
      } catch (err) {
        caughtError = err;
      }
    });
    expect(caughtError).toBeInstanceOf(Error);
    expect((caughtError as Error).message).toMatch(/Super Admin/i);

    expect(mockSecureDelete).toHaveBeenCalled();
    expect(screen.getByTestId('status').props.children).toBe('unauthenticated');
  });

  it('12 & 13. Guest dispute flow requires customer auth and blocks unauthenticated/ineligible submissions', async () => {
    mockParams = { inventoryId: 'inv_1', medicineName: 'FeverEase 650' };
    const createDispute = jest.fn();
    mockCreateDisputeMut.mockReturnValue({ isPending: false, mutateAsync: createDispute });

    let capturedPending: unknown = null;
    function Harness() {
      const auth = useAuth();
      capturedPending = auth.pendingAuthAction;
      return <CustomerDisputesScreen />;
    }

    renderWithAuthProvider(<Harness />);
    await waitFor(() =>
      expect(screen.getByText('Sign In Required for Stock Disputes')).toBeTruthy(),
    );
    expect(createDispute).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText('Sign In to Continue'));
    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/(auth)/login');
      expect(capturedPending).toEqual({
        type: 'dispute',
        params: { inventoryId: 'inv_1', medicineName: 'FeverEase 650' },
      });
    });
  });

  it('15. Browse as Guest works from both login and registration screens', async () => {
    await renderWithAuthProvider(<LoginScreen />);
    await waitFor(() => expect(screen.getAllByText('Browse as Guest').length).toBeGreaterThan(0));
    fireEvent.press(screen.getByText('Browse as Guest'));
    expect(mockReplace).toHaveBeenCalledWith('/(customer)');

    mockReplace.mockClear();
    await renderWithAuthProvider(<RegisterScreen />);
    await waitFor(() => expect(screen.getAllByText('Browse as Guest').length).toBeGreaterThan(0));
    fireEvent.press(screen.getByText('Browse as Guest'));
    expect(mockReplace).toHaveBeenCalledWith('/(customer)');
  });
});
