import { useRouter } from 'expo-router';
import React from 'react';
import { ExpenseFormView } from '../../components/expenses/ExpenseFormView';

export default function AddExpenseRoute() {
  const router = useRouter();
  return (
    <ExpenseFormView
      onSaved={() => router.back()}
      onOpenAnimals={() => router.push('/animals')}
    />
  );
}
