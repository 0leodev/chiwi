import type { ExchangeRatesSnapshot } from '../currency/types.ts';
import type { RateCacheStore } from './contracts.ts';

const STORAGE_KEY = 'bcv-converter:rates:v1';

/**
 * Browser localStorage implementation of RateCacheStore.
 * Fails silently when storage is unavailable or quota is exceeded.
 */
export class LocalStorageRateCache implements RateCacheStore {
  private readonly key: string;

  constructor(key: string = STORAGE_KEY) {
    this.key = key;
  }

  read(): ExchangeRatesSnapshot | null {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return null;
      const raw = window.localStorage.getItem(this.key);
      if (!raw) return null;

      const parsed = JSON.parse(raw) as Partial<ExchangeRatesSnapshot>;
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        !parsed.rates ||
        typeof parsed.rates !== 'object' ||
        Object.keys(parsed.rates).length === 0 ||
        typeof parsed.effectiveDate !== 'string' ||
        typeof parsed.updatedAt !== 'string' ||
        typeof parsed.source !== 'string'
      ) {
        return null;
      }

      return {
        rates: parsed.rates,
        effectiveDate: parsed.effectiveDate,
        updatedAt: parsed.updatedAt,
        source: parsed.source,
        isCached: true,
        ...(parsed.isPartial !== undefined ? { isPartial: parsed.isPartial } : {}),
      };
    } catch {
      return null;
    }
  }

  write(snapshot: ExchangeRatesSnapshot): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const serializable: ExchangeRatesSnapshot = {
        rates: snapshot.rates,
        effectiveDate: snapshot.effectiveDate,
        updatedAt: snapshot.updatedAt,
        source: snapshot.source,
        ...(snapshot.isPartial !== undefined ? { isPartial: snapshot.isPartial } : {}),
      };
      window.localStorage.setItem(this.key, JSON.stringify(serializable));
    } catch {
      // Storage may be blocked in private browsing contexts.
    }
  }
}
