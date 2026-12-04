import NetInfo from '@react-native-community/netinfo';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { LoginScreenView } from '../src/components/auth/LoginScreenView';
import { useAuth } from '../src/context/AuthContext';
import { ApiClientError } from '../src/lib/api-client';

jest.mock('../src/context/AuthContext', () => ({
  useAuth: jest.fn(),
}));

const mockedUseAuth = useAuth as jest.MockedFunction<typeof useAuth>;

describe('LoginScreenView', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (NetInfo.fetch as jest.Mock).mockResolvedValue({
      isConnected: true,
      isInternetReachable: true,
    });
  });

  it('validates empty fields and toggles password visibility', async () => {
    mockedUseAuth.mockReturnValue({
      user: null,
      isLoading: false,
      sessionExpiredNotice: null,
      clearSessionNotice: jest.fn(),
      signIn: jest.fn(),
      signOut: jest.fn(),
      refreshSession: jest.fn(),
    });

    const { getByTestId, findByText } = await render(<LoginScreenView />);

    const passwordInput = getByTestId('login-password-input');
    expect(passwordInput.props.secureTextEntry).toBe(true);

    await fireEvent.press(getByTestId('toggle-password-visibility'));
    expect(getByTestId('login-password-input').props.secureTextEntry).toBe(false);

    await fireEvent.press(getByTestId('login-submit-button'));
    expect(await findByText('Username is required')).toBeTruthy();
    expect(await findByText('Password is required')).toBeTruthy();
  });

  it('displays invalid credential and rate-limit errors clearly', async () => {
    const signInMock = jest
      .fn()
      .mockRejectedValueOnce(
        new ApiClientError('Invalid username or password', { status: 401, code: 'UNAUTHORIZED' })
      )
      .mockRejectedValueOnce(
        new ApiClientError(
          'Too many failed login attempts. Please wait 15 minutes before trying again.',
          { status: 429, code: 'RATE_LIMITED' }
        )
      );

    mockedUseAuth.mockReturnValue({
      user: null,
      isLoading: false,
      sessionExpiredNotice: null,
      clearSessionNotice: jest.fn(),
      signIn: signInMock,
      signOut: jest.fn(),
      refreshSession: jest.fn(),
    });

    const { getByTestId, findByText } = await render(<LoginScreenView />);

    await fireEvent.changeText(getByTestId('login-username-input'), 'owner');
    await fireEvent.changeText(getByTestId('login-password-input'), 'wrongpass');
    await fireEvent.press(getByTestId('login-submit-button'));

    expect(await findByText('Invalid username or password')).toBeTruthy();

    await fireEvent.press(getByTestId('login-submit-button'));
    expect(
      await findByText('Too many failed login attempts. Please wait 15 minutes before trying again.')
    ).toBeTruthy();

    await waitFor(() => {
      expect(signInMock).toHaveBeenCalledTimes(2);
    });
  });
});
