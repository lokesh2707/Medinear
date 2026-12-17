import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: mockBack }),
  useLocalSearchParams: () => mockParams,
  Tabs: Object.assign(({ children }: { children: React.ReactNode }) => <>{children}</>, {
    Screen: () => null,
  }),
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

jest.mock('react-native-qrcode-svg', () => {
  const React = require('react');
  const { View } = require('react-native');
  return (props: Record<string, unknown>) => <View testID="qr-code-svg" {...props} />;
});

let lastWebViewOnMessage: ((e: { nativeEvent: { data: string } }) => void) | null = null;
jest.mock('react-native-webview', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    WebView: React.forwardRef((props: { onMessage?: (e: { nativeEvent: { data: string } }) => void }, _ref: unknown) => {
      lastWebViewOnMessage = props.onMessage ?? null;
      return <View testID="leaflet-webview" />;
    }),
  };
});

const mockGetForegroundPermissions = jest.fn();
const mockRequestForegroundPermissions = jest.fn();
const mockGetCurrentPosition = jest.fn();

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: () => mockGetForegroundPermissions(),
  requestForegroundPermissionsAsync: () => mockRequestForegroundPermissions(),
  getCurrentPositionAsync: () => mockGetCurrentPosition(),
}));

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
}));

const mockSetUserProfile = jest.fn();
const mockSetUnreadCount = jest.fn();
const mockLogout = jest.fn();

jest.mock('../src/store/auth.store', () => ({
  useAuth: () => ({
    status: 'authenticated',
    user: {
      id: 'usr_1',
      email: 'maya@demo.medinear.app',
      role: 'customer',
      full_name: 'Maya Patel',
      phone: '555-0100',
      address: '100 Main St',
      area: 'Mission',
      city: 'San Francisco',
      state: 'CA',
      pin_code: '94103',
      preferred_radius_km: 10,
      allergies: '',
      lat: null,
      lng: null,
      status: 'active',
    },
    unreadCount: 2,
    setUserProfile: mockSetUserProfile,
    setUnreadCount: mockSetUnreadCount,
    setPendingAuthAction: jest.fn(),
    logout: mockLogout,
  }),
}));

const mockCreateReservationMut = jest.fn();
const mockCancelReservationMut = jest.fn();
const mockSubmitReviewMut = jest.fn();
const mockUpdateProfileMut = jest.fn();
const mockCreateDisputeMut = jest.fn();
const mockMyDisputesQuery = jest.fn();
const mockNotificationsQuery = jest.fn();
const mockMarkReadMut = jest.fn();
const mockMarkAllMut = jest.fn();

jest.mock('../src/hooks/useCustomerQueries', () => ({
  useGeocodeSearchMutation: () => ({ isPending: false, mutateAsync: jest.fn() }),
  useReverseGeocodeMutation: () => ({ isPending: false, mutateAsync: jest.fn() }),
  useCreateReservationMutation: () => mockCreateReservationMut(),
  useCancelReservationMutation: () => mockCancelReservationMut(),
  useReservationDetailQuery: jest.fn(),
  useReservationsQuery: jest.fn(),
  useMedicineDetailQuery: () => ({ data: undefined, isSuccess: false }),
  useSubmitReviewMutation: () => mockSubmitReviewMut(),
  useUpdateProfileMutation: () => mockUpdateProfileMut(),
  useMyDisputesQuery: () => mockMyDisputesQuery(),
  useCreateDisputeMutation: () => mockCreateDisputeMut(),
  useNotificationsQuery: () => mockNotificationsQuery(),
  useMarkNotificationReadMutation: () => mockMarkReadMut(),
  useMarkAllNotificationsReadMutation: () => mockMarkAllMut(),
}));

import {
  canDisplayReservationQr,
  formatServerCountdown,
} from '../src/features/customer/reservations/reservationUtils';
import { ReservationQrCard } from '../src/features/customer/reservations/ReservationQrCard';
import { OsmLeafletMap } from '../src/features/customer/maps/OsmLeafletMap';
import { PharmacyReviewsSection } from '../src/features/customer/reviews/PharmacyReviewsSection';
import {
  CustomerLocationProvider,
  isValidCoordinatePair,
  useCustomerLocation,
} from '../src/features/customer/location/locationStore';
import CreateReservationScreen from '../app/(customer)/reserve';
import CustomerProfileScreen from '../app/(customer)/(tabs)/profile';
import CustomerDisputesScreen from '../app/(customer)/disputes';
import NotificationsScreen from '../app/(customer)/notifications';

function LocationHarness() {
  const { location, permissionState, locationError, requestGpsLocation } = useCustomerLocation();
  const { Pressable, Text, View } = require('react-native');
  return (
    <View>
      <Text testID="perm-state">{permissionState}</Text>
      <Text testID="loc-label">{location?.label ?? 'none'}</Text>
      <Text testID="loc-err">{locationError ?? 'no-err'}</Text>
      <Pressable onPress={() => void requestGpsLocation()}>
        <Text>Get GPS</Text>
      </Pressable>
    </View>
  );
}

describe('Phase 3 Customer Discovery & Transactions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = {};
    lastWebViewOnMessage = null;
  });

  it('validates coordinate pairs strictly', () => {
    expect(isValidCoordinatePair(37.7749, -122.4194)).toBe(true);
    expect(isValidCoordinatePair(95, 10)).toBe(false);
    expect(isValidCoordinatePair(null, -122)).toBe(false);
  });

  it('handles GPS permission granted and denied states', async () => {
    mockGetForegroundPermissions.mockResolvedValueOnce({ status: 'granted', canAskAgain: true });
    mockGetCurrentPosition.mockResolvedValueOnce({
      coords: { latitude: 37.775, longitude: -122.419 },
    });

    await render(
      <CustomerLocationProvider>
        <LocationHarness />
      </CustomerLocationProvider>
    );

    await fireEvent.press(screen.getByText('Get GPS'));
    await waitFor(() => expect(screen.getByTestId('perm-state').props.children).toBe('granted'));
    expect(screen.getByTestId('loc-label').props.children).toContain('37.7750');

    mockGetForegroundPermissions.mockResolvedValueOnce({ status: 'denied', canAskAgain: true });
    mockRequestForegroundPermissions.mockResolvedValueOnce({ status: 'denied', canAskAgain: true });

    await fireEvent.press(screen.getByText('Get GPS'));
    await waitFor(() => expect(screen.getByTestId('perm-state').props.children).toBe('denied'));
    expect(screen.getByTestId('loc-err').props.children).toContain('denied');
  });

  it('handles OsmLeafletMap WebView bridge messages for pharmacy selection and pin drop', async () => {
    const onSelectPharmacy = jest.fn();
    const onPinSelect = jest.fn();

    await render(
      <OsmLeafletMap
        center={{ lat: 37.77, lng: -122.42 }}
        pharmacies={[{ id: 'phm_1', name: 'BayCare', lat: 37.78, lng: -122.41 }]}
        interactivePinSelect
        onSelectPharmacy={onSelectPharmacy}
        onPinSelect={onPinSelect}
      />
    );

    expect(screen.getByTestId('leaflet-webview')).toBeTruthy();
    await act(async () => {
      lastWebViewOnMessage?.({ nativeEvent: { data: JSON.stringify({ type: 'mapReady' }) } });
      lastWebViewOnMessage?.({
        nativeEvent: { data: JSON.stringify({ type: 'pharmacySelected', id: 'phm_1' }) },
      });
      lastWebViewOnMessage?.({
        nativeEvent: { data: JSON.stringify({ type: 'pinSelected', lat: 37.79, lng: -122.4 }) },
      });
    });

    expect(onSelectPharmacy).toHaveBeenCalledWith('phm_1');
    expect(onPinSelect).toHaveBeenCalledWith(37.79, -122.4);
  });

  it('validates and submits pharmacy reviews', async () => {
    const mutateAsync = jest.fn().mockResolvedValueOnce({ ok: true, id: 'rev_1' });
    mockSubmitReviewMut.mockReturnValue({ isPending: false, mutateAsync });

    await render(<PharmacyReviewsSection pharmacyId="phm_1" reviews={[]} />);
    await fireEvent.press(screen.getByText('Submit Review'));
    expect(screen.getByText('Please write a review between 4 and 600 characters.')).toBeTruthy();

    await fireEvent.changeText(
      screen.getByPlaceholderText('Share your pickup or stock experience (4–600 chars)'),
      'Fast pickup and verified stock.'
    );
    await fireEvent.press(screen.getByText('Submit Review'));
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        rating: 5,
        comment: 'Fast pickup and verified stock.',
      })
    );
  });

  it('enforces reservation QR display and server countdown rules', async () => {
    const now = Date.UTC(2026, 0, 1, 12, 0, 0);
    const future = new Date(now + 10 * 60 * 1000).toISOString();
    const past = new Date(now - 60 * 1000).toISOString();

    expect(formatServerCountdown(future, now)).toEqual({
      label: '10:00',
      expired: false,
      secondsLeft: 600,
    });
    expect(canDisplayReservationQr('pending', future, 'MEDINEAR:QR:MN-123456:SIGAA', now)).toBe(true);
    expect(canDisplayReservationQr('cancelled', future, 'MEDINEAR:QR:MN-123456:SIGAA', now)).toBe(false);
    expect(canDisplayReservationQr('confirmed', past, 'MEDINEAR:QR:MN-123456:SIGAA', now)).toBe(false);

    await render(
      <ReservationQrCard
        nowMs={now}
        reservation={{
          id: 'res_1',
          code: 'MN-123456',
          qr_token: 'MEDINEAR:QR:MN-123456:SIGAA',
          customer_id: 'usr_1',
          pharmacy_id: 'phm_1',
          inventory_id: 'inv_1',
          medicine_id: 'med_1',
          quantity: 1,
          unit_price: 10,
          total_price: 10,
          status: 'confirmed',
          expires_at: future,
          created_at: new Date(now).toISOString(),
          confirmed_at: new Date(now).toISOString(),
          fulfilled_at: null,
          notes: '',
          brand_name: 'LipiGuard',
        }}
      />
    );
    expect(screen.getByTestId('qr-code-svg')).toBeTruthy();
  });

  it('prevents invalid reservation quantity and submits valid reservation once', async () => {
    mockParams = {
      inventoryId: 'inv_1',
      medicineName: 'LipiGuard 20mg',
      pharmacyName: 'BayCare',
      price: '15',
      availableQty: '3',
    };
    const mutateAsync = jest.fn().mockResolvedValueOnce({ id: 'res_99' });
    mockCreateReservationMut.mockReturnValue({ isPending: false, mutateAsync });

    await render(<CreateReservationScreen />);
    await fireEvent.changeText(screen.getByDisplayValue('1'), '5');
    await fireEvent.press(screen.getByText('Confirm Stock Lock'));
    expect(screen.getByText('Only 3 unit(s) currently available.')).toBeTruthy();
    expect(mutateAsync).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByDisplayValue('5'), '2');
    await fireEvent.press(screen.getByText('Confirm Stock Lock'));
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        inventory_id: 'inv_1',
        quantity: 2,
        notes: '',
      })
    );
    expect(mockReplace).toHaveBeenCalledWith('/(customer)/reservation/res_99');
  });

  it('validates and updates customer profile', async () => {
    const mutateAsync = jest.fn().mockResolvedValueOnce({
      id: 'usr_1',
      full_name: 'Maya P.',
      role: 'customer',
    });
    mockUpdateProfileMut.mockReturnValue({ isPending: false, mutateAsync });

    await render(<CustomerProfileScreen />);
    await fireEvent.changeText(screen.getByDisplayValue('Maya Patel'), 'M');
    await fireEvent.press(screen.getByText('Save Profile'));
    expect(screen.getByText('Full name must be at least 2 characters.')).toBeTruthy();

    await fireEvent.changeText(screen.getByDisplayValue('M'), 'Maya P.');
    await fireEvent.press(screen.getByText('Save Profile'));
    await waitFor(() => expect(mockSetUserProfile).toHaveBeenCalled());
  });

  it('creates and lists customer disputes and notifications', async () => {
    mockParams = { inventoryId: 'inv_1', medicineName: 'LipiGuard 20mg' };
    const createDispute = jest.fn().mockResolvedValueOnce({ ok: true, id: 'dsp_1' });
    mockCreateDisputeMut.mockReturnValue({ isPending: false, mutateAsync: createDispute });
    mockMyDisputesQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: [
        {
          id: 'dsp_0',
          brand_name: 'FeverEase 650',
          parent_org_name: 'BayCare',
          branch_name: 'Mission',
          reason: 'Out of Stock at Counter',
          details: 'Shelf empty',
          status: 'open',
          pharmacy_response: '',
        },
      ],
      refetch: jest.fn(),
    });

    await render(<CustomerDisputesScreen />);
    expect(screen.getByText('FeverEase 650')).toBeTruthy();
    await fireEvent.press(screen.getByText('Submit Dispute'));
    await waitFor(() =>
      expect(createDispute).toHaveBeenCalledWith({
        inventory_id: 'inv_1',
        reason: 'Out of Stock at Counter',
        details: '',
      })
    );

    const markRead = jest.fn().mockResolvedValueOnce({ ok: true });
    const markAll = jest.fn().mockResolvedValueOnce({ ok: true });
    mockMarkReadMut.mockReturnValue({ mutateAsync: markRead });
    mockMarkAllMut.mockReturnValue({ isPending: false, mutateAsync: markAll });
    mockNotificationsQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: [
        {
          id: 'ntf_1',
          title: 'Stock Locked',
          message: 'Locked 2x LipiGuard',
          type: 'success',
          is_read: 0,
          created_at: new Date().toISOString(),
        },
      ],
      refetch: jest.fn(),
    });

    await render(<NotificationsScreen />);
    expect(screen.getByText('1 unread')).toBeTruthy();
    await fireEvent.press(screen.getByText('Stock Locked'));
    expect(markRead).toHaveBeenCalledWith('ntf_1');
    await fireEvent.press(screen.getByText('Mark All Read'));
    expect(markAll).toHaveBeenCalled();
  });
});
