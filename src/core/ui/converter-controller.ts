import {
  DEFAULT_FOREIGN_CURRENCY,
  VES_META,
  getCurrencyFlagEmoji,
  getCurrencyMeta,
  sortCurrencyCodes,
} from '../currency/catalog.ts';
import {
  convertAmount,
  formatEffectiveDate,
  formatInputAmount,
  formatRate,
  parseAmountInput,
  sanitizeNumericText,
} from '../currency/converter.ts';
import type {
  ConversionDirection,
  CurrencyCode,
  ExchangeRatesSnapshot,
  Locale,
} from '../currency/types.ts';
import type { Translator } from '../i18n/i18n.ts';
import type { LocaleStore } from '../preferences/locale-store.ts';
import type { ResilientRateService } from '../rates/resilient-rate.service.ts';

export interface ConverterDependencies {
  readonly rateService: ResilientRateService;
  readonly translator: Translator;
  readonly localeStore: LocaleStore;
}

type ActiveSlot = 'top' | 'bottom';
type RateStatus = 'loading' | 'live' | 'cached' | 'error';

interface DomRefs {
  root: HTMLElement;
  appTitle: HTMLElement;
  langButtons: NodeListOf<HTMLButtonElement>;
  langToggle: HTMLElement;
  statusDot: HTMLElement;
  effectiveDateValue: HTMLElement;
  refreshBtn: HTMLButtonElement;
  dropdown: HTMLElement;
  dropdownTrigger: HTMLButtonElement;
  dropdownFlag: HTMLElement;
  dropdownCode: HTMLElement;
  dropdownName: HTMLElement;
  dropdownMenu: HTMLElement;
  vesBadge: HTMLElement;
  vesLabel: HTMLElement;
  topBoxTop: HTMLElement;
  topSymbol: HTMLElement;
  topInput: HTMLInputElement;
  topBox: HTMLElement;
  quickAmounts: HTMLElement;
  quickAmountButtons: NodeListOf<HTMLButtonElement>;
  clearBtn: HTMLButtonElement;
  topCopyBtn: HTMLButtonElement;
  swapBtn: HTMLButtonElement;
  bottomBoxTop: HTMLElement;
  bottomSymbol: HTMLElement;
  bottomInput: HTMLInputElement;
  bottomBox: HTMLElement;
  bottomCopyBtn: HTMLButtonElement;
  rateValueBtn: HTMLButtonElement;
  rateValueText: HTMLElement;
  errorBanner: HTMLElement;
  errorText: HTMLElement;
  retryBtn: HTMLButtonElement;
  footerSourceName: HTMLElement;
  toast: HTMLElement;
}

/**
 * Coordinates UI state, user interactions, micro-animations, and domain services.
 * All business math and network resilience stay delegated to injected core modules.
 */
export class ConverterController {
  private readonly rateService: ResilientRateService;
  private readonly translator: Translator;
  private readonly localeStore: LocaleStore;
  private readonly dom: DomRefs;

  private snapshot: ExchangeRatesSnapshot | null = null;
  private status: RateStatus = 'loading';
  private foreignCurrency: CurrencyCode = DEFAULT_FOREIGN_CURRENCY;
  private direction: ConversionDirection = 'foreign-to-ves';
  private activeSlot: ActiveSlot = 'top';
  private swapTurns = 0;
  private isDropdownOpen = false;
  private toastTimer: number | null = null;
  private copyResetTimers: Record<ActiveSlot, number | null> = { top: null, bottom: null };
  private isRefreshing = false;

  constructor(root: HTMLElement, deps: ConverterDependencies) {
    this.rateService = deps.rateService;
    this.translator = deps.translator;
    this.localeStore = deps.localeStore;
    this.dom = queryDom(root);
  }

  init(): void {
    const initialLocale = this.localeStore.read();
    this.translator.setLocale(initialLocale);

    this.bindEvents();
    this.applyTranslations();
    this.renderDropdownTrigger();
    this.renderSlotHeaders();
    this.renderStatus();
    this.updateClearButton();

    const cached = this.rateService.readCached();
    if (cached) {
      this.snapshot = cached;
      this.status = 'cached';
      this.ensureValidForeignCurrency();
      this.renderDropdownTrigger();
      this.renderDropdownMenu();
      this.renderRateLine();
      this.renderStatus();
    }

    void this.refreshRates();
  }

  private bindEvents(): void {
    this.dom.langButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLocale = btn.dataset.lang as Locale | undefined;
        if (!nextLocale || nextLocale === this.translator.locale) return;
        this.switchLocale(nextLocale);
      });
    });

    this.dom.dropdownTrigger.addEventListener('click', () => {
      this.toggleDropdown();
    });

    this.dom.dropdownTrigger.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
        if (!this.isDropdownOpen) {
          event.preventDefault();
          this.setDropdownOpen(true);
          this.focusMenuOption(this.foreignCurrency);
        }
      } else if (event.key === 'Escape' && this.isDropdownOpen) {
        event.preventDefault();
        this.setDropdownOpen(false);
      }
    });

    this.dom.dropdownMenu.addEventListener('keydown', (event) => {
      const options = Array.from(
        this.dom.dropdownMenu.querySelectorAll<HTMLButtonElement>('[role="option"]'),
      );
      if (options.length === 0) return;

      const currentIndex = options.indexOf(document.activeElement as HTMLButtonElement);
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        options[(currentIndex + 1) % options.length]?.focus();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        options[(currentIndex - 1 + options.length) % options.length]?.focus();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        this.setDropdownOpen(false);
        this.dom.dropdownTrigger.focus();
      }
    });

    document.addEventListener('click', (event) => {
      if (!this.isDropdownOpen) return;
      const target = event.target as Node | null;
      if (target && !this.dom.dropdown.contains(target)) {
        this.setDropdownOpen(false);
      }
    });

    this.dom.swapBtn.addEventListener('click', () => {
      this.swapDirection();
    });

    this.dom.refreshBtn.addEventListener('click', () => {
      void this.refreshRates();
    });

    this.dom.retryBtn.addEventListener('click', () => {
      void this.refreshRates();
    });

    this.dom.clearBtn.addEventListener('click', () => {
      this.dom.topInput.value = '';
      this.dom.bottomInput.value = '';
      this.activeSlot = 'top';
      this.updateClearButton();
      this.setQuickAmountsHidden(false);
      this.dom.topInput.focus();
    });

    this.dom.quickAmountButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const amount = Number(btn.dataset.quickAmount);
        if (!Number.isFinite(amount) || amount <= 0) return;
        this.dom.topInput.value = String(amount);
        this.activeSlot = 'top';
        this.recalculate('top');
        this.updateClearButton();
        this.setQuickAmountsHidden(true);
        this.dom.topInput.focus();
      });
    });

    this.dom.topInput.addEventListener('input', () => {
      this.handleInput('top');
    });

    this.dom.bottomInput.addEventListener('input', () => {
      this.handleInput('bottom');
    });

    this.dom.topInput.addEventListener('focus', () => {
      this.dom.topBox.classList.add('is-focused');
    });
    this.dom.topInput.addEventListener('blur', () => {
      this.dom.topBox.classList.remove('is-focused');
    });

    this.dom.bottomInput.addEventListener('focus', () => {
      this.dom.bottomBox.classList.add('is-focused');
    });
    this.dom.bottomInput.addEventListener('blur', () => {
      this.dom.bottomBox.classList.remove('is-focused');
    });

    this.dom.topCopyBtn.addEventListener('click', () => {
      void this.copyAmount('top');
    });

    this.dom.bottomCopyBtn.addEventListener('click', () => {
      void this.copyAmount('bottom');
    });

    this.dom.rateValueBtn.addEventListener('click', () => {
      void this.copyRate();
    });
  }

  private toggleDropdown(): void {
    this.setDropdownOpen(!this.isDropdownOpen);
  }

  private setDropdownOpen(open: boolean): void {
    this.isDropdownOpen = open;
    this.dom.dropdown.classList.toggle('is-open', open);
    this.dom.dropdownTrigger.setAttribute('aria-expanded', String(open));
    this.dom.dropdownMenu.setAttribute('aria-hidden', String(!open));

    const isForeignTop = this.direction === 'foreign-to-ves';
    this.dom.topBox.classList.toggle('is-dropdown-open', open && isForeignTop);
    this.dom.bottomBox.classList.toggle('is-dropdown-open', open && !isForeignTop);
  }

  private focusMenuOption(code: CurrencyCode): void {
    const target = this.dom.dropdownMenu.querySelector<HTMLButtonElement>(
      `[data-code="${code}"]`,
    );
    window.requestAnimationFrame(() => target?.focus());
  }

  private async refreshRates(): Promise<void> {
    if (this.isRefreshing) return;
    this.isRefreshing = true;
    this.dom.refreshBtn.classList.add('is-spinning');

    if (!this.snapshot) {
      this.status = 'loading';
      this.renderStatus();
    }

    try {
      const latest = await this.rateService.loadLatest();
      this.snapshot = latest;
      this.status = latest.isCached ? 'cached' : 'live';
      this.ensureValidForeignCurrency();
      this.renderDropdownTrigger();
      this.renderDropdownMenu();
      this.renderRateLine();
      this.recalculate(this.activeSlot);
      this.triggerPulse(this.dom.rateValueBtn);
    } catch {
      this.status = this.snapshot ? 'cached' : 'error';
    } finally {
      this.isRefreshing = false;
      this.dom.refreshBtn.classList.remove('is-spinning');
      this.renderStatus();
    }
  }

  private ensureValidForeignCurrency(): void {
    if (!this.snapshot) return;
    const codes = Object.keys(this.snapshot.rates);
    if (codes.length === 0) return;

    if (
      this.snapshot.rates[DEFAULT_FOREIGN_CURRENCY] !== undefined &&
      this.foreignCurrency === DEFAULT_FOREIGN_CURRENCY
    ) {
      return;
    }
    if (this.snapshot.rates[this.foreignCurrency] === undefined) {
      this.foreignCurrency =
        this.snapshot.rates[DEFAULT_FOREIGN_CURRENCY] !== undefined
          ? DEFAULT_FOREIGN_CURRENCY
          : (sortCurrencyCodes(codes)[0] ?? DEFAULT_FOREIGN_CURRENCY);
    }
  }

  private switchLocale(locale: Locale): void {
    this.translator.setLocale(locale);
    this.localeStore.write(locale);
    this.applyTranslations();
    this.renderDropdownTrigger();
    this.renderDropdownMenu();
    this.renderSlotHeaders();
    this.renderRateLine();
    this.renderStatus();

    const topVal = parseAmountInput(this.dom.topInput.value);
    const bottomVal = parseAmountInput(this.dom.bottomInput.value);
    if (this.activeSlot === 'top' && topVal > 0) {
      this.dom.topInput.value = formatInputAmount(topVal, locale, 2);
      this.recalculate('top');
    } else if (this.activeSlot === 'bottom' && bottomVal > 0) {
      this.dom.bottomInput.value = formatInputAmount(bottomVal, locale, 2);
      this.recalculate('bottom');
    }
  }

  private selectCurrency(code: CurrencyCode): void {
    const normalized = code.toUpperCase();
    this.setDropdownOpen(false);
    this.dom.dropdownTrigger.focus();

    if (normalized === this.foreignCurrency) return;
    this.foreignCurrency = normalized;

    this.renderDropdownTrigger();
    this.renderDropdownMenu();
    this.renderSlotHeaders();
    this.renderRateLine();
    this.recalculate(this.activeSlot);

    this.triggerPulse(this.dom.topBox);
    this.triggerPulse(this.dom.bottomBox);
    this.triggerPulse(this.dom.rateValueBtn);
  }

  private swapDirection(): void {
    this.setDropdownOpen(false);
    this.direction =
      this.direction === 'foreign-to-ves' ? 'ves-to-foreign' : 'foreign-to-ves';

    this.swapTurns += 1;
    this.dom.swapBtn.style.setProperty('--swap-angle', `${this.swapTurns * 180}deg`);

    const prevTop = this.dom.topInput.value;
    const prevBottom = this.dom.bottomInput.value;
    this.dom.topInput.value = prevBottom;
    this.dom.bottomInput.value = prevTop;

    this.activeSlot = 'top';
    this.renderSlotHeaders();
    this.recalculate('top');
    this.updateClearButton();

    this.triggerPulse(this.dom.topBox);
    this.triggerPulse(this.dom.bottomBox);
  }

  private handleInput(slot: ActiveSlot): void {
    const input = slot === 'top' ? this.dom.topInput : this.dom.bottomInput;
    const sanitized = sanitizeNumericText(input.value);
    if (sanitized !== input.value) {
      input.value = sanitized;
    }

    this.activeSlot = slot;
    this.recalculate(slot);
    this.updateClearButton();
  }

  private getCurrentRate(): number | null {
    if (!this.snapshot) return null;
    const rate = this.snapshot.rates[this.foreignCurrency];
    return typeof rate === 'number' && Number.isFinite(rate) && rate > 0 ? rate : null;
  }

  private recalculate(sourceSlot: ActiveSlot): void {
    const rate = this.getCurrentRate();
    const sourceInput = sourceSlot === 'top' ? this.dom.topInput : this.dom.bottomInput;
    const targetInput = sourceSlot === 'top' ? this.dom.bottomInput : this.dom.topInput;

    const rawText = sourceInput.value.trim();
    if (!rawText) {
      targetInput.value = '';
      return;
    }

    if (!rate) return;

    const amount = parseAmountInput(rawText);
    if (amount === 0) {
      targetInput.value = '';
      return;
    }

    const effectiveDirection: ConversionDirection =
      sourceSlot === 'top'
        ? this.direction
        : this.direction === 'foreign-to-ves'
          ? 'ves-to-foreign'
          : 'foreign-to-ves';

    const converted = convertAmount(amount, rate, effectiveDirection);
    targetInput.value = formatInputAmount(converted, this.translator.locale, 2);
  }

  private setQuickAmountsHidden(hidden: boolean): void {
    this.dom.quickAmounts.classList.toggle('is-hidden', hidden);
  }

  private updateClearButton(): void {
    const hasValue =
      this.dom.topInput.value.trim().length > 0 ||
      this.dom.bottomInput.value.trim().length > 0;
    this.dom.clearBtn.classList.toggle('is-visible', hasValue);
  }

  private getSlotCurrencyCode(slot: ActiveSlot): CurrencyCode {
    if (slot === 'top') {
      return this.direction === 'foreign-to-ves' ? this.foreignCurrency : 'VES';
    }
    return this.direction === 'foreign-to-ves' ? 'VES' : this.foreignCurrency;
  }

  private async copyAmount(slot: ActiveSlot): Promise<void> {
    const input = slot === 'top' ? this.dom.topInput : this.dom.bottomInput;
    const button = slot === 'top' ? this.dom.topCopyBtn : this.dom.bottomCopyBtn;
    const value = input.value.trim();
    if (!value) return;
    const copied = await writeToClipboard(value);
    if (!copied) return;

    button.classList.add('is-copied');
    const prevTimer = this.copyResetTimers[slot];
    if (prevTimer !== null) window.clearTimeout(prevTimer);
    this.copyResetTimers[slot] = window.setTimeout(() => {
      button.classList.remove('is-copied');
    }, 1400);

    this.showToast(this.translator.t('copiedToast'));
  }

  private async copyRate(): Promise<void> {
    const rate = this.getCurrentRate();
    if (!rate) return;
    const copied = await writeToClipboard(formatRate(rate, this.translator.locale, 4));
    if (!copied) return;
    this.showToast(this.translator.t('rateCopiedToast'));
  }

  private showToast(message: string): void {
    this.dom.toast.textContent = message;
    this.dom.toast.classList.add('is-visible');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.dom.toast.classList.remove('is-visible');
    }, 1600);
  }

  private triggerPulse(el: HTMLElement): void {
    el.classList.remove('is-pulsing');
    void el.offsetWidth;
    el.classList.add('is-pulsing');
  }

  private applyTranslations(): void {
    const locale = this.translator.locale;
    document.documentElement.lang = locale;
    document.title = this.translator.t('pageTitle');

    this.dom.appTitle.textContent = this.translator.t('appTitle');
    this.dom.dropdownTrigger.setAttribute('aria-label', this.translator.t('currencySelectorLabel'));
    this.dom.dropdownMenu.setAttribute('aria-label', this.translator.t('currencySelectorLabel'));
    this.dom.topInput.placeholder = this.translator.t('amountPlaceholder');
    this.dom.bottomInput.placeholder = this.translator.t('amountPlaceholder');
    this.dom.swapBtn.setAttribute('aria-label', this.translator.t('swapAriaLabel'));
    this.dom.swapBtn.setAttribute('title', this.translator.t('swapAriaLabel'));
    this.dom.clearBtn.setAttribute('aria-label', this.translator.t('clearAriaLabel'));
    this.dom.clearBtn.setAttribute('title', this.translator.t('clearAriaLabel'));
    this.dom.quickAmounts.setAttribute(
      'aria-label',
      this.translator.t('quickAmountsLabel'),
    );
    this.dom.topCopyBtn.setAttribute('aria-label', this.translator.t('copyAmountAriaLabel'));
    this.dom.topCopyBtn.setAttribute('title', this.translator.t('copyAmountAriaLabel'));
    this.dom.bottomCopyBtn.setAttribute('aria-label', this.translator.t('copyAmountAriaLabel'));
    this.dom.bottomCopyBtn.setAttribute('title', this.translator.t('copyAmountAriaLabel'));
    this.dom.rateValueBtn.setAttribute('aria-label', this.translator.t('copyRateAriaLabel'));
    this.dom.rateValueBtn.setAttribute('title', this.translator.t('copyRateAriaLabel'));
    this.dom.refreshBtn.setAttribute('aria-label', this.translator.t('refreshAriaLabel'));
    this.dom.refreshBtn.setAttribute('title', this.translator.t('refreshAriaLabel'));
    this.dom.langToggle.setAttribute('aria-label', this.translator.t('languageAriaLabel'));
    this.dom.retryBtn.textContent = this.translator.t('retryButton');
    this.dom.errorText.textContent = this.translator.t('statusError');

    this.dom.langToggle.dataset.active = locale;
    this.dom.langButtons.forEach((btn) => {
      const isActive = btn.dataset.lang === locale;
      btn.setAttribute('aria-pressed', String(isActive));
      btn.classList.toggle('is-active', isActive);
    });
  }

  private renderDropdownTrigger(): void {
    const locale = this.translator.locale;
    const meta = getCurrencyMeta(this.foreignCurrency);
    this.dom.dropdownFlag.textContent = getCurrencyFlagEmoji(meta.code);
    this.dom.dropdownCode.textContent = meta.code;
    this.dom.dropdownName.textContent = meta.shortNames[locale];
    this.dom.dropdownTrigger.title = meta.names[locale];
  }

  private renderDropdownMenu(): void {
    if (!this.snapshot) return;
    const codes = sortCurrencyCodes(Object.keys(this.snapshot.rates));
    const locale = this.translator.locale;
    const fragment = document.createDocumentFragment();

    for (const code of codes) {
      const rate = this.snapshot.rates[code];
      if (rate === undefined) continue;
      const meta = getCurrencyMeta(code);
      const isSelected = code === this.foreignCurrency;

      const option = document.createElement('button');
      option.type = 'button';
      option.role = 'option';
      option.className = `dropdown-option${isSelected ? ' is-selected' : ''}`;
      option.setAttribute('aria-selected', String(isSelected));
      option.dataset.code = code;

      const left = document.createElement('span');
      left.className = 'option-left';

      const flag = document.createElement('span');
      flag.className = 'option-flag';
      flag.setAttribute('aria-hidden', 'true');
      flag.textContent = getCurrencyFlagEmoji(code);

      const text = document.createElement('span');
      text.className = 'option-text';

      const codeEl = document.createElement('span');
      codeEl.className = 'option-code';
      codeEl.textContent = code;

      const nameEl = document.createElement('span');
      nameEl.className = 'option-name';
      nameEl.textContent = meta.names[locale];

      text.append(codeEl, nameEl);
      left.append(flag, text);

      const right = document.createElement('span');
      right.className = 'option-rate';
      right.textContent = `${formatRate(rate, locale, 2)} Bs.`;

      option.append(left, right);
      option.addEventListener('click', () => this.selectCurrency(code));
      fragment.appendChild(option);
    }

    this.dom.dropdownMenu.replaceChildren(fragment);
  }

  private renderSlotHeaders(): void {
    const locale = this.translator.locale;
    const isForeignTop = this.direction === 'foreign-to-ves';
    const foreignContainer = isForeignTop ? this.dom.topBoxTop : this.dom.bottomBoxTop;
    const vesContainer = isForeignTop ? this.dom.bottomBoxTop : this.dom.topBoxTop;

    if (foreignContainer.firstElementChild !== this.dom.dropdown) {
      foreignContainer.prepend(this.dom.dropdown);
    }
    if (vesContainer.firstElementChild !== this.dom.vesBadge) {
      vesContainer.prepend(this.dom.vesBadge);
    }

    const topMeta = getCurrencyMeta(this.getSlotCurrencyCode('top'));
    const bottomMeta = getCurrencyMeta(this.getSlotCurrencyCode('bottom'));

    this.dom.vesLabel.textContent = VES_META.shortNames[locale];
    this.dom.topSymbol.textContent = topMeta.symbol;
    this.dom.bottomSymbol.textContent = bottomMeta.symbol;
  }

  private renderStatus(): void {
    this.dom.statusDot.dataset.state = this.status;
    this.dom.statusDot.title =
      this.status === 'live'
        ? this.translator.t('statusLive')
        : this.status === 'cached'
          ? this.translator.t('statusCached')
          : this.status === 'error'
            ? this.translator.t('statusError')
            : this.translator.t('statusLoading');

    if (this.snapshot) {
      this.dom.effectiveDateValue.textContent = formatEffectiveDate(
        this.snapshot.effectiveDate,
        this.translator.locale,
      );
      this.dom.footerSourceName.textContent = this.snapshot.source;
    } else {
      this.dom.effectiveDateValue.textContent = '—';
      this.dom.footerSourceName.textContent = 'bcv.today';
    }

    this.dom.errorBanner.hidden = this.status !== 'error';
  }

  private renderRateLine(): void {
    const rate = this.getCurrentRate();
    if (!rate) {
      this.dom.rateValueText.textContent = '—';
      this.dom.rateValueBtn.disabled = true;
      return;
    }
    const formatted = formatRate(rate, this.translator.locale, 4);
    this.dom.rateValueText.textContent = `1 ${this.foreignCurrency} = ${formatted} Bs.`;
    this.dom.rateValueBtn.disabled = false;
  }
}

async function writeToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function getEl<T extends HTMLElement>(root: HTMLElement, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`Missing required element: ${selector}`);
  return el;
}

function queryDom(root: HTMLElement): DomRefs {
  return {
    root,
    appTitle: getEl(root, '[data-el="app-title"]'),
    langButtons: root.querySelectorAll<HTMLButtonElement>('[data-lang]'),
    langToggle: getEl(root, '[data-el="lang-toggle"]'),
    statusDot: getEl(root, '[data-el="status-dot"]'),
    effectiveDateValue: getEl(root, '[data-el="effective-date-value"]'),
    refreshBtn: getEl<HTMLButtonElement>(root, '[data-el="refresh-btn"]'),
    dropdown: getEl(root, '[data-el="dropdown"]'),
    dropdownTrigger: getEl<HTMLButtonElement>(root, '[data-el="dropdown-trigger"]'),
    dropdownFlag: getEl(root, '[data-el="dropdown-flag"]'),
    dropdownCode: getEl(root, '[data-el="dropdown-code"]'),
    dropdownName: getEl(root, '[data-el="dropdown-name"]'),
    dropdownMenu: getEl(root, '[data-el="dropdown-menu"]'),
    vesBadge: getEl(root, '[data-el="ves-badge"]'),
    vesLabel: getEl(root, '[data-el="ves-label"]'),
    topBoxTop: getEl(root, '[data-el="top-box-top"]'),
    topSymbol: getEl(root, '[data-el="top-symbol"]'),
    topInput: getEl<HTMLInputElement>(root, '[data-el="top-input"]'),
    topBox: getEl(root, '[data-el="top-box"]'),
    quickAmounts: getEl(root, '[data-el="quick-amounts"]'),
    quickAmountButtons: root.querySelectorAll<HTMLButtonElement>('[data-quick-amount]'),
    clearBtn: getEl<HTMLButtonElement>(root, '[data-el="clear-btn"]'),
    topCopyBtn: getEl<HTMLButtonElement>(root, '[data-el="top-copy-btn"]'),
    swapBtn: getEl<HTMLButtonElement>(root, '[data-el="swap-btn"]'),
    bottomBoxTop: getEl(root, '[data-el="bottom-box-top"]'),
    bottomSymbol: getEl(root, '[data-el="bottom-symbol"]'),
    bottomInput: getEl<HTMLInputElement>(root, '[data-el="bottom-input"]'),
    bottomBox: getEl(root, '[data-el="bottom-box"]'),
    bottomCopyBtn: getEl<HTMLButtonElement>(root, '[data-el="bottom-copy-btn"]'),
    rateValueBtn: getEl<HTMLButtonElement>(root, '[data-el="rate-value-btn"]'),
    rateValueText: getEl(root, '[data-el="rate-value-text"]'),
    errorBanner: getEl(root, '[data-el="error-banner"]'),
    errorText: getEl(root, '[data-el="error-text"]'),
    retryBtn: getEl<HTMLButtonElement>(root, '[data-el="retry-btn"]'),
    footerSourceName: getEl(root, '[data-el="footer-source-name"]'),
    toast: getEl(root, '[data-el="toast"]'),
  };
}
