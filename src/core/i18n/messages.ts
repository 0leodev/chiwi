import type { Locale } from '../currency/types.ts';

export interface Messages {
  readonly pageTitle: string;
  readonly pageDescription: string;
  readonly appTitle: string;
  readonly appSubtitle: string;
  readonly currencySelectorLabel: string;
  readonly amountPlaceholder: string;
  readonly swapAriaLabel: string;
  readonly clearAriaLabel: string;
  readonly copyAmountAriaLabel: string;
  readonly quickAmountsLabel: string;
  readonly copyRateAriaLabel: string;
  readonly refreshAriaLabel: string;
  readonly languageAriaLabel: string;
  readonly copiedToast: string;
  readonly rateCopiedToast: string;
  readonly statusLoading: string;
  readonly statusLive: string;
  readonly statusCached: string;
  readonly statusError: string;
  readonly retryButton: string;
  readonly effectiveDateLabel: string;
  readonly officialRateLabel: string;
  readonly allRatesTitle: string;
  readonly partialSourceNote: string;
  readonly footerSourceLabel: string;
  readonly footerNote: string;
  readonly directionForeignToVes: string;
  readonly directionVesToForeign: string;
  readonly youSend: string;
  readonly youReceive: string;
}

const ES_MESSAGES: Messages = {
  pageTitle: 'Chiwi',
  pageDescription:
    'Convierte bolívares a dólares, euros, yuanes, liras y rublos con la tasa oficial del día del Banco Central de Venezuela.',
  appTitle: 'Chiwi',
  appSubtitle: 'Conversor oficial',
  currencySelectorLabel: 'Seleccionar divisa',
  amountPlaceholder: '0,00',
  swapAriaLabel: 'Invertir dirección de conversión',
  clearAriaLabel: 'Limpiar monto',
  copyAmountAriaLabel: 'Copiar monto',
  quickAmountsLabel: 'Montos rápidos',
  copyRateAriaLabel: 'Copiar tasa',
  refreshAriaLabel: 'Actualizar tasas del BCV',
  languageAriaLabel: 'Cambiar idioma',
  copiedToast: 'Monto copiado',
  rateCopiedToast: 'Tasa copiada',
  statusLoading: 'Actualizando tasas…',
  statusLive: 'Tasa del día',
  statusCached: 'Sin conexión · última tasa guardada',
  statusError: 'No se pudo obtener la tasa del BCV',
  retryButton: 'Reintentar',
  effectiveDateLabel: 'Fecha valor',
  officialRateLabel: 'Tasa oficial BCV',
  allRatesTitle: 'Todas las tasas BCV',
  partialSourceNote: 'Respaldo activo: mostrando USD y EUR',
  footerSourceLabel: 'Fuente',
  footerNote: 'Referencia oficial del Banco Central de Venezuela.',
  directionForeignToVes: 'A bolívares',
  directionVesToForeign: 'Desde bolívares',
  youSend: 'Conviertes',
  youReceive: 'Obtienes',
};

const EN_MESSAGES: Messages = {
  pageTitle: 'Chiwi',
  pageDescription:
    'Convert Venezuelan bolívars to USD, EUR, CNY, TRY, and RUB using today’s official Central Bank of Venezuela exchange rate.',
  appTitle: 'Chiwi',
  appSubtitle: 'Official converter',
  currencySelectorLabel: 'Select currency',
  amountPlaceholder: '0,00',
  swapAriaLabel: 'Swap conversion direction',
  clearAriaLabel: 'Clear amount',
  copyAmountAriaLabel: 'Copy amount',
  quickAmountsLabel: 'Quick amounts',
  copyRateAriaLabel: 'Copy rate',
  refreshAriaLabel: 'Refresh BCV rates',
  languageAriaLabel: 'Switch language',
  copiedToast: 'Amount copied',
  rateCopiedToast: 'Rate copied',
  statusLoading: 'Updating rates…',
  statusLive: 'Today’s rate',
  statusCached: 'Offline · last saved rate',
  statusError: 'Could not load BCV rates',
  retryButton: 'Retry',
  effectiveDateLabel: 'Value date',
  officialRateLabel: 'Official BCV rate',
  allRatesTitle: 'All BCV rates',
  partialSourceNote: 'Fallback active: showing USD and EUR',
  footerSourceLabel: 'Source',
  footerNote: 'Official reference from the Central Bank of Venezuela.',
  directionForeignToVes: 'To bolívars',
  directionVesToForeign: 'From bolívars',
  youSend: 'You convert',
  youReceive: 'You get',
};

export const MESSAGES: Readonly<Record<Locale, Messages>> = {
  es: ES_MESSAGES,
  en: EN_MESSAGES,
};

export const DEFAULT_LOCALE: Locale = 'es';
