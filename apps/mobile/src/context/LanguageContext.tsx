import * as SecureStore from 'expo-secure-store';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getTranslations, type AppLanguage, type MobileTranslations } from '../lib/i18n';

const LANG_STORE_KEY = 'my_dairy_ui_lang_v1';

interface LanguageContextValue {
  language: AppLanguage;
  t: MobileTranslations;
  setLanguage: (lang: AppLanguage) => void;
  toggleLanguage: () => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>('en');

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const stored = await SecureStore.getItemAsync(LANG_STORE_KEY);
        if (active && stored === 'te') {
          setLanguageState('te');
        }
      } catch {
        // Ignore storage read failures in headless/test runtimes
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback((lang: AppLanguage) => {
    setLanguageState(lang);
    void (async () => {
      try {
        if (lang === 'en') {
          await SecureStore.deleteItemAsync(LANG_STORE_KEY);
        } else {
          await SecureStore.setItemAsync(LANG_STORE_KEY, lang);
        }
      } catch {
        // Ignore storage write failures
      }
    })();
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguage(language === 'en' ? 'te' : 'en');
  }, [language, setLanguage]);

  return (
    <LanguageContext.Provider
      value={{
        language,
        t: getTranslations(language),
        setLanguage,
        toggleLanguage,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      language: 'en',
      t: getTranslations('en'),
      setLanguage: () => {},
      toggleLanguage: () => {},
    };
  }
  return ctx;
}
