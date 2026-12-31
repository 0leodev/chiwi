import type { Locale } from '../currency/types.ts';
import { isSupportedLocale } from '../i18n/i18n.ts';
import { DEFAULT_LOCALE } from '../i18n/messages.ts';

const LOCALE_KEY = 'bcv-converter:locale:v1';

/**
 * Contract for persisting user language preference (ISP + DIP).
 * Note: currency selection is intentionally NOT persisted so USD is always default.
 */
export interface LocaleStore {
  read(): Locale;
  write(locale: Locale): void;
}

export class LocalStorageLocaleStore implements LocaleStore {
  read(): Locale {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_LOCALE;
      const saved = window.localStorage.getItem(LOCALE_KEY);
      return isSupportedLocale(saved) ? saved : DEFAULT_LOCALE;
    } catch {
      return DEFAULT_LOCALE;
    }
  }

  write(locale: Locale): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.setItem(LOCALE_KEY, locale);
    } catch {
      // Ignore storage failures in restricted contexts.
    }
  }
}
