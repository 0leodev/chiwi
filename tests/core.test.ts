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
  formatNumber,
  parseAmountInput,
} from '../src/core/currency/converter.ts';
import { MESSAGES } from '../src/core/i18n/messages.ts';
import { parseBcvTodayPayload } from '../src/core/rates/bcv-today.provider.ts';
import { parseOfficialRatesPayload } from '../src/core/rates/bcv-official.provider.ts';
import { parseBcvHtml } from '../api/rates.js';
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

test('formatNumber uses Spanish separators for both es and en', () => {
  assert.equal(formatNumber(1234.56, 'es'), '1.234,56');
  assert.equal(formatNumber(1234.56, 'en'), '1.234,56');
  assert.equal(MESSAGES.en.amountPlaceholder, '0,00');
});

test('formatInputAmount preserves precision for very small converted values', () => {
  assert.equal(formatInputAmount(0, 'es'), '');
  const tiny = formatInputAmount(1 / 950.6469, 'en');
  assert.match(tiny, /^0,00105/);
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

test('parseDolarVzlaPayload picks the latest published entry even with a future effective date', () => {
  const snapshot = parseDolarVzlaPayload(
    {
      current: { date: '2027-01-04', usd: 950.7704, eur: 1009.7181 },
      previous: { date: '2026-12-30', usd: 950.6469, eur: 1014.4258 },
    },
    '2026-12-30',
  );

  assert.equal(snapshot.effectiveDate, '2027-01-04');
  assert.equal(snapshot.rates.USD, 950.7704);
  assert.equal(snapshot.rates.EUR, 1009.7181);
  assert.equal(snapshot.isPartial, true);
});

test('parseOfficialRatesPayload parses the official proxy snapshot', () => {
  const snapshot = parseOfficialRatesPayload({
    rates: { USD: 950.7704, EUR: 1009.7181648, CNY: 142.7218878, TRY: 18.39094707, RUB: 11.40422694 },
    effectiveDate: '2027-01-04',
    updatedAt: '2026-12-31T00:16:23.000Z',
    source: 'bcv.org.ve',
    isPartial: false,
  });

  assert.equal(snapshot.source, 'bcv.org.ve');
  assert.equal(snapshot.effectiveDate, '2027-01-04');
  assert.equal(snapshot.rates.USD, 950.7704);
  assert.equal(Object.keys(snapshot.rates).length, 5);
  assert.equal(snapshot.isPartial, false);
});

test('parseBcvHtml extracts official BCV currencies and Fecha Valor', () => {
  const html = `
    <div id="euro"><div><strong class="strong-tb">1.009,71816480</strong></div></div>
    <div id="dolar"><div><strong class="strong-tb">950,77040000</strong></div></div>
    <div id="yuan"><div><strong class="strong-tb">142,72188780</strong></div></div>
    <div id="lira"><div><strong class="strong-tb">18,39094707</strong></div></div>
    <div id="rublo"><div><strong class="strong-tb">11,40422694</strong></div></div>
    <span content="2027-01-04T00:00:00-04:00" class="date-display-single">Lunes</span>
  `;
  const snapshot = parseBcvHtml(html, new Date('2026-12-31T00:00:00Z'));

  assert.equal(snapshot.source, 'bcv.org.ve');
  assert.equal(snapshot.effectiveDate, '2027-01-04');
  assert.equal(snapshot.rates.USD, 950.7704);
  assert.equal(snapshot.rates.EUR, 1009.7181648);
  assert.equal(snapshot.rates.CNY, 142.7218878);
  assert.equal(snapshot.rates.TRY, 18.39094707);
  assert.equal(snapshot.rates.RUB, 11.40422694);
  assert.equal(snapshot.isPartial, false);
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
