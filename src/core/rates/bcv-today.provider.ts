import type { ExchangeRatesSnapshot } from '../currency/types.ts';
import type { RateProvider } from './contracts.ts';

interface BcvTodayPayload {
  effective_date?: unknown;
  date?: unknown;
  updated_at?: unknown;
  [currency: string]: unknown;
}

const RESERVED_KEYS = new Set(['effective_date', 'date', 'updated_at']);

export const BCV_TODAY_ENDPOINT = 'https://bcv.today/api/v1/rate.json';

/**
 * Primary rate provider backed by bcv.today, which mirrors all 5 official
 * BCV currencies (USD, EUR, CNY, TRY, RUB) and any newly added currency key.
 */
export class BcvTodayProvider implements RateProvider {
  readonly id = 'bcv.today';
  private readonly endpoint: string;

  constructor(endpoint: string = BCV_TODAY_ENDPOINT) {
    this.endpoint = endpoint;
  }

  async fetchRates(signal?: AbortSignal): Promise<ExchangeRatesSnapshot> {
    const response = await fetch(this.endpoint, {
      ...(signal ? { signal } : {}),
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      throw new Error(`bcv.today responded with HTTP ${response.status}`);
    }

    const payload = (await response.json()) as BcvTodayPayload;
    return parseBcvTodayPayload(payload, this.id);
  }
}

export function parseBcvTodayPayload(
  payload: BcvTodayPayload,
  source = 'bcv.today',
): ExchangeRatesSnapshot {
  const rates: Record<string, number> = {};

  for (const [key, value] of Object.entries(payload)) {
    if (RESERVED_KEYS.has(key)) continue;
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      rates[key.toUpperCase()] = value;
    }
  }

  if (Object.keys(rates).length === 0) {
    throw new Error('bcv.today returned no valid currency rates');
  }

  const effectiveDate =
    typeof payload.effective_date === 'string' && payload.effective_date
      ? payload.effective_date
      : typeof payload.date === 'string' && payload.date
        ? payload.date
        : new Date().toISOString().slice(0, 10);

  const updatedAt =
    typeof payload.updated_at === 'string' && payload.updated_at
      ? payload.updated_at
      : new Date().toISOString();

  return {
    rates,
    effectiveDate,
    updatedAt,
    source,
    isPartial: false,
  };
}
