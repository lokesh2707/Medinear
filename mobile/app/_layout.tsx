import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Slot, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../src/store/auth.store';
import { MediNearLogo } from '../src/components/MediNearLogo';
import { colors } from '../src/theme/colors';
import { spacing } from '../src/theme/spacing';
import { typography } from '../src/theme/typography';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function RootNavigationGuard() {
  const { status, user } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (status === 'initializing') return;

    const topSegment = segments[0];

    if (status === 'unauthenticated' || !user) {
      if (topSegment !== '(auth)') {
        router.replace('/(auth)/login');
      }
      return;
    }

    if (user.role === 'customer') {
      if (topSegment !== '(customer)') {
        router.replace('/(customer)');
      }
      return;
    }

    if (user.role === 'pharmacy') {
      if (topSegment !== '(pharmacy)') {
        router.replace('/(pharmacy)');
      }
      return;
    }

    if (topSegment !== '(auth)') {
      router.replace('/(auth)/login');
    }
  }, [status, user, segments, router]);

  if (status === 'initializing') {
    return (
      <View style={styles.splash}>
        <MediNearLogo size={52} />
        <Text style={styles.splashTitle}>MediNear</Text>
        <ActivityIndicator size="small" color={colors.primary} style={styles.spinner} />
        <Text style={styles.splashSubtitle}>Restoring secure session…</Text>
      </View>
    );
  }

  return <Slot />;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <StatusBar style="dark" />
          <RootNavigationGuard />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  splashTitle: {
    ...typography.h2,
    color: colors.text,
    marginTop: spacing.md,
  },
  spinner: {
    marginTop: spacing.lg,
  },
  splashSubtitle: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: spacing.sm,
  },
});
