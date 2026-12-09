import { ctag } from '../../../shared/ui/ctag';
import { useT } from '../../../shared/i18n';
import { placedFromAddress } from '../network';

/**
 * 2026-12-09 (w2-shop) — "PLACED FROM ITS ADDRESS", wherever staff see a shop's position: the network screen's row and the vetting
 * queue's. A shop staff put on the network stands where its address places it until it drops its own pin (the common practice of
 * showing a geocoded place as approximate until the place confirms it). The tag says it in words, and the line says what it means.
 */
export function PlacedFromAddressLine({ row }: { row: { locatedBy?: 'pin' | 'address' } }) {
  const t = useT();
  if (!placedFromAddress(row)) return null;
  return (
    <p class="chint">
      <span class={ctag('info')}>{t('tower.network.placedFromAddress')}</span> {t('tower.network.placedFromAddressHint')}
    </p>
  );
}
