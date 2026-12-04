import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { DeliveryScreenView } from '../../components/deliveries/DeliveryScreenView';
import type { DeliverySession } from '../../types/dairy';

export default function DeliveryTabScreen() {
  const params = useLocalSearchParams<{ session?: string }>();
  const initialSession: DeliverySession | undefined =
    params.session === 'evening' ? 'evening' : params.session === 'morning' ? 'morning' : undefined;

  return <DeliveryScreenView initialSession={initialSession} />;
}
