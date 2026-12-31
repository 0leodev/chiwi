import type { ExchangeRatesSnapshot } from '../currency/types.ts';
import type { RateCacheStore, RateProvider } from './contracts.ts';

/**
 * Orchestrates multiple RateProvider instances in priority order with an
 * optional RateCacheStore fallback (OCP, LSP, DIP).
 */
export class ResilientRateService {
  private readonly providers: readonly RateProvider[];
  private readonly cache: RateCacheStore | null;
  private readonly timeoutMs: number;

  constructor(
    providers: readonly RateProvider[],
    cache: RateCacheStore | null = null,
    timeoutMs = 7000,
  ) {
    if (providers.length === 0) {
      throw new Error('ResilientRateService requires at least one RateProvider');
    }
    this.providers = providers;
    this.cache = cache;
    this.timeoutMs = timeoutMs;
  }

  /**
   * Returns a cached snapshot immediately when available for fast initial render.
   */
  readCached(): ExchangeRatesSnapshot | null {
    return this.cache ? this.cache.read() : null;
  }

  /**
   * Attempts each provider sequentially until one succeeds; falls back to cache
   * if all providers fail.
   */
  async loadLatest(): Promise<ExchangeRatesSnapshot> {
    const errors: string[] = [];

    for (const provider of this.providers) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const snapshot = await provider.fetchRates(controller.signal);
        this.cache?.write(snapshot);
        return { ...snapshot, isCached: false };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        errors.push(`${provider.id}: ${message}`);
      } finally {
        clearTimeout(timer);
      }
    }

    const cached = this.readCached();
    if (cached) {
      return { ...cached, isCached: true };
    }

    throw new Error(`Unable to fetch BCV rates (${errors.join('; ')})`);
  }
}
