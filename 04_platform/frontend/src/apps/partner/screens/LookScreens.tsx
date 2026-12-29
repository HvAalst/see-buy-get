import { useT } from '../../../shared/i18n';
import { BrandMark, Icon } from '../../../shared/ui';
import type { PartnerOffice } from '../api';
import { OfficeLine } from './ChooseScreen';

/**
 * 2026-12-29 — A MEMBER OF OUR STAFF LOOKING ALONG (the owner: "signing in in the partner app via the console would allow them to see
 * everything first hand"): said at the top of every screen for as long as it lasts, with whose app this is. The app under it is the
 * partner's own, button for button; a button that changes something answers why it does not.
 */
export function LookBar({ partner, onClose }: { partner: string; onClose: () => void }) {
  const t = useT();
  return (
    <div class="pa-look" role="status">
      <Icon name="eye" size={20} />
      <p>{t('partner.look.bar', { partner })}</p>
      <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={onClose}>
        <Icon name="close" size={14} /> {t('partner.look.close')}
      </button>
    </div>
  );
}

/** The hour is over, the code was used, or they are no contact any more: where to open it again. */
export function LookEnded({ onSignIn }: { onSignIn: () => void }) {
  const t = useT();
  return (
    <div class="twr-signin pa-door">
      <div class="twr-signin__card">
        <div class="twr-signin__brand">
          <BrandMark size={34} />
          <span class="cons__brandname">{t('partner.app.title')}</span>
        </div>
        <h1 class="cons__title">{t('partner.look.ended.title')}</h1>
        <p class="cons__lede">{t('partner.look.ended.body')}</p>
        <p class="twr-signin__foot">
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={onSignIn}>
            <Icon name="lock" size={14} /> {t('partner.look.ended.signIn')}
          </button>
        </p>
      </div>
    </div>
  );
}

/** 2026-12-29 — its contact at SeeBuyGet, by name, on Home: with the office they are reached at one tap away. */
export function ContactPanel({ name, office }: { name: string; office?: PartnerOffice }) {
  const t = useT();
  return (
    <section class="cons__panel pa-contact" aria-label={t('partner.app.contact.title')}>
      <Icon name="person" size={24} />
      <div>
        <p class="cfield__label">{t('partner.app.contact.title')}</p>
        <p class="pa-contact__name">{name}</p>
        <p class="chint">{t(office ? 'partner.app.contact.atOffice' : 'partner.app.contact.helps', { name })}</p>
        {office ? <OfficeLine office={office} /> : null}
      </div>
    </section>
  );
}
