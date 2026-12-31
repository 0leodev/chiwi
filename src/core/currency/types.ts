export type Locale = 'es' | 'en';

export type BaseCurrencyCode = 'VES';

/**
 * Currency code returned by the BCV (USD, EUR, CNY, TRY, RUB, or any future code).
 */
export type CurrencyCode = string;

export type ConversionDirection = 'foreign-to-ves' | 'ves-to-foreign';

export interface LocalizedText {
  readonly es: string;
  readonly en: string;
}

export interface CurrencyMeta {
  readonly code: CurrencyCode;
  readonly symbol: string;
  readonly flag: string;
  readonly names: LocalizedText;
  readonly shortNames: LocalizedText;
  readonly decimals: number;
  readonly order: number;
}

export interface ExchangeRatesSnapshot {
  /** Rate in VES per 1 unit of foreign currency. */
  readonly rates: Readonly<Record<CurrencyCode, number>>;
  /** Effective date reported by the BCV (YYYY-MM-DD). */
  readonly effectiveDate: string;
  /** Timestamp of when the upstream source refreshed the rate (ISO-8601). */
  readonly updatedAt: string;
  /** Provider identifier that produced this snapshot. */
  readonly source: string;
  /** True when served from local fallback cache after network errors. */
  readonly isCached?: boolean;
  /** True when snapshot only includes a partial set of currencies (e.g. USD/EUR). */
  readonly isPartial?: boolean;
}
