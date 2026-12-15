import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockSearchParams: Record<string, string> = {};
let mockSegments: string[] = ['(customer)'];

jest.mock('expo-router', () => {
  const React = require('react');
  return {
    useRouter: () => ({ push: mockPush, replace: mockReplace }),
    useLocalSearchParams: () => mockSearchParams,
    useSegments: () => mockSegments,
    useFocusEffect: (cb: () => void | (() => void)) => {
      React.useEffect(() => cb(), [cb]);
    },
    Slot: () => null,
    Stack: Object.assign(({ children }: { children: React.ReactNode }) => <>{children}</>, {
      Screen: () => null,
    }),
    Link: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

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
  return new Proxy(
    {},
    {
      get: () => (props: Record<string, unknown>) => <View {...props} />,
    }
  );
});

jest.mock('react-native-svg', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: (props: Record<string, unknown>) => <View {...props} />,
    Svg: (props: Record<string, unknown>) => <View {...props} />,
    Rect: (props: Record<string, unknown>) => <View {...props} />,
    Path: (props: Record<string, unknown>) => <View {...props} />,
  };
});

const mockUseCameraPermissions = jest.fn();
jest.mock('expo-camera', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    useCameraPermissions: () => mockUseCameraPermissions(),
    CameraView: (props: Record<string, unknown>) => <View testID="camera-view" {...props} />,
  };
});

const mockUseAuth = jest.fn();
jest.mock('../src/store/auth.store', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useAuth: () => mockUseAuth(),
}));

const mockOverviewQuery = jest.fn();
const mockMedicinesQuery = jest.fn();
const mockMedicineDetailQuery = jest.fn();
const mockPharmaciesQuery = jest.fn();
const mockPharmacyDetailQuery = jest.fn();
const mockBarcodeMutation = jest.fn();

jest.mock('../src/hooks/useCustomerQueries', () => ({
  useOverviewQuery: () => mockOverviewQuery(),
  useMedicinesQuery: (params: unknown) => mockMedicinesQuery(params),
  useMedicineDetailQuery: (id: string) => mockMedicineDetailQuery(id),
  usePharmaciesQuery: (params: unknown) => mockPharmaciesQuery(params),
  usePharmacyDetailQuery: (id: string) => mockPharmacyDetailQuery(id),
  useBarcodeLookupMutation: () => mockBarcodeMutation(),
}));

jest.mock('../src/features/customer/location/locationStore', () => ({
  isValidCoordinatePair: (lat: unknown, lng: unknown) =>
    typeof lat === 'number' && typeof lng === 'number' && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180,
  useCustomerLocation: () => ({
    location: null,
    radiusKm: 10,
    permissionState: 'unknown',
    locating: false,
    locationError: null,
    setRadiusKm: jest.fn(),
    setSelectedLocation: jest.fn(),
    clearLocation: jest.fn(),
    requestGpsLocation: jest.fn(),
  }),
}));

jest.mock('../src/features/customer/maps/OsmLeafletMap', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    OsmLeafletMap: (props: Record<string, unknown>) => <View testID="osm-map" {...props} />,
  };
});

import CustomerDashboardScreen from '../app/(customer)/(tabs)/index';
import MedicineSearchScreen from '../app/(customer)/(tabs)/search';
import BarcodeScannerScreen from '../app/(customer)/barcode';
import MedicineDetailScreen from '../app/(customer)/medicine/[id]';
import PharmaciesScreen from '../app/(customer)/(tabs)/nearby';
import RootLayout from '../app/_layout';

describe('Phase 2 Customer Core Screens', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSearchParams = {};
    mockSegments = ['(customer)'];
    mockUseAuth.mockReturnValue({
      status: 'authenticated',
      user: {
        id: 'usr_1',
        email: 'maya@demo.medinear.app',
        role: 'customer',
        full_name: 'Maya Patel',
        city: 'San Francisco',
        preferred_radius_km: 10,
        status: 'active',
      },
      logout: jest.fn(),
    });
    mockUseCameraPermissions.mockReturnValue([{ granted: true }, jest.fn()]);
    mockBarcodeMutation.mockReturnValue({
      isPending: false,
      mutateAsync: jest.fn(),
    });
  });

  it('renders Customer dashboard with greeting, categories, and medicines', async () => {
    mockOverviewQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: {
        categories: [{ id: 'cat_1', name: 'Cardiology', slug: 'cardio', description: '', medicine_count: 3 }],
        stats: { verifiedPharmacies: 4, freshStockProofRatio: 88, totalAvailableUnits: 420 },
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
          brand_name: 'LipiGuard 20mg',
          molecule_name: 'Atorvastatin',
          strength: '20mg',
          dosage_form: 'Tablet',
          mrp: 18,
          lowest_price: 14.5,
          savings_vs_mrp: 3.5,
          manufacturer: 'MedCore',
          pharmacies_in_stock: 2,
          fresh_verified_count: 1,
          total_available_units: 30,
          rx_required: 1,
          alternatives_count: 1,
        },
      ],
      refetch: jest.fn(),
    });

    await render(<CustomerDashboardScreen />);
    expect(screen.getByText('Hello, Maya Patel')).toBeTruthy();
    expect(screen.getByText('Cardiology')).toBeTruthy();
    expect(screen.getByText('LipiGuard 20mg')).toBeTruthy();
    expect(screen.getByText('2 pharmacies')).toBeTruthy();
  });

  it('renders API error state on Customer dashboard when overview fails', async () => {
    mockOverviewQuery.mockReturnValue({
      isLoading: false,
      isError: true,
      isRefetching: false,
      error: new Error('Backend unavailable'),
      refetch: jest.fn(),
    });
    mockMedicinesQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: [],
      refetch: jest.fn(),
    });

    await render(<CustomerDashboardScreen />);
    expect(screen.getByText('Backend unavailable')).toBeTruthy();
  });

  it('debounces medicine search input before querying backend', async () => {
    jest.useFakeTimers();
    try {
      mockOverviewQuery.mockReturnValue({ data: { categories: [] } });
      mockMedicinesQuery.mockReturnValue({
        isLoading: false,
        isError: false,
        isRefetching: false,
        data: [],
        refetch: jest.fn(),
      });

      await render(<MedicineSearchScreen />);
      const input = screen.getByPlaceholderText('Search brand, generic, strength, barcode...');

      await fireEvent.changeText(input, 'Amox');
      expect(mockMedicinesQuery).toHaveBeenLastCalledWith({
        q: '',
        category: 'all',
        rx: '',
        lat: null,
        lng: null,
      });

      await act(async () => {
        jest.advanceTimersByTime(350);
      });
      expect(mockMedicinesQuery).toHaveBeenLastCalledWith({
        q: 'Amox',
        category: 'all',
        rx: '',
        lat: null,
        lng: null,
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it('handles barcode lookup success and not-found error', async () => {
    const mutateAsync = jest
      .fn()
      .mockResolvedValueOnce({
        id: 'med_1',
        brand_name: 'LipiGuard 20mg',
        molecule_name: 'Atorvastatin',
        strength: '20mg',
        dosage_form: 'Tablet',
      })
      .mockRejectedValueOnce(new Error('No medicine found matching barcode 000000.'));

    mockBarcodeMutation.mockReturnValue({ isPending: false, mutateAsync });

    await render(<BarcodeScannerScreen />);
    const input = screen.getByPlaceholderText('e.g. 8901058000012');

    await fireEvent.changeText(input, '8901058000012');
    await fireEvent.press(screen.getByText('Look Up Barcode'));
    await waitFor(() => expect(screen.getByText('LipiGuard 20mg')).toBeTruthy());

    await fireEvent.changeText(input, '000000');
    await fireEvent.press(screen.getByText('Look Up Barcode'));
    await waitFor(() =>
      expect(screen.getByText('No medicine found matching barcode 000000.')).toBeTruthy()
    );
  });

  it('shows camera permission denial fallback and manual search option', async () => {
    const requestPermission = jest.fn();
    mockUseCameraPermissions.mockReturnValue([{ granted: false }, requestPermission]);

    await render(<BarcodeScannerScreen />);
    expect(screen.getByText('Camera access needed')).toBeTruthy();
    await fireEvent.press(screen.getByText('Allow Camera'));
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Search by Name Instead')).toBeTruthy();
  });

  it('renders medicine details, stale stock proof warning, and alternatives with pharmacist notice', async () => {
    mockSearchParams = { id: 'med_1' };
    mockMedicineDetailQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      data: {
        medicine: {
          id: 'med_1',
          brand_name: 'LipiGuard 20mg',
          molecule_name: 'Atorvastatin',
          category_name: 'Cardiology',
          strength: '20mg',
          dosage_form: 'Tablet',
          pack_size: '10 tablets',
          mrp: 18,
          barcode: '8901058000012',
          rx_required: 1,
          manufacturer: 'MedCore Pharma',
          description: 'Lipid lowering tablet.',
        },
        listings: [
          {
            id: 'inv_1',
            pharmacy_id: 'phm_1',
            medicine_id: 'med_1',
            price: 15.5,
            available_qty: 8,
            confirmation_status: 'confirmed',
            freshness: { score: 25, label: 'Stale', ageMinutes: 900 },
            parent_org_name: 'BayCare Pharmacy',
            branch_name: 'Mission',
            address: '100 Mission St',
            neighborhood: 'Mission',
            reliability_score: 91,
          },
        ],
        alternatives: [
          {
            id: 'med_2',
            brand_name: 'AtorvaSave 20mg',
            molecule_name: 'Atorvastatin',
            category_name: 'Cardiology',
            strength: '20mg',
            dosage_form: 'Tablet',
            pack_size: '10 tablets',
            mrp: 12,
            equivalence_type: 'Exact Generic',
            notes: 'Same molecule',
            pharmacies_available: 3,
            lowest_price: 11.2,
            estimated_savings: 6.8,
          },
        ],
      },
    });

    await render(<MedicineDetailScreen />);
    expect(screen.getByText('LipiGuard 20mg')).toBeTruthy();
    expect(screen.getByText('Stale Stock Proof')).toBeTruthy();
    expect(screen.getByText('AtorvaSave 20mg')).toBeTruthy();
    expect(
      screen.getByText(/Consult a qualified pharmacist or doctor before substituting/i)
    ).toBeTruthy();
  });

  it('renders verified pharmacy availability list', async () => {
    mockPharmaciesQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: [
        {
          id: 'phm_1',
          parent_org_name: 'BayCare Pharmacy',
          branch_name: 'Downtown',
          address: '200 Market St',
          city: 'San Francisco',
          hours: '08:00 AM - 10:00 PM',
          is_24_7: 0,
          reliability_score: 95,
          in_stock_skus: 18,
          total_skus: 20,
        },
      ],
      refetch: jest.fn(),
    });

    await render(<PharmaciesScreen />);
    expect(screen.getByText('BayCare Pharmacy — Downtown')).toBeTruthy();
    expect(screen.getByText('Reliability 95%')).toBeTruthy();
  });

  it('enforces Customer/Pharmacy role navigation isolation', async () => {
    mockUseAuth.mockReturnValue({
      status: 'authenticated',
      user: { id: 'usr_phm', role: 'pharmacy', full_name: 'BayCare Ops' },
    });
    mockSegments = ['(customer)'];

    await render(<RootLayout />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(pharmacy)'));
    const customerTree = await render(<CustomerDashboardScreen />);
    expect(customerTree.toJSON()).toBeNull();
  });
});
