import type { CurrencyCode, CurrencyMeta } from './types.ts';

export const DEFAULT_FOREIGN_CURRENCY: CurrencyCode = 'USD';

export const VES_META: CurrencyMeta = {
  code: 'VES',
  symbol: 'Bs.',
  flag: 'VE',
  names: {
    es: 'Bolívar venezolano',
    en: 'Venezuelan Bolívar',
  },
  shortNames: {
    es: 'Bolívares',
    en: 'Bolívars',
  },
  decimals: 2,
  order: 0,
};

const KNOWN_CURRENCIES: Readonly<Record<CurrencyCode, CurrencyMeta>> = {
  USD: {
    code: 'USD',
    symbol: '$',
    flag: 'US',
    names: {
      es: 'Dólar estadounidense',
      en: 'US Dollar',
    },
    shortNames: {
      es: 'Dólares',
      en: 'Dollars',
    },
    decimals: 2,
    order: 1,
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    flag: 'EU',
    names: {
      es: 'Euro',
      en: 'Euro',
    },
    shortNames: {
      es: 'Euros',
      en: 'Euros',
    },
    decimals: 2,
    order: 2,
  },
  CNY: {
    code: 'CNY',
    symbol: '¥',
    flag: 'CN',
    names: {
      es: 'Yuan chino',
      en: 'Chinese Yuan',
    },
    shortNames: {
      es: 'Yuanes',
      en: 'Yuan',
    },
    decimals: 2,
    order: 3,
  },
  TRY: {
    code: 'TRY',
    symbol: '₺',
    flag: 'TR',
    names: {
      es: 'Lira turca',
      en: 'Turkish Lira',
    },
    shortNames: {
      es: 'Liras',
      en: 'Lira',
    },
    decimals: 2,
    order: 4,
  },
  RUB: {
    code: 'RUB',
    symbol: '₽',
    flag: 'RU',
    names: {
      es: 'Rublo ruso',
      en: 'Russian Ruble',
    },
    shortNames: {
      es: 'Rublos',
      en: 'Rubles',
    },
    decimals: 2,
    order: 5,
  },
};

/**
 * Resolves metadata for any currency code. Unknown future BCV codes are
 * supported gracefully without modifying existing code (Open/Closed Principle).
 */
export function getCurrencyMeta(code: CurrencyCode): CurrencyMeta {
  const normalized = code.toUpperCase();
  if (normalized === 'VES') return VES_META;

  const known = KNOWN_CURRENCIES[normalized];
  if (known) return known;

  return {
    code: normalized,
    symbol: normalized,
    flag: normalized.slice(0, 2),
    names: {
      es: normalized,
      en: normalized,
    },
    shortNames: {
      es: normalized,
      en: normalized,
    },
    decimals: 2,
    order: 99,
  };
}

/**
 * Returns currency codes ordered by catalog priority, then alphabetically.
 */
export function sortCurrencyCodes(codes: readonly CurrencyCode[]): CurrencyCode[] {
  return [...new Set(codes.map((c) => c.toUpperCase()))].sort((a, b) => {
    const orderDiff = getCurrencyMeta(a).order - getCurrencyMeta(b).order;
    return orderDiff !== 0 ? orderDiff : a.localeCompare(b);
  });
}

/**
 * Maps ISO-like currency badge codes to crisp Unicode flag emojis.
 */
export function getCurrencyFlagEmoji(code: CurrencyCode): string {
  const flagCode = getCurrencyMeta(code).flag;
  if (!/^[A-Z]{2}$/.test(flagCode)) return '💱';
  const offset = 127397;
  return String.fromCodePoint(
    flagCode.charCodeAt(0) + offset,
    flagCode.charCodeAt(1) + offset,
  );
}
