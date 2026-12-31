import type { Locale } from '../currency/types.ts';
import { DEFAULT_LOCALE, MESSAGES, type Messages } from './messages.ts';

/**
 * Minimal read-only translation contract (ISP).
 */
export interface Translator {
  readonly locale: Locale;
  t<K extends keyof Messages>(key: K): Messages[K];
  setLocale(locale: Locale): void;
}

export class I18nService implements Translator {
  private currentLocale: Locale;

  constructor(initialLocale: Locale = DEFAULT_LOCALE) {
    this.currentLocale = initialLocale;
  }

  get locale(): Locale {
    return this.currentLocale;
  }

  setLocale(locale: Locale): void {
    this.currentLocale = locale;
  }

  t<K extends keyof Messages>(key: K): Messages[K] {
    return MESSAGES[this.currentLocale][key];
  }
}

export function isSupportedLocale(value: unknown): value is Locale {
  return value === 'es' || value === 'en';
}
