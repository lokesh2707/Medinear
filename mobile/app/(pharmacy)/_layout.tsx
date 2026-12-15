import React from 'react';
import { Stack } from 'expo-router';
import { PharmacyBranchProvider } from '../../src/features/pharmacy/branch/branchStore';
import { colors } from '../../src/theme/colors';

export default function PharmacyLayout() {
  return (
    <PharmacyBranchProvider>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '600' },
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="inventory/add" options={{ title: 'Add Inventory SKU' }} />
        <Stack.Screen name="inventory/[id]" options={{ title: 'Edit & Confirm Stock' }} />
        <Stack.Screen name="batches/add" options={{ title: 'Add Batch' }} />
        <Stack.Screen name="reservation/[id]" options={{ title: 'Reservation Details' }} />
        <Stack.Screen name="qr-scanner" options={{ title: 'Verify Pickup QR' }} />
        <Stack.Screen name="branches/add" options={{ title: 'Add Pharmacy Branch' }} />
        <Stack.Screen name="disputes" options={{ title: 'Customer Disputes' }} />
        <Stack.Screen name="reports" options={{ title: 'Reports & Export' }} />
        <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
        <Stack.Screen name="catalogue-requests" options={{ title: 'Submit Catalogue' }} />
      </Stack>
    </PharmacyBranchProvider>
  );
}
