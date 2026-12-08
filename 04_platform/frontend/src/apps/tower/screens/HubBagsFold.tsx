import { useEffect, useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { ConsoleFold } from '../ConsoleFold';
import type { TowerActions, TowerState } from '../useTowerApp';
import type { components } from '../../../lib/sbg';

type EntityPricing = components['schemas']['EntityPricing'];

/** A standard bag, and the bounds of the country's most (backend entity.service: STANDARD_BAG_UNITS, HUB_BAG_UNITS_MAX_MOST). */
const STANDARD = 10;
const MOST = 200;
const START = 40;

/**
 * 2026-12-08 — THE BIGGEST BAG A HUB MAY OPEN IN THIS COUNTRY (hub plan part 3). A sort centre's roll cages hold more than a
 * standard bag of ten medium parcels; each hub says its own size up to this. A bigger bag takes as many places on a vehicle as the
 * standard bags it holds, so it is never given to a vehicle it does not fit, and a parcel's price is still the standard bag's.
 * Lowered, a hub's bags opened from then on are no bigger than it; bags already open keep their size.
 */
export function HubBagsFold({ pricing, state, actions }: { pricing: EntityPricing; state: TowerState; actions: TowerActions }) {
  const t = useT();
  const stored = pricing.hubBagUnitsMax ?? START;
  const [draft, setDraft] = useState(String(stored));
  useEffect(() => setDraft(String(pricing.hubBagUnitsMax ?? START)), [pricing]);
  const value = Number(draft);
  const busy = state.busyId === 'hubBagUnitsMax';
  const fine = Number.isInteger(value) && value >= STANDARD && value <= MOST;
  return (
    <ConsoleFold title={t('tower.hubBags.title')} hint={t('tower.hubBags.current', { units: stored })}>
      <div class="twr-knobs">
        <p class="chint">{t('tower.hubBags.about', { standard: STANDARD })}</p>
        <div class="twr-knobs__row">
          <section class="twr-knob">
            <label class="twr-clear__t" for="hub-bag-units-max">
              {t('tower.hubBags.question')}
            </label>
            <input id="hub-bag-units-max" class="cinput" type="number" inputMode="numeric" min={STANDARD} max={MOST} step="1" value={draft} disabled={!pricing.editable || busy} onInput={(e) => setDraft(e.currentTarget.value)} />
            <p class="chint">{t('tower.hubBags.bounds', { min: STANDARD, max: MOST })}</p>
            <button type="button" class="cbtn cbtn--primary" disabled={!pricing.editable || busy || !fine || value === stored} onClick={() => void actions.saveHubBagUnitsMax(value)}>
              {t('tower.rates.save')}
            </button>
          </section>
        </div>
      </div>
    </ConsoleFold>
  );
}
