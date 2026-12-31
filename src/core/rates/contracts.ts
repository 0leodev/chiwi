import type { ExchangeRatesSnapshot } from '../currency/types.ts';

/**
 * Contract for fetching official BCV exchange rates (ISP + DIP).
 */
export interface RateProvider {
  readonly id: string;
  fetchRates(signal?: AbortSignal): Promise<ExchangeRatesSnapshot>;
}

/**
 * Contract for persisting the latest valid exchange-rate snapshot (ISP + DIP).
 */
export interface RateCacheStore {
  read(): ExchangeRatesSnapshot | null;
  write(snapshot: ExchangeRatesSnapshot): void;
}
