import React, { createContext, useCallback, useContext, useState } from 'react';
import { getTranslations, type AppLanguage, type DairyTranslations } from '../lib/i18n';

const LANG_STORAGE_KEY = 'my_dairy_ui_lang';

interface LanguageContextValue {
  language: AppLanguage;
  t: DairyTranslations;
  setLanguage: (lang: AppLanguage) => void;
  toggleLanguage: () => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function readInitialLanguage(): AppLanguage {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    return saved === 'te' ? 'te' : 'en';
  } catch {
    return 'en';
  }
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(() => readInitialLanguage());

  const setLanguage = useCallback((lang: AppLanguage) => {
    setLanguageState(lang);
    try {
      if (lang === 'en') {
        localStorage.removeItem(LANG_STORAGE_KEY);
      } else {
        localStorage.setItem(LANG_STORAGE_KEY, lang);
      }
    } catch {
      // Ignore storage failures in restricted contexts
    }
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
