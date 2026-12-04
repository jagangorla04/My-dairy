import Constants from 'expo-constants';

const DEFAULT_PRODUCTION_API_URL = 'https://my-dairy-api-production.jagangorla04.workers.dev';

export function resolveApiBaseUrl(rawUrl?: string, isDevMode = __DEV__): string {
  const candidate = (
    rawUrl ??
    process.env.EXPO_PUBLIC_API_BASE_URL ??
    (Constants.expoConfig?.extra as { apiBaseUrl?: string } | undefined)?.apiBaseUrl ??
    DEFAULT_PRODUCTION_API_URL
  )
    .trim()
    .replace(/\/+$/, '');

  if (!isDevMode && !candidate.startsWith('https://')) {
    throw new Error('Production My Dairy mobile builds must use an https:// API URL');
  }

  return candidate;
}

export const MOBILE_CONFIG = {
  appName: 'My Dairy',
  timezone: 'Asia/Kolkata',
  currency: 'INR',
  clientHeaderValue: 'android-native',
  get apiBaseUrl(): string {
    return resolveApiBaseUrl();
  },
} as const;
