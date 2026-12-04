import NetInfo from '@react-native-community/netinfo';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import * as Updates from 'expo-updates';
import React from 'react';
import { Linking, Pressable, Text } from 'react-native';
import { AppUpdateBanner } from '../src/components/ui/AppUpdateBanner';
import { AppUpdateProvider } from '../src/context/AppUpdateContext';
import { LanguageProvider, useLanguage } from '../src/context/LanguageContext';

function LanguageSwitchHelper() {
  const { toggleLanguage } = useLanguage();
  return (
    <Pressable testID="toggle-lang" onPress={toggleLanguage}>
      <Text>Toggle</Text>
    </Pressable>
  );
}

describe('AppUpdateProvider & AppUpdateBanner', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    (NetInfo.fetch as jest.Mock).mockResolvedValue({
      isConnected: true,
      isInternetReachable: true,
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('shows up-to-date status when manual check finds no newer version', async () => {
    globalThis.fetch = jest.fn(async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: {
            status: 'ok',
            service: 'my-dairy-api',
            appName: 'My Dairy',
            environment: 'production',
            timezone: 'Asia/Kolkata',
            currency: 'INR',
            database: { connected: true, schemaReady: true },
            mobileApp: {
              latestVersion: '1.1.0',
              latestVersionCode: 2,
              otaChannel: 'production',
              apkUrl: null,
            },
          },
          meta: { requestId: 'r1', timestamp: '2026-12-04T00:00:00Z' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    ) as unknown as typeof fetch;

    const { getByTestId, findByText } = await render(
      <LanguageProvider>
        <AppUpdateProvider>
          <AppUpdateBanner showAlways />
        </AppUpdateProvider>
      </LanguageProvider>
    );

    await fireEvent.press(getByTestId('check-app-update-btn'));
    expect(await findByText('App is up to date (v1.1.0)')).toBeTruthy();
  });

  it('detects newer APK release from backend and opens update URL cleanly in English & Telugu', async () => {
    const openUrlSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    globalThis.fetch = jest.fn(async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: {
            status: 'ok',
            service: 'my-dairy-api',
            appName: 'My Dairy',
            environment: 'production',
            timezone: 'Asia/Kolkata',
            currency: 'INR',
            database: { connected: true, schemaReady: true },
            mobileApp: {
              latestVersion: '1.2.0',
              latestVersionCode: 3,
              otaChannel: 'production',
              apkUrl: 'https://expo.dev/artifacts/eas/example-update.apk',
            },
          },
          meta: { requestId: 'r2', timestamp: '2026-12-04T00:00:00Z' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    ) as unknown as typeof fetch;

    const { getByTestId, findByText } = await render(
      <LanguageProvider>
        <AppUpdateProvider>
          <LanguageSwitchHelper />
          <AppUpdateBanner showAlways />
        </AppUpdateProvider>
      </LanguageProvider>
    );

    await fireEvent.press(getByTestId('check-app-update-btn'));
    expect(await findByText('New Update Available!')).toBeTruthy();

    await fireEvent.press(getByTestId('toggle-lang'));
    expect(await findByText('కొత్త అప్‌డేట్ సిద్ధంగా ఉంది!')).toBeTruthy();
    expect(await findByText('ఇప్పుడే అప్‌డేట్ చేయండి')).toBeTruthy();

    await fireEvent.press(getByTestId('apply-app-update-btn'));
    await waitFor(() => {
      expect(openUrlSpy).toHaveBeenCalledWith(
        'https://expo.dev/artifacts/eas/example-update.apk'
      );
    });
    expect(Updates.checkForUpdateAsync).toBeDefined();
  });
});
