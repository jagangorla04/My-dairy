import * as SecureStore from 'expo-secure-store';

const KEY_SESSION_TOKEN = 'my_dairy_session_token';
const KEY_CSRF_TOKEN = 'my_dairy_csrf_token';
const KEY_SESSION_EXPIRES_AT = 'my_dairy_session_expires_at';

const STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export interface StoredMobileCredentials {
  sessionToken: string;
  csrfToken: string;
  expiresAt: string | null;
}

export async function saveMobileCredentials(creds: StoredMobileCredentials): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(KEY_SESSION_TOKEN, creds.sessionToken, STORE_OPTIONS),
    SecureStore.setItemAsync(KEY_CSRF_TOKEN, creds.csrfToken, STORE_OPTIONS),
    creds.expiresAt
      ? SecureStore.setItemAsync(KEY_SESSION_EXPIRES_AT, creds.expiresAt, STORE_OPTIONS)
      : SecureStore.deleteItemAsync(KEY_SESSION_EXPIRES_AT, STORE_OPTIONS),
  ]);
}

export async function loadMobileCredentials(): Promise<StoredMobileCredentials | null> {
  const [sessionToken, csrfToken, expiresAt] = await Promise.all([
    SecureStore.getItemAsync(KEY_SESSION_TOKEN, STORE_OPTIONS),
    SecureStore.getItemAsync(KEY_CSRF_TOKEN, STORE_OPTIONS),
    SecureStore.getItemAsync(KEY_SESSION_EXPIRES_AT, STORE_OPTIONS),
  ]);

  if (!sessionToken || !csrfToken) {
    return null;
  }

  return {
    sessionToken,
    csrfToken,
    expiresAt: expiresAt ?? null,
  };
}

export async function clearMobileCredentials(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(KEY_SESSION_TOKEN, STORE_OPTIONS),
    SecureStore.deleteItemAsync(KEY_CSRF_TOKEN, STORE_OPTIONS),
    SecureStore.deleteItemAsync(KEY_SESSION_EXPIRES_AT, STORE_OPTIONS),
  ]);
}
