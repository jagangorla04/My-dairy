import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { ExpenseFormView } from '../../components/expenses/ExpenseFormView';

export default function EditExpenseRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  return (
    <ExpenseFormView
      expenseId={typeof id === 'string' ? id : undefined}
      onSaved={() => router.back()}
      onOpenAnimals={() => router.push('/animals')}
    />
  );
}
