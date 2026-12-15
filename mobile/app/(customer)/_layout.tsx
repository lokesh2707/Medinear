import React from 'react';
import { Stack } from 'expo-router';
import { CustomerLocationProvider } from '../../src/features/customer/location/locationStore';
import { colors } from '../../src/theme/colors';

export default function CustomerLayout() {
  return (
    <CustomerLocationProvider>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '600' },
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="barcode" options={{ title: 'Scan Barcode' }} />
        <Stack.Screen name="medicine/[id]" options={{ title: 'Medicine Details' }} />
        <Stack.Screen name="pharmacy/[id]" options={{ title: 'Pharmacy Availability' }} />
        <Stack.Screen name="compare" options={{ title: 'Compare Pharmacies' }} />
        <Stack.Screen name="location" options={{ title: 'Select Location' }} />
        <Stack.Screen name="reserve" options={{ title: 'Reserve Medicine' }} />
        <Stack.Screen name="reservation/[id]" options={{ title: 'Reservation Pass' }} />
        <Stack.Screen name="disputes" options={{ title: 'Stock Disputes' }} />
        <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
      </Stack>
    </CustomerLocationProvider>
  );
}
