import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_FOREIGN_CURRENCY,
  getCurrencyMeta,
  sortCurrencyCodes,
} from '../src/core/currency/catalog.ts';
import {
  convertAmount,
  formatEffectiveDate,
  formatInputAmount,
  parseAmountInput,
} from '../src/core/currency/converter.ts';
import { MESSAGES } from '../src/core/i18n/messages.ts';
import { parseBcvTodayPayload } from '../src/core/rates/bcv-today.provider.ts';
import type { RateCacheStore, RateProvider } from '../src/core/rates/contracts.ts';
import { parseDolarVzlaPayload } from '../src/core/rates/dolarvzla.provider.ts';
import { ResilientRateService } from '../src/core/rates/resilient-rate.service.ts';
import type { ExchangeRatesSnapshot } from '../src/core/currency/types.ts';

test('default foreign currency is always USD', () => {
  assert.equal(DEFAULT_FOREIGN_CURRENCY, 'USD');
});

test('convertAmount handles bidirectional conversion and invalid inputs', () => {
  assert.equal(convertAmount(10, 950.5, 'foreign-to-ves'), 9505);
  assert.equal(convertAmount(950.5, 950.5, 'ves-to-foreign'), 1);
  assert.equal(convertAmount(-5, 950.5, 'foreign-to-ves'), 0);
  assert.equal(convertAmount(10, 0, 'ves-to-foreign'), 0);
  assert.equal(convertAmount(Number.NaN, 950.5, 'foreign-to-ves'), 0);
});

test('parseAmountInput handles Spanish and English formats', () => {
  assert.equal(parseAmountInput('1.234,56'), 1234.56);
  assert.equal(parseAmountInput('1,234.56'), 1234.56);
  assert.equal(parseAmountInput('12,5'), 12.5);
  assert.equal(parseAmountInput('12.5'), 12.5);
  assert.equal(parseAmountInput('1.000.000'), 1000000);
  assert.equal(parseAmountInput('1,000,000'), 1000000);
  assert.equal(parseAmountInput('  '), 0);
});

test('formatInputAmount preserves precision for very small converted values', () => {
  assert.equal(formatInputAmount(0, 'es'), '');
  const tiny = formatInputAmount(1 / 950.6469, 'en');
  assert.match(tiny, /^0\.00105/);
});

test('formatEffectiveDate avoids UTC timezone rollover', () => {
  assert.equal(formatEffectiveDate('2026-12-30', 'en'), 'Dec 30, 2026');
  assert.match(formatEffectiveDate('2026-12-30', 'es'), /30/);
});

test('catalog sorts known currencies first and supports unknown future codes (OCP)', () => {
  const sorted = sortCurrencyCodes(['RUB', 'CHF', 'USD', 'TRY', 'EUR', 'CNY', 'usd']);
  assert.deepEqual(sorted, ['USD', 'EUR', 'CNY', 'TRY', 'RUB', 'CHF']);

  const unknown = getCurrencyMeta('chf');
  assert.equal(unknown.code, 'CHF');
  assert.equal(unknown.symbol, 'CHF');
  assert.equal(unknown.names.es, 'CHF');
});

test('parseBcvTodayPayload parses all 5 official currencies plus future keys', () => {
  const snapshot = parseBcvTodayPayload({
    USD: 950.6469,
    EUR: 1014.4258,
    CNY: 142.4894,
    TRY: 18.3975,
    RUB: 11.5259,
    CHF: 1080.12,
    effective_date: '2026-12-30',
    updated_at: '2026-12-29T23:00:04+00:00',
  });

  assert.equal(snapshot.source, 'bcv.today');
  assert.equal(snapshot.effectiveDate, '2026-12-30');
  assert.equal(snapshot.isPartial, false);
  assert.equal(Object.keys(snapshot.rates).length, 6);
  assert.equal(snapshot.rates.USD, 950.6469);
  assert.equal(snapshot.rates.CHF, 1080.12);
});

test('parseDolarVzlaPayload prefers entry matching today date', () => {
  const snapshot = parseDolarVzlaPayload(
    {
      current: { date: '2027-01-04', usd: 950.7704, eur: 1009.7181 },
      previous: { date: '2026-12-30', usd: 950.6469, eur: 1014.4258 },
    },
    '2026-12-30',
  );

  assert.equal(snapshot.effectiveDate, '2026-12-30');
  assert.equal(snapshot.rates.USD, 950.6469);
  assert.equal(snapshot.rates.EUR, 1014.4258);
  assert.equal(snapshot.isPartial, true);
});

test('ResilientRateService falls back across providers and cache (LSP + DIP)', async () => {
  const sample: ExchangeRatesSnapshot = {
    rates: { USD: 950.65, EUR: 1014.43 },
    effectiveDate: '2026-12-30',
    updatedAt: '2026-12-30T00:00:00Z',
    source: 'fake-secondary',
  };

  let saved: ExchangeRatesSnapshot | null = null;
  const memoryCache: RateCacheStore = {
    read: () => saved,
    write: (s) => {
      saved = s;
    },
  };

  const failingProvider: RateProvider = {
    id: 'fake-primary',
    fetchRates: async () => {
      throw new Error('network down');
    },
  };

  const backupProvider: RateProvider = {
    id: 'fake-secondary',
    fetchRates: async () => sample,
  };

  const service = new ResilientRateService([failingProvider, backupProvider], memoryCache);
  const live = await service.loadLatest();
  assert.equal(live.source, 'fake-secondary');
  assert.equal(live.isCached, false);
  assert.ok(saved !== null);

  // Now fail all providers and verify cache fallback.
  const offlineService = new ResilientRateService([failingProvider], memoryCache);
  const fromCache = await offlineService.loadLatest();
  assert.equal(fromCache.source, 'fake-secondary');
  assert.equal(fromCache.isCached, true);
});

test('es and en i18n message dictionaries share identical keys', () => {
  const esKeys = Object.keys(MESSAGES.es).sort();
  const enKeys = Object.keys(MESSAGES.en).sort();
  assert.deepEqual(esKeys, enKeys);
});
