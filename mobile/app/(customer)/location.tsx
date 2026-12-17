import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CheckCircle2, Link2, LocateFixed, MapPin, Search } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../src/api/client';
import { FormInput } from '../../src/components/FormInput';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { StatusBanner } from '../../src/components/StatusBanner';
import { useCustomerLocation } from '../../src/features/customer/location/locationStore';
import { OsmLeafletMap } from '../../src/features/customer/maps/OsmLeafletMap';
import { customerService } from '../../src/services/customer.service';
import {
  useGeocodeSearchMutation,
  useReverseGeocodeMutation,
  useUpdateProfileMutation,
} from '../../src/hooks/useCustomerQueries';
import { useAuth } from '../../src/store/auth.store';
import type { GeocodeCandidate } from '../../src/types/customer.types';
import { colors } from '../../src/theme/colors';
import { radius, spacing } from '../../src/theme/spacing';
import { typography } from '../../src/theme/typography';

export default function LocationPickerScreen() {
  const router = useRouter();
  const { user, setUserProfile } = useAuth();
  const {
    location,
    locating,
    locationError,
    setSelectedLocation,
    requestGpsLocation,
  } = useCustomerLocation();

  const [queryText, setQueryText] = useState('');
  const [mapLinkText, setMapLinkText] = useState('');
  const [resolvingLink, setResolvingLink] = useState(false);
  const [candidates, setCandidates] = useState<GeocodeCandidate[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const geocodeSearchMutation = useGeocodeSearchMutation();
  const reverseGeocodeMutation = useReverseGeocodeMutation();
  const updateProfileMutation = useUpdateProfileMutation();

  const handleUseGps = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const gps = await requestGpsLocation();
    if (!gps) return;

    try {
      const rev = await reverseGeocodeMutation.mutateAsync({ lat: gps.lat, lng: gps.lng });
      setSelectedLocation({
        lat: rev.lat,
        lng: rev.lng,
        label: rev.displayName,
        source: 'gps',
      });
      setStatusMsg('GPS location resolved.');
    } catch {
      setStatusMsg('GPS coordinates captured (reverse address lookup unavailable).');
    }
  };

  const handleApplyMapLink = async () => {
    const raw = mapLinkText.trim();
    if (!raw) {
      setErrorMsg('Paste a Google Maps / OpenStreetMap link or coordinates (lat, lng).');
      return;
    }
    setErrorMsg(null);
    setStatusMsg(null);
    setCandidates([]);

    const patterns: RegExp[] = [
      /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
      /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
      /[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
      /#map=\d+\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/,
      /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/,
    ];

    let coords: { lat: number; lng: number } | null = null;
    for (const regex of patterns) {
      const m = raw.match(regex);
      if (m) {
        const lat = Number(m[1]);
        const lng = Number(m[2]);
        if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
          coords = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
          break;
        }
      }
    }

    setResolvingLink(true);
    try {
      if (!coords && /^https?:\/\//i.test(raw)) {
        const resolved = await customerService.resolveMapLink(raw);
        coords = { lat: resolved.lat, lng: resolved.lng };
      }
      if (!coords) {
        setErrorMsg('Could not extract valid coordinates from that link.');
        return;
      }
      const rev = await reverseGeocodeMutation.mutateAsync(coords);
      setSelectedLocation({
        lat: coords.lat,
        lng: coords.lng,
        label: rev.displayName || `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`,
        source: 'map',
      });
      setStatusMsg('Location pinned from map link. Save to profile to persist.');
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err, 'Could not resolve that map link.'));
    } finally {
      setResolvingLink(false);
    }
  };

  const handleSearchAddress = async () => {
    const cleaned = queryText.trim();
    if (cleaned.length < 3) {
      setErrorMsg('Enter at least 3 characters (e.g. street, area, or city).');
      return;
    }
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await geocodeSearchMutation.mutateAsync({ query: cleaned });
      setCandidates(res.results);
      if (res.results.length === 1 && !res.isAmbiguous) {
        const top = res.results[0];
        setSelectedLocation({
          lat: top.lat,
          lng: top.lng,
          label: top.displayName,
          source: 'search',
        });
      } else if (res.results.length > 1) {
        setStatusMsg('Multiple matching locations found. Select your intended result below.');
      }
    } catch (err) {
      setCandidates([]);
      setErrorMsg(extractApiErrorMessage(err, 'No matching location found.'));
    }
  };

  const handleMapPinSelect = async (lat: number, lng: number) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setSelectedLocation({
      lat,
      lng,
      label: `Pin (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
      source: 'map',
    });
    try {
      const rev = await reverseGeocodeMutation.mutateAsync({ lat, lng });
      setSelectedLocation({
        lat: rev.lat,
        lng: rev.lng,
        label: rev.displayName,
        source: 'map',
      });
    } catch {
      // Keep raw coordinates if reverse geocode fails
    }
  };

  const handleSaveToProfile = async () => {
    if (!location || !user || user.role !== 'customer') return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const updated = await updateProfileMutation.mutateAsync({
        lat: location.lat,
        lng: location.lng,
        resolved_address: location.label,
      });
      setUserProfile(updated);
      setStatusMsg('Location saved to your profile.');
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err, 'Could not save location to profile.'));
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.title}>Select Your Location</Text>
          <Text style={styles.subtitle}>
            Use device GPS, search an address, or tap anywhere on the OpenStreetMap below.
          </Text>

          <PrimaryButton
            title="Use Current GPS Location"
            onPress={() => void handleUseGps()}
            loading={locating || reverseGeocodeMutation.isPending}
            icon={<LocateFixed size={18} color={colors.white} />}
          />

          {locationError ? <StatusBanner variant="warning" message={locationError} /> : null}
          {errorMsg ? <StatusBanner variant="error" message={errorMsg} /> : null}
          {statusMsg ? <StatusBanner variant="success" message={statusMsg} /> : null}

          <View style={styles.divider} />

          <FormInput
            label="Search Address"
            placeholder="Street, neighborhood, city, or PIN code"
            value={queryText}
            onChangeText={setQueryText}
            returnKeyType="search"
            onSubmitEditing={() => void handleSearchAddress()}
          />
          <PrimaryButton
            title="Search Address"
            variant="secondary"
            onPress={() => void handleSearchAddress()}
            loading={geocodeSearchMutation.isPending}
            icon={<Search size={16} color={colors.text} />}
          />

          <View style={styles.divider} />

          <FormInput
            label="Paste Map Link or Coordinates"
            placeholder="https://maps.app.goo.gl/... or 17.4849, 78.4138"
            value={mapLinkText}
            onChangeText={setMapLinkText}
            autoCapitalize="none"
          />
          <PrimaryButton
            title="Pin from Link"
            variant="outline"
            onPress={() => void handleApplyMapLink()}
            loading={resolvingLink}
            icon={<Link2 size={16} color={colors.primary} />}
          />

          {candidates.length > 0 ? (
            <View style={styles.candidatesWrap}>
              <Text style={styles.candidatesLabel}>Matching Locations</Text>
              {candidates.map((c, idx) => (
                <Pressable
                  key={`${c.lat}-${c.lng}-${idx}`}
                  onPress={() =>
                    setSelectedLocation({
                      lat: c.lat,
                      lng: c.lng,
                      label: c.displayName,
                      source: 'search',
                    })
                  }
                  style={styles.candidateRow}
                >
                  <MapPin size={15} color={colors.primary} />
                  <Text style={styles.candidateText} numberOfLines={2}>
                    {c.displayName}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.mapSection}>
          <Text style={styles.mapHint}>Tap the map to place a pin</Text>
          <OsmLeafletMap
            center={location ? { lat: location.lat, lng: location.lng } : null}
            interactivePinSelect
            height={260}
            locating={locating}
            onRequestCurrentLocation={() => void handleUseGps()}
            onPinSelect={(lat, lng) => void handleMapPinSelect(lat, lng)}
          />
        </View>

        {location ? (
          <View style={styles.selectedCard}>
            <View style={styles.selectedHeader}>
              <CheckCircle2 size={18} color={colors.success} />
              <Text style={styles.selectedTitle}>Active Discovery Location</Text>
            </View>
            <Text style={styles.selectedAddress}>{location.label}</Text>
            <Text style={styles.selectedCoords}>
              {location.lat.toFixed(5)}, {location.lng.toFixed(5)} · Source: {location.source}
            </Text>

            <View style={styles.actionRow}>
              {user && user.role === 'customer' ? (
                <PrimaryButton
                  title="Save to Profile"
                  variant="outline"
                  onPress={() => void handleSaveToProfile()}
                  loading={updateProfileMutation.isPending}
                  style={styles.flexBtn}
                />
              ) : null}
              <PrimaryButton
                title="Done"
                onPress={() => router.back()}
                style={styles.flexBtn}
              />
            </View>
            {!user ? (
              <Text style={styles.guestLocNote}>
                Active for this browsing session. Sign in from Account to save to your profile.
              </Text>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.md,
  },
  title: {
    ...typography.h2,
    color: colors.text,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.hairline,
    marginVertical: spacing.xs,
  },
  candidatesWrap: {
    gap: spacing.xs,
  },
  candidatesLabel: {
    ...typography.label,
    color: colors.textSecondary,
  },
  candidateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm + 2,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  candidateText: {
    flex: 1,
    ...typography.caption,
    color: colors.text,
  },
  mapSection: {
    gap: spacing.xs,
  },
  mapHint: {
    ...typography.caption,
    color: colors.textMuted,
  },
  selectedCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.sm,
  },
  selectedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  selectedTitle: {
    ...typography.h3,
    color: colors.text,
  },
  selectedAddress: {
    ...typography.body,
    color: colors.text,
  },
  selectedCoords: {
    ...typography.mono,
    color: colors.textMuted,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  flexBtn: {
    flex: 1,
  },
  guestLocNote: {
    ...typography.caption,
    color: colors.textMuted,
  },
});
