import type { ExchangeRatesSnapshot } from '../currency/types.ts';
import type { RateProvider } from './contracts.ts';

interface OfficialSnapshotPayload {
  rates?: unknown;
  effectiveDate?: unknown;
  updatedAt?: unknown;
  source?: unknown;
  isPartial?: unknown;
}

export const OFFICIAL_RATES_ENDPOINT = '/api/rates';

/**
 * Primary rate provider backed by the same-origin proxy in `api/rates.js`,
 * which scrapes the official BCV page (bcv.org.ve) server-side (the official
 * site does not allow browser CORS and serves an incomplete TLS chain).
 */
export class OfficialBcvProvider implements RateProvider {
  readonly id = 'bcv.org.ve';
  private readonly endpoint: string;

  constructor(endpoint: string = OFFICIAL_RATES_ENDPOINT) {
    this.endpoint = endpoint;
  }

  async fetchRates(signal?: AbortSignal): Promise<ExchangeRatesSnapshot> {
    const response = await fetch(this.endpoint, {
      ...(signal ? { signal } : {}),
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      throw new Error(`official BCV proxy responded with HTTP ${response.status}`);
    }

    const payload = (await response.json()) as OfficialSnapshotPayload;
    return parseOfficialRatesPayload(payload, this.id);
  }
}

export function parseOfficialRatesPayload(
  payload: OfficialSnapshotPayload,
  source = 'bcv.org.ve',
): ExchangeRatesSnapshot {
  const rates: Record<string, number> = {};

  if (payload && typeof payload.rates === 'object' && payload.rates !== null) {
    for (const [code, value] of Object.entries(payload.rates as Record<string, unknown>)) {
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
        rates[code.toUpperCase()] = value;
      }
    }
  }

  if (Object.keys(rates).length === 0) {
    throw new Error('official BCV proxy returned no valid currency rates');
  }

  const effectiveDate =
    typeof payload.effectiveDate === 'string' && payload.effectiveDate
      ? payload.effectiveDate
      : new Date().toISOString().slice(0, 10);
  const updatedAt =
    typeof payload.updatedAt === 'string' && payload.updatedAt
      ? payload.updatedAt
      : new Date().toISOString();

  return {
    rates,
    effectiveDate,
    updatedAt,
    source,
    isPartial: payload.isPartial === true,
  };
}
