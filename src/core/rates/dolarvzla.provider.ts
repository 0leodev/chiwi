import type { ExchangeRatesSnapshot } from '../currency/types.ts';
import type { RateProvider } from './contracts.ts';

interface DolarVzlaEntry {
  date?: unknown;
  usd?: unknown;
  eur?: unknown;
}

interface DolarVzlaPayload {
  current?: DolarVzlaEntry;
  previous?: DolarVzlaEntry;
}

export const DOLARVZLA_ENDPOINT = 'https://rates.dolarvzla.com/bcv/current.json';

/**
 * Fallback rate provider backed by rates.dolarvzla.com.
 * Provides USD and EUR and returns the latest published BCV entry (BCV
 * publishes rates with a future effective date, so the newest dated entry is
 * the latest publication even when its date is after today).
 */
export class DolarVzlaProvider implements RateProvider {
  readonly id = 'rates.dolarvzla.com';
  private readonly endpoint: string;

  constructor(endpoint: string = DOLARVZLA_ENDPOINT) {
    this.endpoint = endpoint;
  }

  async fetchRates(signal?: AbortSignal): Promise<ExchangeRatesSnapshot> {
    const response = await fetch(this.endpoint, {
      ...(signal ? { signal } : {}),
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      throw new Error(`dolarvzla responded with HTTP ${response.status}`);
    }

    const payload = (await response.json()) as DolarVzlaPayload;
    return parseDolarVzlaPayload(payload, new Date().toISOString().slice(0, 10), this.id);
  }
}

export function parseDolarVzlaPayload(
  payload: DolarVzlaPayload,
  todayIso: string,
  source = 'rates.dolarvzla.com',
): ExchangeRatesSnapshot {
  const current = payload.current;
  const previous = payload.previous;
  const currentDate = typeof current?.date === 'string' ? current.date : '';
  const previousDate = typeof previous?.date === 'string' ? previous.date : '';
  const candidate =
    current && previous
      ? currentDate >= previousDate
        ? current
        : previous
      : current ?? previous;

  if (!candidate) {
    throw new Error('dolarvzla returned no rate entries');
  }

  const rates: Record<string, number> = {};
  if (typeof candidate.usd === 'number' && Number.isFinite(candidate.usd) && candidate.usd > 0) {
    rates.USD = candidate.usd;
  }
  if (typeof candidate.eur === 'number' && Number.isFinite(candidate.eur) && candidate.eur > 0) {
    rates.EUR = candidate.eur;
  }

  if (Object.keys(rates).length === 0) {
    throw new Error('dolarvzla returned no valid currency rates');
  }

  const effectiveDate =
    typeof candidate.date === 'string' && candidate.date ? candidate.date : todayIso;

  return {
    rates,
    effectiveDate,
    updatedAt: new Date().toISOString(),
    source,
    isPartial: true,
  };
}
