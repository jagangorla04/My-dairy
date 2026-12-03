import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  ApiClientError,
  fetchCurrentSession,
  fetchSetupStatus,
  login as apiLogin,
  logout as apiLogout,
  setCsrfToken,
  setupInitialOwner as apiSetupInitialOwner,
  type AuthUser,
} from '../lib/api-client';

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  needsInitialSetup: boolean;
  authError: string | null;
  login: (input: { username: string; password: string }) => Promise<void>;
  setupInitialOwner: (input: {
    username: string;
    fullName: string;
    password: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [needsInitialSetup, setNeedsInitialSetup] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    setIsLoading(true);
    setAuthError(null);
    try {
      const session = await fetchCurrentSession();
      setUser(session.user);
      setNeedsInitialSetup(false);
    } catch (error) {
      setUser(null);
      setCsrfToken(null);
      if (error instanceof ApiClientError && error.status === 401) {
        try {
          const setup = await fetchSetupStatus();
          setNeedsInitialSetup(setup.needsInitialSetup);
        } catch (setupError) {
          setAuthError(
            setupError instanceof Error
              ? setupError.message
              : 'Unable to check My Dairy setup status'
          );
        }
      } else {
        setAuthError(
          error instanceof Error ? error.message : 'Unable to connect to My Dairy server'
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const login = useCallback(
    async (input: { username: string; password: string }) => {
      const session = await apiLogin(input);
      queryClient.clear();
      setUser(session.user);
      setNeedsInitialSetup(false);
      setAuthError(null);
    },
    [queryClient]
  );

  const setupInitialOwner = useCallback(
    async (input: { username: string; fullName: string; password: string }) => {
      const session = await apiSetupInitialOwner(input);
      queryClient.clear();
      setUser(session.user);
      setNeedsInitialSetup(false);
      setAuthError(null);
    },
    [queryClient]
  );

  const logout = useCallback(async () => {
    await apiLogout();
    queryClient.clear();
    setUser(null);
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        needsInitialSetup,
        authError,
        login,
        setupInitialOwner,
        logout,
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
