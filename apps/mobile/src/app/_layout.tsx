import { QueryClient, QueryClientProvider, focusManager, onlineManager } from '@tanstack/react-query';
import NetInfo from '@react-native-community/netinfo';
import { NavigationBar } from 'expo-navigation-bar';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppUpdateProvider } from '../context/AppUpdateContext';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { LanguageProvider, useLanguage } from '../context/LanguageContext';
import { DAIRY_COLORS } from '../theme/tokens';

void SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { user, isLoading } = useAuth();
  const { t } = useLanguage();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading) {
      void SplashScreen.hideAsync();
    }
  }, [isLoading]);

  useEffect(() => {
    if (isLoading) {
      return;
    }

    const inLoginRoute = segments[0] === 'login';
    if (!user && !inLoginRoute) {
      router.replace('/login');
    } else if (user && inLoginRoute) {
      router.replace('/(tabs)');
    }
  }, [user, isLoading, segments, router]);

  if (isLoading) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={DAIRY_COLORS.primary700} />
        <Text style={styles.loadingText}>Starting My Dairy...</Text>
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: DAIRY_COLORS.primary700 },
        headerTintColor: DAIRY_COLORS.white,
        headerTitleStyle: { fontWeight: '700' },
        contentStyle: { backgroundColor: DAIRY_COLORS.background },
      }}
    >
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="customers/[id]" options={{ title: t.headerCustomerDetails }} />
      <Stack.Screen name="billing/index" options={{ title: t.headerBilling }} />
      <Stack.Screen name="reports/index" options={{ title: t.headerReports }} />
      <Stack.Screen name="settings/index" options={{ title: t.headerSettings }} />
      <Stack.Screen name="expenses/index" options={{ title: t.headerExpenses }} />
      <Stack.Screen name="expenses/new" options={{ title: t.headerAddExpense }} />
      <Stack.Screen name="expenses/[id]" options={{ title: t.headerExpenseDetail }} />
      <Stack.Screen name="expenses/reports" options={{ title: t.headerExpenseReports }} />
      <Stack.Screen name="animals/index" options={{ title: t.headerAnimals }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            staleTime: 30_000,
            gcTime: 5 * 60_000,
          },
        },
      })
  );

  useEffect(() => {
    if (Platform.OS === 'android') {
      NavigationBar.setStyle('dark');
    }
    const appStateSub = AppState.addEventListener('change', (status) => {
      if (Platform.OS !== 'web') {
        focusManager.setFocused(status === 'active');
      }
    });
    const netUnsub = NetInfo.addEventListener((state) => {
      onlineManager.setOnline(Boolean(state.isConnected) && state.isInternetReachable !== false);
    });
    return () => {
      appStateSub.remove();
      netUnsub();
    };
  }, []);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <LanguageProvider>
          <AuthProvider>
            <AppUpdateProvider>
              <StatusBar style="light" />
              <RootNavigator />
            </AppUpdateProvider>
          </AuthProvider>
        </LanguageProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: DAIRY_COLORS.primary50,
    gap: 12,
  },
  loadingText: {
    fontSize: 15,
    fontWeight: '600',
    color: DAIRY_COLORS.primary900,
  },
});
