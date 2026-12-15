import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { AlertTriangle, Bell, LogOut, MapPin } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { FormInput } from '../../../src/components/FormInput';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { useUpdateProfileMutation } from '../../../src/hooks/useCustomerQueries';
import { useAuth } from '../../../src/store/auth.store';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

export default function CustomerProfileScreen() {
  const router = useRouter();
  const { user, unreadCount, setUserProfile, logout } = useAuth();
  const updateMutation = useUpdateProfileMutation();

  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [address, setAddress] = useState(user?.address ?? '');
  const [area, setArea] = useState(user?.area ?? '');
  const [city, setCity] = useState(user?.city ?? '');
  const [stateVal, setStateVal] = useState(user?.state ?? '');
  const [pinCode, setPinCode] = useState(user?.pin_code ?? '');
  const [allergies, setAllergies] = useState(user?.allergies ?? '');
  const [radiusText, setRadiusText] = useState(String(user?.preferred_radius_km ?? 10));

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  if (!user) return null;

  const handleSave = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (fullName.trim().length < 2) {
      setErrorMsg('Full name must be at least 2 characters.');
      return;
    }

    const parsedRadius = Number(radiusText);
    if (!Number.isFinite(parsedRadius) || parsedRadius <= 0) {
      setErrorMsg('Preferred radius must be a positive number (km).');
      return;
    }

    try {
      const updated = await updateMutation.mutateAsync({
        full_name: fullName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        area: area.trim(),
        city: city.trim(),
        state: stateVal.trim(),
        pin_code: pinCode.trim(),
        allergies: allergies.trim(),
        preferred_radius_km: Math.min(100, parsedRadius),
      });
      setUserProfile(updated);
      setSuccessMsg('Profile updated.');
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err, 'Could not update profile.'));
    }
  };

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.quickLinksCard}>
          <PrimaryButton
            title="Select Location on Map"
            variant="secondary"
            onPress={() => router.push('/(customer)/location')}
            icon={<MapPin size={17} color={colors.primaryDark} />}
          />
          <View style={styles.linkRow}>
            <PrimaryButton
              title={`Notifications (${unreadCount})`}
              variant="outline"
              onPress={() => router.push('/(customer)/notifications')}
              icon={<Bell size={16} color={colors.text} />}
              style={styles.flexBtn}
            />
            <PrimaryButton
              title="My Disputes"
              variant="outline"
              onPress={() => router.push('/(customer)/disputes')}
              icon={<AlertTriangle size={16} color={colors.text} />}
              style={styles.flexBtn}
            />
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>Personal &amp; Address Details</Text>
          <Text style={styles.email}>{user.email}</Text>

          <FormInput
            label="Full Name"
            required
            value={fullName}
            onChangeText={setFullName}
          />
          <FormInput
            label="Phone"
            keyboardType="phone-pad"
            value={phone}
            onChangeText={setPhone}
          />
          <FormInput
            label="Street Address"
            value={address}
            onChangeText={setAddress}
          />
          <FormInput label="Area / Neighborhood" value={area} onChangeText={setArea} />
          <FormInput label="City" value={city} onChangeText={setCity} />
          <FormInput label="State" value={stateVal} onChangeText={setStateVal} />
          <FormInput label="PIN / Postal Code" value={pinCode} onChangeText={setPinCode} />
          <FormInput
            label="Preferred Discovery Radius (km)"
            keyboardType="number-pad"
            value={radiusText}
            onChangeText={setRadiusText}
          />
          <FormInput
            label="Allergies (optional)"
            placeholder="e.g. Penicillin, Sulfa drugs"
            value={allergies}
            onChangeText={setAllergies}
          />

          {errorMsg ? <StatusBanner variant="error" message={errorMsg} /> : null}
          {successMsg ? <StatusBanner variant="success" message={successMsg} /> : null}

          <PrimaryButton
            title="Save Profile"
            onPress={() => void handleSave()}
            loading={updateMutation.isPending}
          />
        </View>

        <PrimaryButton
          title="Sign Out"
          variant="outline"
          onPress={() => void handleLogout()}
          loading={signingOut}
          icon={<LogOut size={18} color={colors.text} />}
        />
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
  quickLinksCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.sm,
  },
  linkRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flexBtn: {
    flex: 1,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  title: {
    ...typography.h2,
    color: colors.text,
  },
  email: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
    marginBottom: spacing.lg,
  },
});
