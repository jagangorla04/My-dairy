import NetInfo from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import React from 'react';
import { DeliveryScreenView } from '../src/components/deliveries/DeliveryScreenView';
import { PaymentsScreenView } from '../src/components/payments/PaymentsScreenView';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { saveMobileCredentials } from '../src/lib/secure-storage';
import { Pressable, Text } from 'react-native';

function SignOutProbe() {
  const { user, signOut } = useAuth();
  return (
    <>
      <Text testID="probe-user">{user ? user.username : 'none'}</Text>
      <Pressable testID="probe-signout" onPress={() => void signOut()} />
    </>
  );
}

describe('Offline safety, signOut, and expired SecureStore checks', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    (SecureStore as unknown as { __resetMockStore: () => void }).__resetMockStore();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('shows offline banner and disables delivery and payment writes when offline', async () => {
    (NetInfo.fetch as jest.Mock).mockResolvedValue({
      isConnected: false,
      isInternetReachable: false,
    });
    globalThis.fetch = jest.fn(async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: { items: [], bills: [], customers: [], payments: [], month: '2026-12' },
          meta: { requestId: 'r1', timestamp: '2026-12-04T00:00:00Z' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    ) as unknown as typeof fetch;

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });

    const deliveryView = await render(
      <QueryClientProvider client={qc}>
        <DeliveryScreenView initialSession="morning" />
      </QueryClientProvider>
    );

    expect(
      await deliveryView.findByText(/Offline mode — showing cached read-only data/i)
    ).toBeTruthy();

    const payView = await render(
      <QueryClientProvider client={qc}>
        <PaymentsScreenView />
      </QueryClientProvider>
    );
    const submitBtn = await payView.findByTestId('payment-submit-btn');
    expect(submitBtn.props.accessibilityState?.disabled).toBe(true);
    qc.clear();
  });

  it('clears locally expired SecureStore credentials without calling /api/auth/me', async () => {
    await saveMobileCredentials({
      sessionToken: 'expired_tok',
      csrfToken: 'csrf_exp',
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    });

    const fetchSpy = jest.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    const { getByTestId } = await render(
      <QueryClientProvider client={qc}>
        <AuthProvider>
          <SignOutProbe />
        </AuthProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(getByTestId('probe-user').props.children).toBe('none');
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalled();
    qc.clear();
  });
});
