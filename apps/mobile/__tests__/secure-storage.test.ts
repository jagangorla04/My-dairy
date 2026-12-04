import * as SecureStore from 'expo-secure-store';
import {
  clearMobileCredentials,
  loadMobileCredentials,
  saveMobileCredentials,
} from '../src/lib/secure-storage';

describe('Mobile SecureStore credential storage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (SecureStore as unknown as { __resetMockStore: () => void }).__resetMockStore();
  });

  it('stores and loads session and CSRF tokens strictly via SecureStore', async () => {
    await saveMobileCredentials({
      sessionToken: 'tok_mobile_secret',
      csrfToken: 'csrf_hmac_val',
      expiresAt: '2026-12-31T23:59:59Z',
    });

    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      'my_dairy_session_token',
      'tok_mobile_secret',
      expect.objectContaining({
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      })
    );

    const loaded = await loadMobileCredentials();
    expect(loaded).toEqual({
      sessionToken: 'tok_mobile_secret',
      csrfToken: 'csrf_hmac_val',
      expiresAt: '2026-12-31T23:59:59Z',
    });

    await clearMobileCredentials();
    expect(await loadMobileCredentials()).toBeNull();
  });
});
