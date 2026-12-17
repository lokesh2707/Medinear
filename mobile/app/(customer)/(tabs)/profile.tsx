import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { AlertTriangle, Bell, Building2, LogOut, MapPin, User } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { FormInput } from '../../../src/components/FormInput';
import { LogoutNotice } from '../../../src/components/LogoutNotice';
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

  if (user && user.role !== 'customer') {
    return null;
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.container}>
          <LogoutNotice />
          <View style={styles.card}>
            <View style={styles.guestHeader}>
              <View style={styles.guestIconWrap}>
                <User size={24} color={colors.primaryDark} />
              </View>
              <View style={styles.guestHeaderText}>
                <Text style={styles.guestTitle}>Customer Account</Text>
                <Text style={styles.guestCopy}>
                  Sign in or create an account to reserve medicines, save your delivery location,
                  and track QR pickup passes.
                </Text>
              </View>
            </View>
            <View style={styles.guestActions}>
              <PrimaryButton
                title="Customer Sign In"
                onPress={() => router.push('/(auth)/login')}
              />
              <PrimaryButton
                title="Create Customer Account"
                variant="outline"
                onPress={() => router.push('/(auth)/register')}
              />
            </View>
          </View>

          <View style={styles.pharmacyCard}>
            <View style={styles.guestHeader}>
              <View style={styles.pharmacyIconWrap}>
                <Building2 size={22} color={colors.text} />
              </View>
              <View style={styles.guestHeaderText}>
                <Text style={styles.guestTitle}>Pharmacy Partner</Text>
                <Text style={styles.guestCopy}>
                  Manage branch inventory, confirm StockProof shelf counts, and verify customer QR
                  pickups.
                </Text>
              </View>
            </View>
            <PrimaryButton
              title="Pharmacy Partner Login"
              variant="secondary"
              onPress={() => router.push('/(auth)/login')}
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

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
        <LogoutNotice />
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
  guestHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  guestHeaderText: {
    flex: 1,
    gap: 4,
  },
  guestTitle: {
    ...typography.h3,
    color: colors.text,
  },
  guestIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pharmacyIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.raisedSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pharmacyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  guestCopy: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  guestActions: {
    gap: spacing.sm,
  },
});
