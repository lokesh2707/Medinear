import React, { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Slot, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, type PendingAuthAction, useAuth } from '../src/store/auth.store';
import { SplashScreenView } from '../src/components/SplashScreenView';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function buildQueryString(entries: Array<[string, string | undefined]>): string {
  return entries
    .filter((entry): entry is [string, string] => Boolean(entry[1]))
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
}

function buildPendingActionRoute(action: PendingAuthAction): string {
  if (action.type === 'reserve') {
    const qty =
      typeof action.params.quantity === 'number' &&
      Number.isInteger(action.params.quantity) &&
      action.params.quantity >= 1 &&
      action.params.quantity <= 20
        ? String(action.params.quantity)
        : undefined;
    const query = buildQueryString([
      ['inventoryId', action.params.inventoryId],
      ['medicineId', action.params.medicineId],
      ['medicineName', action.params.medicineName],
      ['pharmacyName', action.params.pharmacyName],
      ['price', action.params.price],
      ['availableQty', action.params.availableQty],
      ['quantity', qty],
    ]);
    return `/(customer)/reserve?${query}`;
  }

  const query = buildQueryString([
    ['inventoryId', action.params.inventoryId],
    ['medicineName', action.params.medicineName],
  ]);
  return query ? `/(customer)/disputes?${query}` : '/(customer)/disputes';
}

function RootNavigationGuard() {
  const { status, user, consumePendingAuthAction, clearPendingAuthAction } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const [splashReady, setSplashReady] = useState(process.env.NODE_ENV === 'test');

  useEffect(() => {
    if (splashReady) return;
    const timer = setTimeout(() => {
      setSplashReady(true);
    }, 1200);
    return () => clearTimeout(timer);
  }, [splashReady]);

  useEffect(() => {
    if (status === 'initializing') return;

    const topSegment = segments[0];

    if (status === 'unauthenticated' || !user) {
      if (topSegment !== '(customer)' && topSegment !== '(auth)') {
        router.replace('/(customer)');
      }
      return;
    }

    if (user.role === 'customer') {
      if (topSegment !== '(customer)') {
        const pending = consumePendingAuthAction?.() ?? null;
        if (pending && (pending.type !== 'reserve' || Boolean(pending.params.inventoryId))) {
          router.replace(buildPendingActionRoute(pending));
        } else {
          router.replace('/(customer)');
        }
      }
      return;
    }

    if (user.role === 'pharmacy') {
      clearPendingAuthAction?.();
      if (topSegment !== '(pharmacy)') {
        router.replace('/(pharmacy)');
      }
      return;
    }

    clearPendingAuthAction?.();
    if (topSegment !== '(customer)') {
      router.replace('/(customer)');
    }
  }, [status, user, segments, router, consumePendingAuthAction, clearPendingAuthAction]);

  if (status === 'initializing' || !splashReady) {
    return <SplashScreenView />;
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
