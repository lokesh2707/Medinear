import React, { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Slot, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../src/store/auth.store';
import { SplashScreenView } from '../src/components/SplashScreenView';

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
