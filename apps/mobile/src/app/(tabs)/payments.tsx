import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { PaymentsScreenView } from '../../components/payments/PaymentsScreenView';

export default function PaymentsTabScreen() {
  const params = useLocalSearchParams<{ customerId?: string; month?: string }>();
  return (
    <PaymentsScreenView
      initialCustomerId={params.customerId}
      initialMonth={params.month}
    />
  );
}
