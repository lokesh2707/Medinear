import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Link, useRouter } from 'expo-router';
import { Clock, Lock, LogIn, Mail, MapPin, QrCode, Wifi, WifiOff } from 'lucide-react-native';
import { z } from 'zod';
import { getApiBaseUrl } from '../../src/api/client';
import { FormInput } from '../../src/components/FormInput';
import { MediNearLogo } from '../../src/components/MediNearLogo';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { ScreenContainer } from '../../src/components/ScreenContainer';
import { StatusBanner } from '../../src/components/StatusBanner';
import { authService } from '../../src/services/auth.service';
import { useAuth } from '../../src/store/auth.store';
import { colors } from '../../src/theme/colors';
import { radius, spacing } from '../../src/theme/spacing';
import { typography } from '../../src/theme/typography';

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const LOGIN_HIGHLIGHTS = [
  {
    icon: Clock,
    title: 'Live StockProof timestamps',
    desc: 'See when nearby shelves were last verified',
  },
  {
    icon: MapPin,
    title: 'Automatic address lookup',
    desc: 'Find verified pharmacies with OpenStreetMap',
  },
  {
    icon: QrCode,
    title: '45-minute QR pickup lock',
    desc: 'Reserve stock with a scannable pickup pass',
  },
] as const;

export default function LoginScreen() {
  const router = useRouter();
  const { login, authError, clearAuthError, pendingAuthAction, clearPendingAuthAction } =
    useAuth();
  const [submitting, setSubmitting] = useState(false);

  const handleBrowseAsGuest = () => {
    clearPendingAuthAction?.();
    router.replace('/(customer)');
  };

  const healthQuery = useQuery({
    queryKey: ['api-health'],
    queryFn: () => authService.checkHealth(),
    retry: 0,
  });

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    clearAuthError();
    setSubmitting(true);
    try {
      await login({
        email: values.email.trim(),
        password: values.password,
      });
    } catch {
      // Error state is handled in authError banner
    } finally {
      setSubmitting(false);
    }
  };

  const isHealthy = healthQuery.data?.status === 'ok';

  return (
    <ScreenContainer>
      <View style={styles.authShell}>
        {/* Editorial Brand Header — mirrors web AuthPage dark slate panel */}
        <View style={styles.heroPanel}>
          <View style={styles.brandRow}>
            <MediNearLogo size={38} />
            <Text style={styles.brandName}>MediNear</Text>
          </View>

          <Text style={styles.eyebrow}>Customer & Pharmacy Access</Text>
          <Text style={styles.heroTitle}>Sign in to reserve verified medicines nearby.</Text>
          <Text style={styles.heroSubtitle}>
            Verify your neighborhood location, check pharmacy-confirmed stock freshness, or manage
            branch inventory.
          </Text>

          <View style={styles.highlightsList}>
            {LOGIN_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <View key={item.title} style={styles.highlightItem}>
                  <View style={styles.highlightIconBox}>
                    <Icon size={15} color="#2DD4BF" />
                  </View>
                  <View style={styles.highlightTextWrap}>
                    <Text style={styles.highlightTitle}>{item.title}</Text>
                    <Text style={styles.highlightDesc}>{item.desc}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* Form Card */}
        <View style={styles.card}>
          <View style={styles.modeTabsRow}>
            <View style={[styles.modeTab, styles.modeTabActive]}>
              <Text style={styles.modeTabTextActive}>Sign In</Text>
            </View>
            <Link href="/(auth)/register" asChild>
              <Pressable style={styles.modeTab}>
                <Text style={styles.modeTabText}>Create Account</Text>
              </Pressable>
            </Link>
          </View>

          <Text style={styles.formNote}>
            Use your Customer or Pharmacy account. Super Admin access remains on the web portal.
          </Text>

          {authError ? <StatusBanner variant="error" message={authError} /> : null}

          <Controller
            control={control}
            name="email"
            render={({ field: { onChange, onBlur, value } }) => (
              <FormInput
                label="Email address"
                required
                leftIcon={<Mail size={16} color={colors.textMuted} />}
                placeholder="you@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                value={value}
                onBlur={onBlur}
                onChangeText={onChange}
                error={errors.email?.message}
              />
            )}
          />

          <Controller
            control={control}
            name="password"
            render={({ field: { onChange, onBlur, value } }) => (
              <FormInput
                label="Password"
                required
                leftIcon={<Lock size={16} color={colors.textMuted} />}
                placeholder="Enter your password"
                secureToggle
                autoCapitalize="none"
                value={value}
                onBlur={onBlur}
                onChangeText={onChange}
                error={errors.password?.message}
              />
            )}
          />

          <PrimaryButton
            title="Sign in"
            onPress={handleSubmit(onSubmit)}
            loading={submitting}
            icon={<LogIn size={18} color={colors.white} />}
          />

          {pendingAuthAction ? (
            <StatusBanner
              variant="info"
              message={
                pendingAuthAction.type === 'reserve'
                  ? `Sign in as a customer to continue reserving ${pendingAuthAction.params.medicineName || 'your selected medicine'}.`
                  : `Sign in as a customer to continue reporting a stock issue${pendingAuthAction.params.medicineName ? ` for ${pendingAuthAction.params.medicineName}` : ''}.`
              }
            />
          ) : null}

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>New to MediNear?</Text>
            <Link href="/(auth)/register" asChild>
              <Pressable hitSlop={8}>
                <Text style={styles.footerLink}>Create an account</Text>
              </Pressable>
            </Link>
          </View>

          <PrimaryButton
            title="Browse as Guest"
            variant="outline"
            onPress={handleBrowseAsGuest}
          />
        </View>
      </View>

      <Pressable onPress={() => void healthQuery.refetch()} style={styles.healthPill}>
        {isHealthy ? (
          <Wifi size={14} color={colors.success} />
        ) : (
          <WifiOff size={14} color={colors.textMuted} />
        )}
        <Text style={styles.healthText}>
          {healthQuery.isFetching
            ? `Checking ${getApiBaseUrl()}…`
            : isHealthy
            ? `Backend connected (${healthQuery.data?.service})`
            : `Backend unreachable at ${getApiBaseUrl()} (tap to retry)`}
        </Text>
      </Pressable>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  authShell: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    marginTop: spacing.xs,
  },
  heroPanel: {
    backgroundColor: '#0F172A',
    padding: spacing.xl,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    marginBottom: spacing.md,
  },
  brandName: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.white,
    letterSpacing: -0.3,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '600',
    color: '#5EEAD4',
    marginBottom: spacing.xs,
  },
  heroTitle: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    color: colors.white,
    letterSpacing: -0.3,
  },
  heroSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: '#CBD5E1',
    marginTop: spacing.xs + 2,
  },
  highlightsList: {
    marginTop: spacing.lg,
    gap: spacing.sm + 2,
  },
  highlightItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm + 2,
  },
  highlightIconBox: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  highlightTextWrap: {
    flex: 1,
  },
  highlightTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.white,
  },
  highlightDesc: {
    fontSize: 12,
    color: '#CBD5E1',
    marginTop: 1,
  },
  card: {
    padding: spacing.xl,
    backgroundColor: colors.surface,
  },
  modeTabsRow: {
    flexDirection: 'row',
    gap: spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    marginBottom: spacing.md,
  },
  modeTab: {
    paddingBottom: spacing.sm + 2,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  modeTabActive: {
    borderBottomColor: colors.primary,
  },
  modeTabText: {
    ...typography.bodyMedium,
    color: colors.textMuted,
  },
  modeTabTextActive: {
    ...typography.bodyMedium,
    fontWeight: '700',
    color: colors.text,
  },
  formNote: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.lg,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  footerText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  footerLink: {
    ...typography.label,
    color: colors.primary,
  },
  healthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    marginTop: spacing.lg,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.raisedSurface,
    alignSelf: 'center',
  },
  healthText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});
