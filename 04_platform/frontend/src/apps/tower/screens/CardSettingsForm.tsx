import { useEffect, useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { Lookup } from '../GuidedSteps';
import type { PriceCardsView } from '../priceCards';

/**
 * How a card goes live in a country: whether its regulator sees it first, and how many days ahead it is approved. Lifted out of the fold it stood
 * in on ZonePricesScreen.tsx (2026-12-31), with a quick look behind each, so the steps for zones and prices set it in the same boxes.
 */
export function CardSettingsForm({ view, writer, busy, onSave }: { view: Pick<PriceCardsView, 'settings'>; writer: boolean; busy: boolean; onSave: (s: { filingRequired: boolean; noticeDays: number }) => void }) {
  const t = useT();
  const [filing, setFiling] = useState(view.settings.filingRequired);
  const [days, setDays] = useState(String(view.settings.noticeDays));
  useEffect(() => {
    setFiling(view.settings.filingRequired);
    setDays(String(view.settings.noticeDays));
  }, [view.settings.filingRequired, view.settings.noticeDays]);
  const n = Number(days);
  const valid = Number.isInteger(n) && n >= 0 && n <= 180;
  const changed = filing !== view.settings.filingRequired || n !== view.settings.noticeDays;
  return (
    <fieldset class="twr-zonegroups" disabled={!writer}>
      <p class="chint">{t('tower.prices.settings.lede')}</p>
      <div class="twr-zonepublish">
        <button type="button" class="cbtn cbtn--ghost" aria-pressed={filing} onClick={() => setFiling(!filing)}>
          {t(filing ? 'tower.prices.settings.filingOn' : 'tower.prices.settings.filingOff')}
        </button>
        <Lookup of="regulator" />
        <label class="cfield">
          <span class="cfield__label">{t('tower.prices.settings.notice')}</span>
          <input id="price-notice-days" class="cinput" inputMode="numeric" value={days} onInput={(e) => setDays((e.target as HTMLInputElement).value)} />
        </label>
        <Lookup of="notice" />
        {writer ? (
          <button type="button" class="cbtn cbtn--primary" disabled={busy || !changed || !valid} onClick={() => onSave({ filingRequired: filing, noticeDays: n })}>
            {t('tower.prices.settings.save')}
          </button>
        ) : null}
      </div>
      {!valid ? <p class="cerr">{t('tower.prices.settings.noticeBad')}</p> : null}
    </fieldset>
  );
}
