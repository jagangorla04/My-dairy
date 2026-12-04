import { Download, Languages, LogOut, Menu, RefreshCw, Wifi, WifiOff, X } from 'lucide-react';
import { useState } from 'react';
import { APP_CONFIG } from '../../config/app-config';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useNetworkStatus, usePwaInstallPrompt, useServiceWorkerUpdate } from '../../lib/pwa';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { StatusBadge } from '../ui/StatusBadge';

interface HeaderProps {
  isMobileMenuOpen: boolean;
  onToggleMobileMenu: () => void;
}

export function Header({ isMobileMenuOpen, onToggleMobileMenu }: HeaderProps) {
  const { user, logout } = useAuth();
  const { language, t, toggleLanguage } = useLanguage();
  const isOnline = useNetworkStatus();
  const { canInstall, promptInstall } = usePwaInstallPrompt();
  const { updateAvailable, applyUpdate } = useServiceWorkerUpdate();
  const [confirmLogout, setConfirmLogout] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-dairy-100 bg-white/95 pt-safe backdrop-blur-xs">
      <div className="flex min-h-16 items-center justify-between gap-2 px-2.5 py-2 sm:px-6 lg:h-20 lg:px-8">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onToggleMobileMenu}
            aria-expanded={isMobileMenuOpen}
            aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-dairy-200 bg-white text-dairy-900 transition hover:bg-dairy-50 lg:hidden"
          >
            {isMobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>

          <div className="flex min-w-0 items-center gap-2 lg:hidden">
            <img
              src="/icons/icon-192.png"
              alt="My Dairy logo"
              className="hidden h-9 w-9 shrink-0 rounded-xl object-cover min-[360px]:block"
            />
            <div className="min-w-0">
              <span className="block whitespace-nowrap text-[15px] font-bold leading-tight text-dairy-900 sm:text-base">
                {t.appTitle}
              </span>
              <span className="block truncate text-[11px] capitalize leading-tight text-slate-500">
                {user ? `${user.fullName} · ${user.role}` : 'Dairy Operations'}
              </span>
            </div>
          </div>

          <div className="hidden lg:block">
            <p className="text-sm font-medium text-slate-600">
              {user ? (
                <>
                  Signed in as <span className="font-semibold text-slate-900">{user.fullName}</span>{' '}
                  <span className="rounded-full bg-dairy-100 px-2 py-0.5 text-xs font-semibold capitalize text-dairy-900">
                    {user.role}
                  </span>
                </>
              ) : (
                `Cash Billing (${APP_CONFIG.currencySymbol})`
              )}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={`Switch language to ${t.switchLanguageTo}`}
            className="inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border border-dairy-200 bg-dairy-50 px-2.5 text-xs font-bold text-dairy-900 transition hover:bg-dairy-100 sm:px-3.5 sm:text-sm"
          >
            <Languages className="h-4 w-4 shrink-0 text-dairy-700" aria-hidden="true" />
            <span>{language === 'en' ? 'తెలుగు' : 'EN'}</span>
          </button>

          {canInstall ? (
            <button
              type="button"
              onClick={() => void promptInstall()}
              aria-label="Install App"
              className="inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl bg-dairy-700 px-2.5 text-xs font-semibold text-white transition hover:bg-dairy-800 sm:px-4 sm:text-sm"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Install</span>
            </button>
          ) : null}

          <StatusBadge
            compact
            tone={isOnline ? 'success' : 'warning'}
            label={isOnline ? 'Online' : 'Offline'}
            icon={
              isOnline ? (
                <Wifi className="h-3.5 w-3.5 shrink-0 text-dairy-700" aria-hidden="true" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
              )
            }
          />

          {user ? (
            <button
              type="button"
              onClick={() => setConfirmLogout(true)}
              aria-label="Sign out"
              className="inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 sm:px-3.5"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{t.signOut}</span>
            </button>
          ) : null}
        </div>
      </div>

      {updateAvailable ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 border-t border-dairy-200 bg-dairy-50 px-3 py-2 text-xs font-medium text-dairy-900 sm:px-6 sm:text-sm"
        >
          <span>A new version of My Dairy is ready.</span>
          <button
            type="button"
            onClick={applyUpdate}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-dairy-700 px-3 py-1 text-xs font-semibold text-white hover:bg-dairy-800"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Update Now</span>
          </button>
        </div>
      ) : null}

      {!isOnline ? (
        <div
          role="status"
          className="border-t border-amber-200 bg-amber-50 px-3 py-2 text-center text-xs font-medium text-amber-900 sm:px-6 sm:text-sm"
        >
          {t.offlineBanner}
        </div>
      ) : null}

      <ConfirmDialog
        isOpen={confirmLogout}
        title={t.confirmSignOut}
        description="Your active session will be closed and unsaved form entries will be cleared."
        confirmLabel={t.signOut}
        cancelLabel={t.cancel}
        onCancel={() => setConfirmLogout(false)}
        onConfirm={() => {
          setConfirmLogout(false);
          void logout();
        }}
      />
    </header>
  );
}
