import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useRouter } from 'expo-router';
import {
  Building2,
  Clock,
  FileText,
  Lock,
  Mail,
  MapPin,
  Phone,
  QrCode,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react-native';
import { z } from 'zod';
import { FormInput } from '../../src/components/FormInput';
import { MapLinkResolverBox } from '../../src/components/MapLinkResolverBox';
import { MediNearLogo } from '../../src/components/MediNearLogo';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { ScreenContainer } from '../../src/components/ScreenContainer';
import { StatusBanner } from '../../src/components/StatusBanner';
import { useAuth } from '../../src/store/auth.store';
import { colors } from '../../src/theme/colors';
import { radius, spacing } from '../../src/theme/spacing';
import { typography } from '../../src/theme/typography';

const registerSchema = z
  .object({
    role: z.enum(['customer', 'pharmacy']),
    full_name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
    email: z.string().trim().email('Enter a valid email address').max(160),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
    phone: z.string().trim().max(40).optional(),
    address: z.string().trim().max(200).optional(),
    area: z.string().trim().max(120).optional(),
    city: z.string().trim().max(80).optional(),
    allergies: z.string().trim().max(240).optional(),
    parent_org_name: z.string().trim().max(120).optional(),
    branch_name: z.string().trim().max(120).optional(),
    license_number: z.string().trim().max(60).optional(),
    hours: z.string().trim().max(80).optional(),
    is_24_7: z.boolean().optional(),
    lat: z.string().trim().optional(),
    lng: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: 'Passwords do not match',
      });
    }

    if (data.role === 'pharmacy') {
      if (!data.parent_org_name) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['parent_org_name'],
          message: 'Organization name is required for pharmacy accounts',
        });
      }
      if (!data.branch_name) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['branch_name'],
          message: 'Branch name is required',
        });
      }
      if (!data.license_number) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['license_number'],
          message: 'License number is required',
        });
      }
      if (!data.address) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['address'],
          message: 'Street address is required for pharmacy registration',
        });
      }

      const latNum = Number(data.lat);
      const lngNum = Number(data.lng);
      if (!data.lat || !Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lat'],
          message: 'Valid latitude (-90 to 90) is required',
        });
      }
      if (!data.lng || !Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lng'],
          message: 'Valid longitude (-180 to 180) is required',
        });
      }
    }
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

export default function RegisterScreen() {
  const router = useRouter();
  const {
    register: registerAccount,
    authError,
    clearAuthError,
    pendingAuthAction,
    clearPendingAuthAction,
  } = useAuth();
  const [submitting, setSubmitting] = useState(false);

  const handleBrowseAsGuest = () => {
    clearPendingAuthAction?.();
    router.replace('/(customer)');
  };

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      role: 'customer',
      full_name: '',
      email: '',
      password: '',
      confirmPassword: '',
      phone: '',
      address: '',
      area: '',
      city: '',
      allergies: '',
      parent_org_name: '',
      branch_name: '',
      license_number: '',
      hours: '08:00 AM - 10:00 PM',
      is_24_7: false,
      lat: '',
      lng: '',
    },
  });

  const selectedRole = watch('role');
  const is247 = Boolean(watch('is_24_7'));

  const onSubmit = async (values: RegisterFormValues) => {
    clearAuthError();
    setSubmitting(true);
    try {
      const parsedLat = values.lat ? Number(values.lat) : null;
      const parsedLng = values.lng ? Number(values.lng) : null;
      const hasCoords =
        parsedLat !== null &&
        parsedLng !== null &&
        Number.isFinite(parsedLat) &&
        Number.isFinite(parsedLng);

      await registerAccount({
        role: values.role,
        full_name: values.full_name.trim(),
        email: values.email.trim(),
        password: values.password,
        phone: values.phone?.trim() || '',
        address: values.address?.trim() || '',
        area: values.area?.trim() || '',
        neighborhood: values.area?.trim() || values.city?.trim() || '',
        city: values.city?.trim() || '',
        allergies: values.allergies?.trim() || '',
        lat: hasCoords ? parsedLat : null,
        lng: hasCoords ? parsedLng : null,
        ...(values.role === 'pharmacy'
          ? {
              parent_org_name: values.parent_org_name?.trim(),
              branch_name: values.branch_name?.trim(),
              license_number: values.license_number?.trim(),
              hours: values.hours?.trim() || '08:00 AM - 10:00 PM',
              is_24_7: Boolean(values.is_24_7),
            }
          : {}),
      });
    } catch {
      // Error displayed via authError banner
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.authShell}>
        <View style={styles.heroPanel}>
          <View style={styles.brandRow}>
            <MediNearLogo size={38} />
            <Text style={styles.brandName}>MediNear</Text>
          </View>

          <Text style={styles.eyebrow}>
            {selectedRole === 'pharmacy' ? 'Pharmacy Partner Portal' : 'Customer & Patient Access'}
          </Text>
          <Text style={styles.heroTitle}>
            {selectedRole === 'pharmacy'
              ? 'Register your pharmacy branch on StockProof.'
              : 'Create your free MediNear customer account.'}
          </Text>
          <Text style={styles.heroSubtitle}>
            {selectedRole === 'pharmacy'
              ? 'Add your verified pharmacy address, confirm shelf counts, and verify QR pickup passes.'
              : 'Verify your neighborhood location, check confirmed stock freshness, and lock medicines nearby.'}
          </Text>

          <View style={styles.highlightsList}>
            {(selectedRole === 'pharmacy'
              ? [
                  {
                    icon: MapPin,
                    title: 'Storefront location verification',
                    desc: 'Appear on customer discovery maps',
                  },
                  {
                    icon: ShieldCheck,
                    title: 'One-click StockProof checks',
                    desc: 'Raise branch reliability scores',
                  },
                  {
                    icon: QrCode,
                    title: 'Instant QR pickup verification',
                    desc: 'Expiry alerts and branch transfers',
                  },
                ]
              : [
                  {
                    icon: Clock,
                    title: 'Live StockProof timestamps',
                    desc: 'See when shelves were last verified',
                  },
                  {
                    icon: MapPin,
                    title: 'Automatic address lookup',
                    desc: 'Find nearby pharmacies on OpenStreetMap',
                  },
                  {
                    icon: QrCode,
                    title: '45-minute QR pickup lock',
                    desc: 'Reserve stock with zero booking fees',
                  },
                ]
            ).map((item) => {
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

        <View style={styles.card}>
          <Text style={styles.sectionMiniLabel}>Account Type</Text>
          <View style={styles.roleSwitcher}>
            <Pressable
              onPress={() => {
                clearAuthError();
                setValue('role', 'customer');
              }}
              style={[styles.roleTab, selectedRole === 'customer' && styles.roleTabActive]}
            >
              <User
                size={16}
                color={selectedRole === 'customer' ? colors.white : colors.textSecondary}
              />
              <Text
                style={[
                  styles.roleTabText,
                  selectedRole === 'customer' && styles.roleTabTextActive,
                ]}
              >
                Customer
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                clearAuthError();
                setValue('role', 'pharmacy');
              }}
              style={[styles.roleTab, selectedRole === 'pharmacy' && styles.roleTabActive]}
            >
              <Building2
                size={16}
                color={selectedRole === 'pharmacy' ? colors.white : colors.textSecondary}
              />
              <Text
                style={[
                  styles.roleTabText,
                  selectedRole === 'pharmacy' && styles.roleTabTextActive,
                ]}
              >
                Pharmacy Partner
              </Text>
            </Pressable>
          </View>

          <View style={styles.modeTabsRow}>
            <Link href="/(auth)/login" asChild>
              <Pressable style={styles.modeTab}>
                <Text style={styles.modeTabText}>Sign In</Text>
              </Pressable>
            </Link>
            <View style={[styles.modeTab, styles.modeTabActive]}>
              <Text style={styles.modeTabTextActive}>
                {selectedRole === 'pharmacy' ? 'Register Pharmacy' : 'Create Customer Account'}
              </Text>
            </View>
          </View>

          {authError ? <StatusBanner variant="error" message={authError} /> : null}

          {selectedRole === 'pharmacy' ? (
            <StatusBanner
              variant="info"
              message="New pharmacy branches start in pending verification until approved by a Super Admin on the web portal."
            />
          ) : null}

          <Controller
            control={control}
            name="full_name"
            render={({ field: { onChange, onBlur, value } }) => (
              <FormInput
                label={selectedRole === 'pharmacy' ? 'Owner / Manager Full Name' : 'Full Name'}
                required
                leftIcon={<User size={16} color={colors.textMuted} />}
                placeholder="Asha Reddy"
                value={value}
                onBlur={onBlur}
                onChangeText={onChange}
                error={errors.full_name?.message}
              />
            )}
          />

        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, onBlur, value } }) => (
              <FormInput
                label="Email Address"
                required
                leftIcon={<Mail size={16} color={colors.textMuted} />}
                placeholder="name@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              value={value}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.email?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="phone"
          render={({ field: { onChange, onBlur, value } }) => (
              <FormInput
                label="Phone Number"
                leftIcon={<Phone size={16} color={colors.textMuted} />}
                placeholder="9876543210"
                keyboardType="number-pad"
                maxLength={10}
                value={value}
                onBlur={onBlur}
                onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, 10))}
                error={errors.phone?.message}
              />
          )}
        />

        {selectedRole === 'pharmacy' ? (
          <>
            <Controller
              control={control}
              name="parent_org_name"
              render={({ field: { onChange, onBlur, value } }) => (
                <FormInput
                  label="Pharmacy Organization Name"
                  required
                  leftIcon={<Building2 size={16} color={colors.textMuted} />}
                  placeholder="MediNear Care Pharmacy"
                  value={value}
                  onBlur={onBlur}
                  onChangeText={onChange}
                  error={errors.parent_org_name?.message}
                />
              )}
            />

            <Controller
              control={control}
              name="branch_name"
              render={({ field: { onChange, onBlur, value } }) => (
                <FormInput
                  label="Branch Name"
                  required
                  placeholder="Kukatpally Branch"
                  value={value}
                  onBlur={onBlur}
                  onChangeText={onChange}
                  error={errors.branch_name?.message}
                />
              )}
            />

            <Controller
              control={control}
              name="license_number"
              render={({ field: { onChange, onBlur, value } }) => (
                <FormInput
                  label="Pharmacy License Number"
                  required
                  leftIcon={<FileText size={16} color={colors.textMuted} />}
                  placeholder="TS-HYD-90421"
                  autoCapitalize="characters"
                  value={value}
                  onBlur={onBlur}
                  onChangeText={onChange}
                  error={errors.license_number?.message}
                />
              )}
            />
          </>
        ) : null}

        <MapLinkResolverBox
          title={
            selectedRole === 'pharmacy'
              ? 'Locate Pharmacy from Google Maps Link'
              : 'Locate Address from Google Maps Link (Optional)'
          }
          onResolved={(resolved) => {
            setValue('lat', String(resolved.lat), { shouldValidate: true });
            setValue('lng', String(resolved.lng), { shouldValidate: true });
            if (!watch('address')?.trim()) {
              setValue('address', resolved.addressParts?.street || resolved.displayName);
            }
            if (!watch('area')?.trim() && resolved.addressParts?.area) {
              setValue('area', resolved.addressParts.area);
            }
            if (!watch('city')?.trim() && resolved.addressParts?.city) {
              setValue('city', resolved.addressParts.city);
            }
          }}
        />

        <Controller
          control={control}
          name="address"
          render={({ field: { onChange, onBlur, value } }) => (
              <FormInput
                label="Street Address"
                required={selectedRole === 'pharmacy'}
                leftIcon={<MapPin size={16} color={colors.textMuted} />}
                placeholder="Plot 12, KPHB Main Road"
              value={value}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.address?.message}
            />
          )}
        />

        <View style={styles.row}>
          <View style={styles.half}>
            <Controller
              control={control}
              name="area"
              render={({ field: { onChange, onBlur, value } }) => (
                <FormInput
                  label="Area / Neighborhood"
                  placeholder="Kukatpally"
                  value={value}
                  onBlur={onBlur}
                  onChangeText={onChange}
                />
              )}
            />
          </View>
          <View style={styles.half}>
            <Controller
              control={control}
              name="city"
              render={({ field: { onChange, onBlur, value } }) => (
                <FormInput
                  label="City"
                  placeholder="Hyderabad"
                  value={value}
                  onBlur={onBlur}
                  onChangeText={onChange}
                />
              )}
            />
          </View>
        </View>

        {selectedRole === 'pharmacy' ? (
          <>
            <View style={styles.row}>
              <View style={styles.half}>
                <Controller
                  control={control}
                  name="lat"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <FormInput
                      label="Latitude"
                      required
                      placeholder="17.4849"
                      keyboardType="numbers-and-punctuation"
                      value={value}
                      onBlur={onBlur}
                      onChangeText={onChange}
                      error={errors.lat?.message}
                    />
                  )}
                />
              </View>
              <View style={styles.half}>
                <Controller
                  control={control}
                  name="lng"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <FormInput
                      label="Longitude"
                      required
                      placeholder="78.4138"
                      keyboardType="numbers-and-punctuation"
                      value={value}
                      onBlur={onBlur}
                      onChangeText={onChange}
                      error={errors.lng?.message}
                    />
                  )}
                />
              </View>
            </View>

            <Controller
              control={control}
              name="hours"
              render={({ field: { onChange, onBlur, value } }) => (
                <FormInput
                  label="Operating Hours"
                  leftIcon={<Clock size={16} color={colors.textMuted} />}
                  placeholder="08:00 AM - 10:00 PM"
                  value={value}
                  onBlur={onBlur}
                  onChangeText={onChange}
                />
              )}
            />

            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Open 24/7</Text>
              <Switch
                value={is247}
                onValueChange={(v) => setValue('is_24_7', v)}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={colors.white}
              />
            </View>
          </>
        ) : (
          <Controller
            control={control}
            name="allergies"
            render={({ field: { onChange, onBlur, value } }) => (
              <FormInput
                label="Known Allergies (Optional)"
                placeholder="Penicillin, Sulfa"
                value={value}
                onBlur={onBlur}
                onChangeText={onChange}
              />
            )}
          />
        )}

        <Controller
          control={control}
          name="password"
          render={({ field: { onChange, onBlur, value } }) => (
              <FormInput
                label="Password"
                required
                leftIcon={<Lock size={16} color={colors.textMuted} />}
                placeholder="Minimum 8 characters"
              secureToggle
              autoCapitalize="none"
              value={value}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.password?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="confirmPassword"
          render={({ field: { onChange, onBlur, value } }) => (
              <FormInput
                label="Confirm Password"
                required
                leftIcon={<Lock size={16} color={colors.textMuted} />}
                placeholder="Re-enter password"
              secureToggle
              autoCapitalize="none"
              value={value}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.confirmPassword?.message}
            />
          )}
        />

          <PrimaryButton
            title={selectedRole === 'pharmacy' ? 'Register Pharmacy' : 'Create Customer Account'}
            onPress={handleSubmit(onSubmit)}
            loading={submitting}
            icon={<UserPlus size={18} color={colors.white} />}
          />

          {pendingAuthAction ? (
            <StatusBanner
              variant="info"
              message={
                pendingAuthAction.type === 'reserve'
                  ? `Create a customer account to continue reserving ${pendingAuthAction.params.medicineName || 'your selected medicine'}.`
                  : `Create a customer account to continue reporting a stock issue${pendingAuthAction.params.medicineName ? ` for ${pendingAuthAction.params.medicineName}` : ''}.`
              }
            />
          ) : null}

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Already have an account?</Text>
            <Link href="/(auth)/login" asChild>
              <Pressable hitSlop={8}>
                <Text style={styles.footerLink}>Sign in instead</Text>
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
    marginBottom: spacing.xl,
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
    fontSize: 21,
    lineHeight: 27,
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
  sectionMiniLabel: {
    ...typography.caption,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  roleSwitcher: {
    flexDirection: 'row',
    backgroundColor: colors.raisedSurface,
    borderRadius: radius.md,
    padding: 4,
    marginBottom: spacing.md,
    gap: 4,
  },
  roleTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.sm,
  },
  roleTabActive: {
    backgroundColor: colors.primary,
  },
  roleTabText: {
    ...typography.label,
    color: colors.textSecondary,
  },
  roleTabTextActive: {
    color: colors.white,
  },
  modeTabsRow: {
    flexDirection: 'row',
    gap: spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    marginBottom: spacing.lg,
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
  card: {
    padding: spacing.xl,
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  half: {
    flex: 1,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
    paddingVertical: spacing.xs,
  },
  switchLabel: {
    ...typography.bodyMedium,
    color: colors.text,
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
});
