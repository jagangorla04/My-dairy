import { useRouter } from 'expo-router';
import React from 'react';
import { BillingScreenView } from '../../components/billing/BillingScreenView';

export default function BillingRoute() {
  const router = useRouter();

  return (
    <BillingScreenView
      onCollectCash={(customerId, month) =>
        router.push({ pathname: '/(tabs)/payments', params: { customerId, month } })
      }
    />
  );
}
