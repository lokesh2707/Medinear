import React from 'react';
import { Tabs } from 'expo-router';
import {
  Building2,
  CalendarCheck2,
  LayoutDashboard,
  Package,
  User,
} from 'lucide-react-native';
import { BrandHeader } from '../../../src/components/BrandHeader';
import { colors } from '../../../src/theme/colors';

export default function PharmacyTabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: '600' },
        tabBarActiveTintColor: colors.primaryDark,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarActiveBackgroundColor: colors.primarySoft,
        tabBarItemStyle: {
          borderRadius: 10,
          marginHorizontal: 3,
          marginVertical: 4,
        },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.hairline,
          height: 62,
          paddingBottom: 6,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Dashboard',
          header: () => <BrandHeader title="MediNear" subtitle="Pharmacy operations" />,
          headerShadowVisible: false,
          tabBarIcon: ({ color, size }) => <LayoutDashboard size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="inventory"
        options={{
          title: 'Inventory',
          headerTitle: 'Branch Inventory',
          tabBarIcon: ({ color, size }) => <Package size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="reservations"
        options={{
          title: 'Reservations',
          headerTitle: 'Reservations',
          tabBarIcon: ({ color, size }) => <CalendarCheck2 size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="branches"
        options={{
          title: 'Branches',
          headerTitle: 'Branches & Transfers',
          tabBarIcon: ({ color, size }) => <Building2 size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          headerTitle: 'Pharmacy Profile',
          tabBarIcon: ({ color, size }) => <User size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="batches"
        options={{ href: null, headerTitle: 'Batch Expiry' }}
      />
      <Tabs.Screen
        name="quarantine"
        options={{ href: null, headerTitle: 'Quarantine & Flags' }}
      />
      <Tabs.Screen
        name="movements"
        options={{ href: null, headerTitle: 'Stock Movements' }}
      />
    </Tabs>
  );
}
