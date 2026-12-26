import { formatDate, useT } from '../../../shared/i18n';
import { Icon } from '../../../shared/ui';
import type { PartnerOffice } from '../api';
import { OfficeLine } from './ChooseScreen';

/**
 * 2026-12-26 — ON HOLD (the owner: "I recommend that staff can put the partner activities on hold"): said first on Home — since when, why in
 * the words our staff wrote, what stops and what goes on — with the office to answer to one tap away. It goes when the hold is lifted.
 */
export function HoldNote({ at, reason, office }: { at: string; reason?: string; office?: PartnerOffice }) {
  const t = useT();
  return (
    <section class="pa-hold" role="alert">
      <Icon name="pause" size={24} />
      <div>
        <p class="pa-hold__t">{t('partner.hold.title', { date: formatDate(at) })}</p>
        {reason ? <p>{t('partner.hold.why', { reason })}</p> : null}
        <p>{t('partner.hold.what')}</p>
        <p>{t('partner.hold.answer')}</p>
        {office ? <OfficeLine office={office} /> : null}
      </div>
    </section>
  );
}
