import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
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

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

const mockInjectJavaScript = jest.fn();
let lastOnMessage: ((e: { nativeEvent: { data: string } }) => void) | null = null;

jest.mock('react-native-webview', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    WebView: React.forwardRef(
      (
        props: { onMessage?: (e: { nativeEvent: { data: string } }) => void },
        ref: React.Ref<{ injectJavaScript: (js: string) => void }>
      ) => {
        lastOnMessage = props.onMessage ?? null;
        React.useImperativeHandle(ref, () => ({
          injectJavaScript: mockInjectJavaScript,
        }));
        return <View testID="leaflet-webview" />;
      }
    ),
  };
});

const mockSetUserProfile = jest.fn();
jest.mock('../src/store/auth.store', () => ({
  useAuth: () => ({
    user: {
      id: 'usr_1',
      email: 'maya@demo.medinear.app',
      role: 'customer',
      full_name: 'Maya Patel',
      preferred_radius_km: 10,
      lat: null,
      lng: null,
      status: 'active',
    },
    setUserProfile: mockSetUserProfile,
  }),
}));

const mockGeocodeSearchMutate = jest.fn();
const mockUpdateProfileMutate = jest.fn();
const mockUsePharmaciesQuery = jest.fn();

jest.mock('../src/hooks/useCustomerQueries', () => ({
  useGeocodeSearchMutation: () => ({ isPending: false, mutateAsync: mockGeocodeSearchMutate }),
  useReverseGeocodeMutation: () => ({ isPending: false, mutateAsync: jest.fn() }),
  useUpdateProfileMutation: () => ({ isPending: false, mutateAsync: mockUpdateProfileMutate }),
  usePharmaciesQuery: (params: unknown) => mockUsePharmaciesQuery(params),
}));

import { OsmLeafletMap } from '../src/features/customer/maps/OsmLeafletMap';
import { CustomerLocationProvider } from '../src/features/customer/location/locationStore';
import LocationPickerScreen from '../app/(customer)/location';
import NearbyPharmaciesScreen from '../app/(customer)/(tabs)/nearby';

describe('Hyderabad, Telangana, India Geocoding & Discovery', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    lastOnMessage = null;
  });

  it('centers OsmLeafletMap on returned Hyderabad coordinates', async () => {
    const hyderabadPoints = [
      { name: 'Kukatpally', lat: 17.493084, lng: 78.405441 },
      { name: 'HITEC City', lat: 17.449005, lng: 78.383138 },
      { name: 'Gachibowli', lat: 17.443622, lng: 78.351964 },
    ];

    for (const pt of hyderabadPoints) {
      mockInjectJavaScript.mockClear();
      await render(<OsmLeafletMap center={{ lat: pt.lat, lng: pt.lng }} pharmacies={[]} />);
      await act(async () => {
        lastOnMessage?.({ nativeEvent: { data: JSON.stringify({ type: 'mapReady' }) } });
      });
      expect(mockInjectJavaScript).toHaveBeenCalledWith(
        expect.stringContaining(`"lat":${pt.lat},"lng":${pt.lng}`)
      );
    }
  });

  it('searches Hyderabad location, saves to profile, and queries nearby pharmacies with Hyderabad coords', async () => {
    mockGeocodeSearchMutate.mockResolvedValueOnce({
      query: 'Kukatpally, Hyderabad, Telangana, India',
      isAmbiguous: true,
      cached: false,
      results: [
        {
          lat: 17.493084,
          lng: 78.405441,
          displayName:
            'Kukatpally, Ward 122 Vivekananda Nagar Colony, Hyderabad, Telangana, 500072, India',
          precision: 'area',
          isCityOrBroader: false,
          placeType: 'suburb',
          addressParts: {
            street: '',
            area: 'Kukatpally',
            city: 'Hyderabad',
            state: 'Telangana',
            pinCode: '500072',
            country: 'India',
          },
        },
      ],
    });
    mockUpdateProfileMutate.mockResolvedValueOnce({
      id: 'usr_1',
      role: 'customer',
      lat: 17.493084,
      lng: 78.405441,
    });
    mockUsePharmaciesQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      isRefetching: false,
      data: [],
      refetch: jest.fn(),
    });

    await render(
      <CustomerLocationProvider>
        <LocationPickerScreen />
        <NearbyPharmaciesScreen />
      </CustomerLocationProvider>
    );

    await fireEvent.changeText(
      screen.getByPlaceholderText('Street, neighborhood, city, or PIN code'),
      'Kukatpally, Hyderabad, Telangana, India'
    );
    const searchButtons = screen.getAllByText('Search Address');
    await fireEvent.press(searchButtons[searchButtons.length - 1]);

    await waitFor(() =>
      expect(
        screen.getByText(
          'Kukatpally, Ward 122 Vivekananda Nagar Colony, Hyderabad, Telangana, 500072, India'
        )
      ).toBeTruthy()
    );
    await fireEvent.press(
      screen.getByText(
        'Kukatpally, Ward 122 Vivekananda Nagar Colony, Hyderabad, Telangana, 500072, India'
      )
    );

    await waitFor(() =>
      expect(mockUsePharmaciesQuery).toHaveBeenLastCalledWith({
        q: '',
        lat: 17.493084,
        lng: 78.405441,
        radius: 10,
      })
    );

    await fireEvent.press(screen.getByText('Save to Profile'));
    await waitFor(() =>
      expect(mockUpdateProfileMutate).toHaveBeenCalledWith({
        lat: 17.493084,
        lng: 78.405441,
        resolved_address:
          'Kukatpally, Ward 122 Vivekananda Nagar Colony, Hyderabad, Telangana, 500072, India',
      })
    );
  });
});
