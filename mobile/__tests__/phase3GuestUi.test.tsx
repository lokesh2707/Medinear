import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';

const mockPush = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: mockBack }),
  useLocalSearchParams: () => ({}),
}));

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
  };
});

jest.mock('lucide-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  return new Proxy({}, { get: () => (props: Record<string, unknown>) => <View {...props} /> });
});

jest.mock('react-native-webview', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    WebView: () => <View testID="leaflet-webview" />,
  };
});

const mockUseAuth = jest.fn();
jest.mock('../src/store/auth.store', () => ({
  useAuth: () => mockUseAuth(),
}));

const mockSetSelectedLocation = jest.fn();
jest.mock('../src/features/customer/location/locationStore', () => ({
  useCustomerLocation: () => ({
    location: { lat: 16.9891, lng: 82.2475, label: 'Kakinada, AP', source: 'gps' },
    locating: false,
    locationError: null,
    setSelectedLocation: mockSetSelectedLocation,
    requestGpsLocation: jest.fn(),
  }),
  isValidCoordinatePair: (lat: unknown, lng: unknown) =>
    typeof lat === 'number' && typeof lng === 'number',
}));

const mockOverviewQuery = jest.fn();
const mockMedicinesQuery = jest.fn();
const mockReservationsQuery = jest.fn();
const mockUpdateProfileMut = jest.fn();

jest.mock('../src/hooks/useCustomerQueries', () => ({
  useOverviewQuery: () => mockOverviewQuery(),
  useMedicinesQuery: () => mockMedicinesQuery(),
  useReservationsQuery: () => mockReservationsQuery(),
  useGeocodeSearchMutation: () => ({ isPending: false, mutateAsync: jest.fn() }),
  useReverseGeocodeMutation: () => ({ isPending: false, mutateAsync: jest.fn() }),
  useUpdateProfileMutation: () => mockUpdateProfileMut(),
}));

import CustomerDashboardScreen from '../app/(customer)/(tabs)/index';
import ReservationsListScreen from '../app/(customer)/(tabs)/reservations';
import CustomerProfileScreen from '../app/(customer)/(tabs)/profile';
import LocationPickerScreen from '../app/(customer)/location';

describe('Phase 3 — Customer Guest Home, Account, Reservations & Location UI', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOverviewQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: {
        categories: [{ id: 'cat_1', name: 'Pain & Fever', slug: 'pain', description: '', medicine_count: 2 }],
        stats: { verifiedPharmacies: 14, freshStockProofRatio: 96, totalAvailableUnits: 840 },
      },
      refetch: jest.fn(),
    });
    mockMedicinesQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: [
        {
          id: 'med_1',
          brand_name: 'Dolo 650',
          molecule_name: 'Paracetamol',
          strength: '650 mg',
          dosage_form: 'Tablet',
          mrp: 34,
          rx_required: 0,
          manufacturer: 'Micro Labs',
          pharmacies_in_stock: 4,
          fresh_verified_count: 4,
          total_available_units: 120,
          lowest_price: 30,
          savings_vs_mrp: 4,
          nearest_km: 1.2,
          alternatives_count: 1,
        },
      ],
      refetch: jest.fn(),
    });
    mockReservationsQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: [],
      refetch: jest.fn(),
    });
    mockUpdateProfileMut.mockReturnValue({ isPending: false, mutateAsync: jest.fn() });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders Customer Home in guest mode with categories, medicines, Sign In, and Pharmacy Login', async () => {
    mockUseAuth.mockReturnValue({
      status: 'unauthenticated',
      user: null,
      unreadCount: 0,
      logout: jest.fn(),
    });

    await render(<CustomerDashboardScreen />);
    expect(screen.getAllByText('Find medicines near you').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Sign In')).toBeTruthy();
    expect(screen.getByText('Pharmacy')).toBeTruthy();
    expect(screen.getByText('Pain & Fever')).toBeTruthy();
    expect(screen.getByText('Dolo 650')).toBeTruthy();

    await act(async () => {
      await fireEvent.press(screen.getByText('Pharmacy'));
    });
    expect(mockPush).toHaveBeenCalledWith('/(auth)/login');
  });

  it('shows a logged-out confirmation after sign out', async () => {
    mockUseAuth.mockReturnValue({
      status: 'unauthenticated',
      user: null,
      unreadCount: 0,
      logout: jest.fn(),
      sessionNotice: 'Logged out successfully',
      clearSessionNotice: jest.fn(),
    });

    await render(<CustomerDashboardScreen />);
    expect(screen.getByText('Logged out successfully')).toBeTruthy();
    expect(screen.getByText('Sign In')).toBeTruthy();
  });

  it('shows sign-in gate on Reservations tab for guests without rendering protected errors', async () => {
    mockUseAuth.mockReturnValue({
      status: 'unauthenticated',
      user: null,
      unreadCount: 0,
      logout: jest.fn(),
    });

    await render(<ReservationsListScreen />);
    expect(screen.getByText('Sign in to view your reservations')).toBeTruthy();
    expect(screen.getByText('Customer Sign In')).toBeTruthy();
    expect(screen.getByText('Create Account')).toBeTruthy();
  });

  it('shows Customer Sign In, Create Account, and Pharmacy Partner Login on guest Account screen', async () => {
    mockUseAuth.mockReturnValue({
      status: 'unauthenticated',
      user: null,
      unreadCount: 0,
      logout: jest.fn(),
    });

    await render(<CustomerProfileScreen />);
    expect(screen.getByText('Customer Account')).toBeTruthy();
    expect(screen.getByText('Customer Sign In')).toBeTruthy();
    expect(screen.getByText('Create Customer Account')).toBeTruthy();
    expect(screen.getByText('Pharmacy Partner Login')).toBeTruthy();
  });

  it('renders authenticated customer profile and reservations normally, and blocks pharmacy role from customer Account', async () => {
    mockUseAuth.mockReturnValue({
      status: 'authenticated',
      user: {
        id: 'usr_c',
        email: 'maya@test.app',
        role: 'customer',
        full_name: 'Maya Patel',
        phone: '9876543210',
        address: 'Main Rd',
        area: 'Kakinada',
        city: 'Kakinada',
        state: 'AP',
        pin_code: '533003',
        preferred_radius_km: 10,
        allergies: '',
        status: 'active',
      },
      unreadCount: 2,
      setUserProfile: jest.fn(),
      logout: jest.fn(),
    });

    await render(<CustomerProfileScreen />);
    expect(screen.getByDisplayValue('Maya Patel')).toBeTruthy();
    expect(screen.getByText('Save Profile')).toBeTruthy();
  });

  it('blocks pharmacy role from customer Account screen', async () => {
    mockUseAuth.mockReturnValue({
      status: 'authenticated',
      user: { id: 'usr_p', role: 'pharmacy', email: 'p@test.app', full_name: 'Pharm', status: 'active' },
      unreadCount: 0,
      logout: jest.fn(),
    });
    const tree = await render(<CustomerProfileScreen />);
    expect(tree.toJSON()).toBeNull();
  });

  it('allows guests to use Location picker for active session without Save to Profile', async () => {
    mockUseAuth.mockReturnValue({
      status: 'unauthenticated',
      user: null,
      setUserProfile: jest.fn(),
    });

    await render(<LocationPickerScreen />);
    expect(screen.getByText('Active Discovery Location')).toBeTruthy();
    expect(screen.getByText('Done')).toBeTruthy();
    expect(screen.queryByText('Save to Profile')).toBeNull();
    expect(screen.getByText(/Active for this browsing session/i)).toBeTruthy();
  });
});
