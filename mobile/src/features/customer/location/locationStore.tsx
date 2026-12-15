import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as Location from 'expo-location';
import { useAuth } from '../../../store/auth.store';

export type LocationPermissionState = 'unknown' | 'granted' | 'denied' | 'permanently_denied';

export interface ActiveCustomerLocation {
  lat: number;
  lng: number;
  label: string;
  source: 'profile' | 'gps' | 'search' | 'map';
}

interface CustomerLocationContextValue {
  location: ActiveCustomerLocation | null;
  radiusKm: number;
  permissionState: LocationPermissionState;
  locating: boolean;
  locationError: string | null;
  setRadiusKm: (km: number) => void;
  setSelectedLocation: (loc: ActiveCustomerLocation) => void;
  clearLocation: () => void;
  requestGpsLocation: () => Promise<ActiveCustomerLocation | null>;
}

const CustomerLocationContext = createContext<CustomerLocationContextValue | null>(null);

export function isValidCoordinatePair(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function CustomerLocationProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [location, setLocation] = useState<ActiveCustomerLocation | null>(null);
  const [radiusKm, setRadiusKm] = useState<number>(user?.preferred_radius_km || 10);
  const [permissionState, setPermissionState] = useState<LocationPermissionState>('unknown');
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setRadiusKm(user.preferred_radius_km || 10);
      if (
        isValidCoordinatePair(user.lat, user.lng) &&
        user.lat !== null &&
        user.lng !== null
      ) {
        setLocation((prev) =>
          prev ?? {
            lat: user.lat!,
            lng: user.lng!,
            label: user.resolved_address || user.address || user.city || 'Saved profile location',
            source: 'profile',
          }
        );
      }
    } else {
      setLocation(null);
    }
  }, [user]);

  const requestGpsLocation = useCallback(async (): Promise<ActiveCustomerLocation | null> => {
    setLocating(true);
    setLocationError(null);
    try {
      const currentPerm = await Location.getForegroundPermissionsAsync();
      let granted = currentPerm.status === 'granted';
      let canAskAgain = currentPerm.canAskAgain;

      if (!granted) {
        if (!canAskAgain) {
          setPermissionState('permanently_denied');
          setLocationError(
            'Location permission is permanently denied. Enable it in Android Settings or select an address manually.'
          );
          return null;
        }
        const requested = await Location.requestForegroundPermissionsAsync();
        granted = requested.status === 'granted';
        canAskAgain = requested.canAskAgain;
      }

      if (!granted) {
        setPermissionState(canAskAgain ? 'denied' : 'permanently_denied');
        setLocationError(
          canAskAgain
            ? 'Location permission was denied. You can search an address or pick a pin on the map.'
            : 'Location permission is permanently denied. Enable it in Android Settings or search an address manually.'
        );
        return null;
      }

      setPermissionState('granted');

      const position = await Promise.race([
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('GPS_TIMEOUT')), 12000)
        ),
      ]);

      const lat = Number(position.coords.latitude.toFixed(6));
      const lng = Number(position.coords.longitude.toFixed(6));
      const next: ActiveCustomerLocation = {
        lat,
        lng,
        label: `GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        source: 'gps',
      };
      setLocation(next);
      return next;
    } catch (err) {
      const msg =
        err instanceof Error && err.message === 'GPS_TIMEOUT'
          ? 'GPS signal timed out. Try moving near a window or select your address manually.'
          : 'Unable to read device GPS right now. Please search an address or pick on the map.';
      setLocationError(msg);
      return null;
    } finally {
      setLocating(false);
    }
  }, []);

  const setSelectedLocation = useCallback((loc: ActiveCustomerLocation) => {
    setLocationError(null);
    setLocation(loc);
  }, []);

  const clearLocation = useCallback(() => {
    setLocationError(null);
    setLocation(null);
  }, []);

  const value = useMemo<CustomerLocationContextValue>(
    () => ({
      location,
      radiusKm,
      permissionState,
      locating,
      locationError,
      setRadiusKm,
      setSelectedLocation,
      clearLocation,
      requestGpsLocation,
    }),
    [
      location,
      radiusKm,
      permissionState,
      locating,
      locationError,
      setSelectedLocation,
      clearLocation,
      requestGpsLocation,
    ]
  );

  return (
    <CustomerLocationContext.Provider value={value}>
      {children}
    </CustomerLocationContext.Provider>
  );
}

export function useCustomerLocation(): CustomerLocationContextValue {
  const ctx = useContext(CustomerLocationContext);
  if (!ctx) {
    throw new Error('useCustomerLocation must be used within CustomerLocationProvider');
  }
  return ctx;
}
