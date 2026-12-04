import { useRouter } from 'expo-router';
import React from 'react';
import { CustomersScreenView } from '../../components/customers/CustomersScreenView';

export default function CustomersTabScreen() {
  const router = useRouter();

  return (
    <CustomersScreenView
      onSelectCustomer={(customerId) =>
        router.push({ pathname: '/customers/[id]', params: { id: customerId } })
      }
    />
  );
}
