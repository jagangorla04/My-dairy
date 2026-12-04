import { Languages, Lock, Milk, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { ApiClientError } from '../lib/api-client';

export function LoginPage() {
  const { needsInitialSetup, login, setupInitialOwner } = useAuth();
  const { language, t, toggleLanguage } = useLanguage();
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);

    if (needsInitialSetup && password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      if (needsInitialSetup) {
        await setupInitialOwner({ username, fullName, password });
      } else {
        await login({ username, password });
      }
    } catch (error) {
      setErrorMessage(
        error instanceof ApiClientError
          ? error.message
          : 'Unable to sign in. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-dairy-50/60 px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-dairy-100 bg-white p-6 shadow-md sm:p-8">
        <div className="mb-3 flex justify-end">
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={`Switch language to ${t.switchLanguageTo}`}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-dairy-200 bg-dairy-50 px-3 py-1.5 text-xs font-bold text-dairy-900 transition hover:bg-dairy-100"
          >
            <Languages className="h-4 w-4 text-dairy-700" aria-hidden="true" />
            <span>{language === 'en' ? 'తెలుగు / Telugu' : 'English / ఇంగ్లీష్'}</span>
          </button>
        </div>

        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-dairy-700 text-white shadow-xs">
            <Milk className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            {needsInitialSetup ? 'Set Up My Dairy Owner' : t.signInTitle}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            {needsInitialSetup
              ? 'Create the primary Owner account to secure your dairy records.'
              : t.signInSubtitle}
          </p>
          <div className="mt-3">
            <StatusBadge
              tone="success"
              label={needsInitialSetup ? 'First-Time Setup' : 'Protected Workspace'}
              icon={<ShieldCheck className="h-4 w-4 text-dairy-700" aria-hidden="true" />}
            />
          </div>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
          >
            {errorMessage}
          </div>
        ) : null}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
          {needsInitialSetup ? (
            <div>
              <label htmlFor="fullName" className="block text-sm font-semibold text-slate-800">
                Owner Full Name
              </label>
              <input
                id="fullName"
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Rajesh Patel"
                className="mt-1.5 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-dairy-700 focus:outline-none"
              />
            </div>
          ) : null}

          <div>
            <label htmlFor="username" className="block text-sm font-semibold text-slate-800">
              {t.username}
            </label>
            <input
              id="username"
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. owner"
              className="mt-1.5 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-dairy-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-semibold text-slate-800">
              {t.password}
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={needsInitialSetup ? 8 : 1}
              autoComplete={needsInitialSetup ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={needsInitialSetup ? 'At least 8 characters' : 'Enter your password'}
              className="mt-1.5 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-dairy-700 focus:outline-none"
            />
          </div>

          {needsInitialSetup ? (
            <div>
              <label
                htmlFor="confirmPassword"
                className="block text-sm font-semibold text-slate-800"
              >
                Confirm Password
              </label>
              <input
                id="confirmPassword"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="mt-1.5 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-dairy-700 focus:outline-none"
              />
            </div>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-dairy-700 px-5 py-3 text-base font-semibold text-white transition hover:bg-dairy-800 disabled:opacity-60"
          >
            <Lock className="h-5 w-5" aria-hidden="true" />
            <span>
              {submitting
                ? t.signingIn
                : needsInitialSetup
                  ? 'Create Owner Account'
                  : t.signInButton}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
