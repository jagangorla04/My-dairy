import { useRouter } from 'expo-router';
import React from 'react';
import { LoginScreenView } from '../components/auth/LoginScreenView';

export default function LoginRoute() {
  const router = useRouter();
  return <LoginScreenView onSignedIn={() => router.replace('/(tabs)')} />;
}
