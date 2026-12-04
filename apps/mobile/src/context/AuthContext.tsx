import { useQueryClient } from '@tanstack/react-query';
import * as Device from 'expo-device';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  ApiClientError,
  fetchCurrentSession,
  loginMobile,
  logoutMobile,
  setMobileAuthTokens,
  setUnauthorizedHandler,
} from '../lib/api-client';
import {
  clearMobileCredentials,
  loadMobileCredentials,
  saveMobileCredentials,
} from '../lib/secure-storage';
import type { AuthUser } from '../types/auth';

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  sessionExpiredNotice: string | null;
  clearSessionNotice: () => void;
  signIn: (input: { username: string; password: string }) => Promise<AuthUser>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function buildDeviceLabel(): string {
  const brand = Device.brand?.trim() || 'Android';
  const model = Device.modelName?.trim() || 'Phone';
  return `${brand} ${model}`.slice(0, 60);
}

async function verifyStoredSession(): Promise<{
  user: AuthUser | null;
  expiredNotice: string | null;
}> {
  try {
    const stored = await loadMobileCredentials();
    if (!stored) {
      setMobileAuthTokens({ sessionToken: null, csrfToken: null });
      return { user: null, expiredNotice: null };
    }

    if (stored.expiresAt && Date.parse(stored.expiresAt) <= Date.now()) {
      await clearMobileCredentials();
      setMobileAuthTokens({ sessionToken: null, csrfToken: null });
      return {
        user: null,
        expiredNotice: 'Your previous session expired. Please sign in again.',
      };
    }

    setMobileAuthTokens({
      sessionToken: stored.sessionToken,
      csrfToken: stored.csrfToken,
    });

    const current = await fetchCurrentSession();
    setMobileAuthTokens({
      sessionToken: stored.sessionToken,
      csrfToken: current.csrfToken,
    });
    await saveMobileCredentials({
      sessionToken: stored.sessionToken,
      csrfToken: current.csrfToken,
      expiresAt: current.expiresAt ?? stored.expiresAt,
    });
    return { user: current.user, expiredNotice: null };
  } catch (error) {
    if (error instanceof ApiClientError && error.isUnauthorized) {
      await clearMobileCredentials();
      setMobileAuthTokens({ sessionToken: null, csrfToken: null });
      return {
        user: null,
        expiredNotice: 'Your session expired or was revoked. Please sign in again.',
      };
    }
    return { user: null, expiredNotice: null };
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<string | null>(null);

  const handleForcedExpire = useCallback(async () => {
    setMobileAuthTokens({ sessionToken: null, csrfToken: null });
    await clearMobileCredentials();
    setUser(null);
    queryClient.clear();
    setSessionExpiredNotice('Your session expired or was revoked. Please sign in again.');
  }, [queryClient]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      void handleForcedExpire();
    });
    return () => {
      setUnauthorizedHandler(null);
    };
  }, [handleForcedExpire]);

  const refreshSession = useCallback(async () => {
    setIsLoading(true);
    const result = await verifyStoredSession();
    setUser(result.user);
    setSessionExpiredNotice(result.expiredNotice);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void verifyStoredSession().then((result) => {
      if (!active) {
        return;
      }
      setUser(result.user);
      setSessionExpiredNotice(result.expiredNotice);
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(
    async (input: { username: string; password: string }): Promise<AuthUser> => {
      const session = await loginMobile({
        username: input.username.trim(),
        password: input.password,
        deviceLabel: buildDeviceLabel(),
      });

      if (!session.sessionToken) {
        throw new ApiClientError('Mobile session credential was not returned by server', {
          status: 500,
          code: 'INVALID_MOBILE_SESSION',
        });
      }

      setMobileAuthTokens({
        sessionToken: session.sessionToken,
        csrfToken: session.csrfToken,
      });

      await saveMobileCredentials({
        sessionToken: session.sessionToken,
        csrfToken: session.csrfToken,
        expiresAt: session.expiresAt ?? null,
      });

      setSessionExpiredNotice(null);
      setUser(session.user);
      queryClient.clear();
      return session.user;
    },
    [queryClient]
  );

  const signOut = useCallback(async () => {
    try {
      await logoutMobile();
    } finally {
      await clearMobileCredentials();
      setMobileAuthTokens({ sessionToken: null, csrfToken: null });
      setUser(null);
      setSessionExpiredNotice(null);
      queryClient.clear();
    }
  }, [queryClient]);

  const clearSessionNotice = useCallback(() => {
    setSessionExpiredNotice(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        sessionExpiredNotice,
        clearSessionNotice,
        signIn,
        signOut,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
