import { I18nService } from './i18n/i18n.ts';
import { LocalStorageLocaleStore } from './preferences/locale-store.ts';
import { BcvTodayProvider } from './rates/bcv-today.provider.ts';
import { OfficialBcvProvider } from './rates/bcv-official.provider.ts';
import { DolarVzlaProvider } from './rates/dolarvzla.provider.ts';
import { LocalStorageRateCache } from './rates/local-storage-cache.ts';
import { ResilientRateService } from './rates/resilient-rate.service.ts';
import { ConverterController } from './ui/converter-controller.ts';

/**
 * Composition root wiring concrete implementations to domain abstractions (DIP).
 */
export function bootstrapConverter(root: HTMLElement): ConverterController {
  const rateService = new ResilientRateService(
    [new OfficialBcvProvider(), new DolarVzlaProvider(), new BcvTodayProvider()],
    new LocalStorageRateCache(),
  );

  const localeStore = new LocalStorageLocaleStore();
  const translator = new I18nService(localeStore.read());

  const controller = new ConverterController(root, {
    rateService,
    translator,
    localeStore,
  });

  controller.init();
  return controller;
}
