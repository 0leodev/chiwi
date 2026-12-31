import type { ConversionDirection, Locale } from './types.ts';

/**
 * Converts an amount between a foreign currency and VES using the given rate
 * (VES per 1 unit of foreign currency).
 */
export function convertAmount(
  amount: number,
  rate: number,
  direction: ConversionDirection,
): number {
  if (!Number.isFinite(amount) || amount < 0) return 0;
  if (!Number.isFinite(rate) || rate <= 0) return 0;

  return direction === 'foreign-to-ves' ? amount * rate : amount / rate;
}

/**
 * Parses flexible user numeric input supporting both Spanish (1.234,56) and
 * English (1,234.56) decimal/thousands conventions.
 */
export function parseAmountInput(raw: string): number {
  const cleaned = raw.trim().replace(/[^\d.,]/g, '');
  if (!cleaned) return 0;

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');

  const hasComma = lastComma !== -1;
  const hasDot = lastDot !== -1;

  let normalized = cleaned;
  if (hasComma && hasDot) {
    if (lastComma > lastDot) {
      normalized = cleaned.replaceAll('.', '').replace(',', '.');
    } else {
      normalized = cleaned.replaceAll(',', '');
    }
  } else if (hasComma) {
    const parts = cleaned.split(',');
    normalized = parts.length > 2 ? cleaned.replaceAll(',', '') : cleaned.replace(',', '.');
  } else if (hasDot) {
    const parts = cleaned.split('.');
    normalized = parts.length > 2 ? cleaned.replaceAll('.', '') : cleaned;
  }

  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

/**
 * Sanitizes a user-typed value while keeping typing fluid (allows partial decimal input).
 */
export function sanitizeNumericText(raw: string): string {
  return raw.replace(/[^\d.,]/g, '');
}

/**
 * Formats a numeric value according to the active locale for display.
 */
export function formatNumber(
  value: number,
  locale: Locale,
  minimumFractionDigits = 2,
  maximumFractionDigits = 2,
): string {
  if (!Number.isFinite(value)) return '0';
  const intlLocale = locale === 'es' ? 'es-VE' : 'en-US';
  return new Intl.NumberFormat(intlLocale, {
    minimumFractionDigits,
    maximumFractionDigits,
  }).format(value);
}

/**
 * Formats an amount specifically for populating a numeric input field after calculation.
 */
export function formatInputAmount(value: number, locale: Locale, maxDecimals = 2): string {
  if (!Number.isFinite(value) || value === 0) return '';
  const rounded = Number(value.toFixed(maxDecimals));
  if (rounded === 0) {
    // Show extra precision for very small converted values (e.g., 1 Bs. -> 0.0011 USD).
    const intlLocale = locale === 'es' ? 'es-VE' : 'en-US';
    return new Intl.NumberFormat(intlLocale, {
      useGrouping: false,
      minimumFractionDigits: 2,
      maximumFractionDigits: 6,
    }).format(value);
  }
  return formatNumber(rounded, locale, 2, maxDecimals);
}

/**
 * Formats an official BCV rate with clear precision (4 decimals by default).
 */
export function formatRate(rate: number, locale: Locale, decimals = 4): string {
  return formatNumber(rate, locale, 2, decimals);
}

/**
 * Formats an ISO calendar date (YYYY-MM-DD) safely without timezone shift.
 */
export function formatEffectiveDate(isoDate: string, locale: Locale): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month, day));

  const intlLocale = locale === 'es' ? 'es-VE' : 'en-US';
  return new Intl.DateTimeFormat(intlLocale, {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}
