import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { CustomerDetailView } from '../../components/customers/CustomerDetailView';

export default function CustomerDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CustomerDetailView customerId={id ?? ''} />;
}
