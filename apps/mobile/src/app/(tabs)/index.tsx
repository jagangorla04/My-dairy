import { useRouter } from 'expo-router';
import React from 'react';
import { DashboardScreenView } from '../../components/dashboard/DashboardScreenView';

export default function HomeScreen() {
  const router = useRouter();

  return (
    <DashboardScreenView
      navigation={{
        onMorningDelivery: () =>
          router.push({ pathname: '/(tabs)/delivery', params: { session: 'morning' } }),
        onEveningDelivery: () =>
          router.push({ pathname: '/(tabs)/delivery', params: { session: 'evening' } }),
        onCustomers: () => router.push('/(tabs)/customers'),
        onPayments: () => router.push('/(tabs)/payments'),
        onExpenses: () => router.push('/expenses'),
      }}
    />
  );
}
