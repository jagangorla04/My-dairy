import { useRouter } from 'expo-router';
import React from 'react';
import { ExpensesDashboardView } from '../../components/expenses/ExpensesDashboardView';

export default function ExpensesDashboardRoute() {
  const router = useRouter();
  return (
    <ExpensesDashboardView
      navigation={{
        onAddExpense: () => router.push('/expenses/new'),
        onEditExpense: (id) =>
          router.push({ pathname: '/expenses/[id]', params: { id } }),
        onOpenReports: () => router.push('/expenses/reports'),
        onOpenAnimals: () => router.push('/animals'),
      }}
    />
  );
}
