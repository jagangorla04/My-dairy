import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DAIRY_COLORS } from '../../theme/tokens';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 6);

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: DAIRY_COLORS.primary700 },
        headerTintColor: DAIRY_COLORS.white,
        headerTitleStyle: { fontWeight: '700', fontSize: 18 },
        tabBarActiveTintColor: DAIRY_COLORS.primary700,
        tabBarInactiveTintColor: DAIRY_COLORS.textMuted,
        tabBarAllowFontScaling: false,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
          marginBottom: 2,
        },
        tabBarStyle: {
          backgroundColor: DAIRY_COLORS.white,
          borderTopColor: DAIRY_COLORS.border,
          borderTopWidth: 1,
          height: 58 + bottomInset,
          paddingTop: 6,
          paddingBottom: bottomInset,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'My Dairy',
          tabBarLabel: 'Home',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="home-outline"
              size={size}
              color={typeof color === 'string' ? color : DAIRY_COLORS.primary700}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="delivery"
        options={{
          title: 'Deliveries',
          tabBarLabel: 'Delivery',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="water-outline"
              size={size}
              color={typeof color === 'string' ? color : DAIRY_COLORS.primary700}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="customers"
        options={{
          title: 'Customers',
          tabBarLabel: 'Customers',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="people-outline"
              size={size}
              color={typeof color === 'string' ? color : DAIRY_COLORS.primary700}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="payments"
        options={{
          title: 'Cash Payments',
          tabBarLabel: 'Payments',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="cash-outline"
              size={size}
              color={typeof color === 'string' ? color : DAIRY_COLORS.primary700}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'More',
          tabBarLabel: 'More',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="grid-outline"
              size={size}
              color={typeof color === 'string' ? color : DAIRY_COLORS.primary700}
            />
          ),
        }}
      />
    </Tabs>
  );
}
