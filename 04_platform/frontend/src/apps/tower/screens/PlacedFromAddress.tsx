import { ctag } from '../../../shared/ui/ctag';
import { readerLocale, useT } from '../../../shared/i18n';
import { addressTownOnly, pinFarKm, placedFromAddress } from '../network';

/**
 * 2026-12-09 (w2-shop) — "PLACED FROM ITS ADDRESS", wherever staff see a shop's position: the network screen's row and the vetting
 * queue's. A shop staff put on the network stands where its address places it until it drops its own pin (the common practice of
 * showing a geocoded place as approximate until the place confirms it). The tag says it in words, and the line says what it means.
 */
export function PlacedFromAddressLine({ row, kind = 'shop' }: { kind?: 'shop' | 'hub'; row: { locatedBy?: 'pin' | 'address'; pinFromAddressKm?: number; addressFoundTo?: 'street' | 'town' } }) {
  const t = useT();
  // 2026-12-09 (w6-hub) — its own pin dropped, but far from where its typed address places it: said in words, with a tag, so staff ask
  // the shop which is right before letting it in. Advice, never a gate.
  const far = pinFarKm(row);
  if (far !== null) {
    return (
      <p class="chint">
        <span class={ctag('warn')}>{t('tower.network.pinFar', { km: far.toLocaleString(readerLocale(), { maximumFractionDigits: 1 }) })}</span> {t(kind === 'hub' ? 'tower.network.pinFarHintHub' : 'tower.network.pinFarHint')}
      </p>
    );
  }
  // 2026-12-09 (w6-hub round 2) — its address found to the town only: no distance is measured from a town's middle, and that is said
  // instead (geocoders' grading: a street-level result against an approximate one).
  if (addressTownOnly(row)) {
    return (
      <p class="chint">
        <span class={ctag('info')}>{t('tower.network.addressTownOnly')}</span> {t('tower.network.addressTownOnlyHint')}
      </p>
    );
  }
  if (!placedFromAddress(row)) return null;
  return (
    <p class="chint">
      <span class={ctag('info')}>{t('tower.network.placedFromAddress')}</span> {t(kind === 'hub' ? 'tower.network.placedFromAddressHintHub' : 'tower.network.placedFromAddressHint')}
    </p>
  );
}
