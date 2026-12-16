import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Building2 } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { FormInput } from '../../../src/components/FormInput';
import { MapLinkResolverBox } from '../../../src/components/MapLinkResolverBox';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { OsmLeafletMap } from '../../../src/features/customer/maps/OsmLeafletMap';
import { useAddBranchMutation } from '../../../src/hooks/usePharmacyQueries';
import { useAuth } from '../../../src/store/auth.store';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

export default function AddBranchScreen() {
  const router = useRouter();
  const { restoreSession } = useAuth();
  const addBranchMutation = useAddBranchMutation();

  const [branchName, setBranchName] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [address, setAddress] = useState('');
  const [area, setArea] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [hours, setHours] = useState('08:00 AM - 09:00 PM');
  const [is247, setIs247] = useState(false);
  const [latText, setLatText] = useState('');
  const [lngText, setLngText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const submittingRef = useRef(false);

  const parsedLat = Number(latText);
  const parsedLng = Number(lngText);
  const hasCoords =
    Boolean(latText && lngText) &&
    Number.isFinite(parsedLat) &&
    Number.isFinite(parsedLng) &&
    parsedLat >= -90 &&
    parsedLat <= 90 &&
    parsedLng >= -180 &&
    parsedLng <= 180;

  const handleSubmit = async () => {
    if (submittingRef.current || addBranchMutation.isPending) return;
    setErrorMsg(null);

    if (!branchName.trim() || !licenseNumber.trim() || !address.trim() || (!area.trim() && !city.trim())) {
      setErrorMsg('Branch name, license number, street address, and area/city are required.');
      return;
    }
    if (!hasCoords) {
      setErrorMsg('Tap the map or enter valid coordinates (latitude -90..90, longitude -180..180).');
      return;
    }

    submittingRef.current = true;
    try {
      await addBranchMutation.mutateAsync({
        branch_name: branchName.trim(),
        license_number: licenseNumber.trim(),
        address: address.trim(),
        area: area.trim(),
        city: city.trim(),
        phone: phone.trim(),
        hours: hours.trim(),
        is_24_7: is247,
        lat: parsedLat,
        lng: parsedLng,
      });
      await restoreSession();
      router.back();
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err, 'Could not add branch.'));
    } finally {
      submittingRef.current = false;
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <Building2 size={18} color={colors.primary} />
            <Text style={styles.title}>New Pharmacy Branch</Text>
          </View>
          <Text style={styles.subtitle}>
            New branches start in pending verification until approved by Super Admin.
          </Text>

          <FormInput
            label="Branch Name"
            required
            placeholder="e.g. Madhapur Branch"
            value={branchName}
            onChangeText={setBranchName}
          />
          <FormInput
            label="License Number"
            required
            placeholder="e.g. TS-HYD-2026-881"
            value={licenseNumber}
            onChangeText={setLicenseNumber}
          />
          <FormInput
            label="Street Address"
            required
            placeholder="Plot 12, Main Road"
            value={address}
            onChangeText={setAddress}
          />
          <FormInput label="Area / Neighborhood" value={area} onChangeText={setArea} />
          <FormInput label="City" required value={city} onChangeText={setCity} />
          <FormInput label="Phone" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
          <FormInput label="Opening Hours" value={hours} onChangeText={setHours} />

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Open 24/7</Text>
            <Switch value={is247} onValueChange={setIs247} />
          </View>

          <MapLinkResolverBox
            title="Locate Branch from Google Maps Link"
            onResolved={(resolved) => {
              setLatText(String(resolved.lat));
              setLngText(String(resolved.lng));
              if (!address.trim()) {
                setAddress(resolved.addressParts?.street || resolved.displayName);
              }
              if (!area.trim() && resolved.addressParts?.area) {
                setArea(resolved.addressParts.area);
              }
              if (!city.trim() && resolved.addressParts?.city) {
                setCity(resolved.addressParts.city);
              }
            }}
          />

          <Text style={styles.mapHint}>Tap the map to set branch coordinates *</Text>
          <OsmLeafletMap
            center={hasCoords ? { lat: parsedLat, lng: parsedLng } : null}
            interactivePinSelect
            height={210}
            onPinSelect={(lat, lng) => {
              setLatText(String(lat));
              setLngText(String(lng));
            }}
          />

          <View style={styles.coordRow}>
            <View style={styles.flexCol}>
              <FormInput
                label="Latitude"
                required
                keyboardType="numbers-and-punctuation"
                value={latText}
                onChangeText={setLatText}
              />
            </View>
            <View style={styles.flexCol}>
              <FormInput
                label="Longitude"
                required
                keyboardType="numbers-and-punctuation"
                value={lngText}
                onChangeText={setLngText}
              />
            </View>
          </View>

          {errorMsg ? <StatusBanner variant="error" message={errorMsg} /> : null}

          <PrimaryButton
            title="Submit New Branch"
            onPress={() => void handleSubmit()}
            loading={addBranchMutation.isPending}
          />
        </View>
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
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.h2,
    color: colors.text,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  switchLabel: {
    ...typography.label,
    color: colors.text,
  },
  mapHint: {
    ...typography.label,
    color: colors.text,
    marginTop: spacing.xs,
  },
  coordRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flexCol: {
    flex: 1,
  },
});
