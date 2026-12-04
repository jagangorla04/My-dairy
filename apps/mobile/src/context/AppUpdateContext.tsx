import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { fetchHealthStatus } from '../lib/api-client';
import { useNetworkStatus } from '../lib/network';

export type AppUpdateStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'ota-available'
  | 'apk-available'
  | 'downloading'
  | 'error';

interface AppUpdateContextValue {
  status: AppUpdateStatus;
  currentVersion: string;
  currentVersionCode: number;
  latestVersion: string | null;
  apkUrl: string | null;
  errorMessage: string | null;
  checkForUpdates: (manual?: boolean) => Promise<void>;
  applyUpdate: () => Promise<void>;
}

const DEFAULT_VERSION = '1.1.0';
const DEFAULT_VERSION_CODE = 2;

const AppUpdateContext = createContext<AppUpdateContextValue | null>(null);

export function AppUpdateProvider({ children }: { children: React.ReactNode }) {
  const { isOnline } = useNetworkStatus();
  const currentVersion = Constants.expoConfig?.version ?? DEFAULT_VERSION;
  const currentVersionCode = Constants.expoConfig?.android?.versionCode ?? DEFAULT_VERSION_CODE;

  const [status, setStatus] = useState<AppUpdateStatus>('idle');
  const [latestVersion, setLatestVersion] = useState<string | null>(null);
  const [apkUrl, setApkUrl] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const checkForUpdates = useCallback(
    async (manual = false) => {
      if (!isOnline) {
        if (manual) {
          setStatus('error');
          setErrorMessage('Internet connection is required to check for updates.');
        }
        return;
      }

      setStatus('checking');
      setErrorMessage(null);

      try {
        // 1. Check Expo Over-The-Air (OTA) JS updates in release builds
        if (!__DEV__ && Updates.isEnabled) {
          const otaCheck = await Updates.checkForUpdateAsync();
          if (otaCheck.isAvailable) {
            setStatus('ota-available');
            setLatestVersion(currentVersion);
            return;
          }
        }

        // 2. Check server mobile release metadata (handles new native APK upgrades)
        const health = await fetchHealthStatus();
        if (
          health.mobileApp &&
          health.mobileApp.latestVersionCode > currentVersionCode &&
          health.mobileApp.apkUrl
        ) {
          setLatestVersion(health.mobileApp.latestVersion);
          setApkUrl(health.mobileApp.apkUrl);
          setStatus('apk-available');
          return;
        }

        setStatus(manual ? 'up-to-date' : 'idle');
      } catch (error) {
        if (manual) {
          setStatus('error');
          setErrorMessage(
            error instanceof Error ? error.message : 'Unable to check for updates right now.'
          );
        } else {
          setStatus('idle');
        }
      }
    },
    [isOnline, currentVersion, currentVersionCode]
  );

  const applyUpdate = useCallback(async () => {
    if (status === 'ota-available') {
      setStatus('downloading');
      setErrorMessage(null);
      try {
        await Updates.fetchUpdateAsync();
        await Updates.reloadAsync();
      } catch (error) {
        setStatus('error');
        setErrorMessage(
          error instanceof Error ? error.message : 'Failed to install app update.'
        );
      }
      return;
    }

    if (status === 'apk-available' && apkUrl) {
      await Linking.openURL(apkUrl);
    }
  }, [status, apkUrl]);

  useEffect(() => {
    if (!isOnline) {
      return;
    }
    const timer = setTimeout(() => {
      void checkForUpdates(false);
    }, 1500);
    return () => clearTimeout(timer);
  }, [isOnline, checkForUpdates]);

  return (
    <AppUpdateContext.Provider
      value={{
        status,
        currentVersion,
        currentVersionCode,
        latestVersion,
        apkUrl,
        errorMessage,
        checkForUpdates,
        applyUpdate,
      }}
    >
      {children}
    </AppUpdateContext.Provider>
  );
}

export function useAppUpdate(): AppUpdateContextValue {
  const ctx = useContext(AppUpdateContext);
  if (!ctx) {
    return {
      status: 'idle',
      currentVersion: Constants.expoConfig?.version ?? DEFAULT_VERSION,
      currentVersionCode: Constants.expoConfig?.android?.versionCode ?? DEFAULT_VERSION_CODE,
      latestVersion: null,
      apkUrl: null,
      errorMessage: null,
      checkForUpdates: async () => {},
      applyUpdate: async () => {},
    };
  }
  return ctx;
}
