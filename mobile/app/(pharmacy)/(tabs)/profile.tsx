import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { AlertTriangle, BarChart3, Bell, Building2, LogOut } from 'lucide-react-native';
import { getApiBaseUrl } from '../../../src/api/client';
import { LogoutNotice } from '../../../src/components/LogoutNotice';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { BranchSelectorBar } from '../../../src/features/pharmacy/branch/BranchSelectorBar';
import { useAuth } from '../../../src/store/auth.store';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

export default function PharmacyProfileScreen() {
  const router = useRouter();
  const { user, pharmacies, unreadCount, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  if (!user) return null;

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
      <ScrollView contentContainerStyle={styles.container}>
        <LogoutNotice />
        <BranchSelectorBar />

        <View style={styles.card}>
          <View style={styles.headerRow}>
            <Building2 size={20} color={colors.primary} />
            <Text style={styles.title}>{user.full_name}</Text>
          </View>
          <Text style={styles.subtitle}>
            {user.email} · {unreadCount} unread notification(s)
          </Text>
          <Text style={styles.apiNote}>API: {getApiBaseUrl()}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Operations</Text>
          <PrimaryButton
            title="Customer Disputes"
            variant="outline"
            onPress={() => router.push('/(pharmacy)/disputes')}
            icon={<AlertTriangle size={16} color={colors.text} />}
          />
          <PrimaryButton
            title="Reports & Export"
            variant="outline"
            onPress={() => router.push('/(pharmacy)/reports')}
            icon={<BarChart3 size={16} color={colors.text} />}
          />
          <PrimaryButton
            title={`Notifications (${unreadCount})`}
            variant="outline"
            onPress={() => router.push('/(pharmacy)/notifications')}
            icon={<Bell size={16} color={colors.text} />}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Authorized Branches ({pharmacies.length})</Text>
          {pharmacies.map((b) => (
            <View key={b.id} style={styles.branchRow}>
              <Text style={styles.branchName}>
                {b.parent_org_name} — {b.branch_name}
              </Text>
              <Text style={styles.branchMeta}>
                License: {b.license_number} · Status: {b.verification_status}
              </Text>
              <Text style={styles.branchMeta}>
                {b.address}, {b.city}
              </Text>
            </View>
          ))}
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
    ...typography.body,
    color: colors.textSecondary,
  },
  apiNote: {
    ...typography.mono,
    color: colors.textMuted,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.text,
  },
  branchRow: {
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    gap: 2,
  },
  branchName: {
    ...typography.label,
    color: colors.text,
  },
  branchMeta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});
