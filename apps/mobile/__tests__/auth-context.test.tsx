import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import React from 'react';
import { Text } from 'react-native';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { saveMobileCredentials } from '../src/lib/secure-storage';

function Probe() {
  const { user, isLoading, sessionExpiredNotice } = useAuth();
  if (isLoading) {
    return <Text testID="state">loading</Text>;
  }
  if (user) {
    return <Text testID="state">{`signed-in:${user.username}:${user.role}`}</Text>;
  }
  return <Text testID="state">{`signed-out:${sessionExpiredNotice ?? 'none'}`}</Text>;
}

describe('AuthContext session persistence & revocation handling', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    (SecureStore as unknown as { __resetMockStore: () => void }).__resetMockStore();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('restores valid SecureStore session via /api/auth/me', async () => {
    await saveMobileCredentials({
      sessionToken: 'valid_tok',
      csrfToken: 'old_csrf',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });

    globalThis.fetch = jest.fn(async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: {
            user: {
              id: 'u1',
              username: 'brother',
              fullName: 'Brother Manager',
              role: 'manager',
              isActive: true,
              createdAt: '2026-12-01T00:00:00Z',
            },
            csrfToken: 'fresh_csrf',
            expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
          },
          meta: { requestId: 'r1', timestamp: '2026-12-04T00:00:00Z' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    ) as unknown as typeof fetch;

    const qc = new QueryClient();
    const { getByTestId } = await render(
      <QueryClientProvider client={qc}>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(getByTestId('state').props.children).toBe('signed-in:brother:manager');
    });
  });

  it('clears SecureStore and surfaces notice when /api/auth/me returns 401 (revoked)', async () => {
    await saveMobileCredentials({
      sessionToken: 'revoked_tok',
      csrfToken: 'csrf_1',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });

    globalThis.fetch = jest.fn(async () =>
      new Response(
        JSON.stringify({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Session is invalid or expired' },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    ) as unknown as typeof fetch;

    const qc = new QueryClient();
    const { getByTestId } = await render(
      <QueryClientProvider client={qc}>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(getByTestId('state').props.children).toContain('signed-out:Your session expired');
    });
    expect(SecureStore.deleteItemAsync).toHaveBeenCalled();
  });
});
