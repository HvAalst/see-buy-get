import { Abbreviated } from '../../../shared/ui/Abbr';
import { BrandMark, CallButton, Icon, Listing, refusalSentence } from '../../../shared/ui';
import { telOf } from '../../../shared/hubReach';
import { countryNameIn } from '../../../shared/documents/documents';
import { getLocale, useT } from '../../../shared/i18n';
import type { PartnerActions, PartnerState } from '../usePartnerApp';
import { officeWebsite, type PartnerOffice } from '../api';

/**
 * 2026-12-09 — THE OFFICE TO REACH, as the country published it: its name, where it is and when, and a button to call it and
 * one to write to it — each one tap away. The number is never printed (the owner: an office's number is a call button).
 * Nothing is shown that the country did not give.
 */
export function OfficeLine({ office }: { office: PartnerOffice }) {
  const t = useT();
  const website = officeWebsite(office);
  return (
    <>
      <span class="crow__sub">
        {t('partner.app.choose.office', { office: office.company })}
        {office.address ? ` · ${office.address}` : null}
        {office.hours ? ` · ${office.hours}` : null}
      </span>
      {office.phone || office.email || website ? (
        <span class="pa-choose__acts pa-office__acts">
          {office.phone ? (
            <a class="cbtn cbtn--ghost cbtn--sm" href={telOf(office.phone)}>
              <Icon name="phone" size={14} />
              <span>{t('partner.app.office.call', { office: office.company })}</span>
            </a>
          ) : null}
          {office.email ? (
            <a class="cbtn cbtn--ghost cbtn--sm" href={`mailto:${office.email}`}>
              <Icon name="mail" size={14} />
              <span>{t('partner.app.office.write', { office: office.company })}</span>
            </a>
          ) : null}
          {/* 2026-12-09 — its website, where the country set one (S17): a button, opened apart from the app. */}
          {website ? (
            <a class="cbtn cbtn--ghost cbtn--sm" href={website} target="_blank" rel="noopener noreferrer">
              <Icon name="globe" size={14} />
              <span>{t('partner.app.office.website', { office: office.company })}</span>
            </a>
          ) : null}
        </span>
      ) : null}
    </>
  );
}

/**
 * 2026-12-09 (the owner: "go ahead" on weakness 6) — THE OFFICE, IN THE PARTNER APP'S SETTINGS: the same office the invitation
 * named, read from who is signed in, so a partner's people can reach it after they joined too. Drawn in the Settings sheet's
 * own look (the phone apps' buttons); the number under a call button, never printed. Absent where the country gave no way.
 */
export function OfficeSettings({ office, contact }: { office: PartnerOffice; /** 2026-12-29 — its contact there, by name. */ contact?: string }) {
  const t = useT();
  const where = [office.company, office.address, office.hours].filter(Boolean).join(' · ');
  const website = officeWebsite(office);
  return (
    <section class="stack pa-office" aria-label={t('partner.app.office.title')}>
      <p class="t-label">{t('partner.app.office.title')}</p>
      <p class="t-body">{where}</p>
      {contact ? <p class="t-body">{t('partner.app.contact.atOffice', { name: contact })}</p> : null}
      <p class="t-body">{t('partner.app.office.lede')}</p>
      {office.phone ? <CallButton phone={office.phone} label={t('partner.app.office.call', { office: office.company })} full /> : null}
      {office.email ? (
        <a class="btn btn--outline btn--full" href={`mailto:${office.email}`}>
          <Icon name="mail" size={20} />
          <span>{t('partner.app.office.write', { office: office.company })}</span>
        </a>
      ) : null}
      {website ? (
        <a class="btn btn--outline btn--full" href={website} target="_blank" rel="noopener noreferrer">
          <Icon name="globe" size={20} />
          <span>{t('partner.app.office.website', { office: office.company })}</span>
        </a>
      ) : null}
    </section>
  );
}

/**
 * 2026-11-20 — THE PARTNERS A PERSON IS IN, AND THOSE THEY ARE ASKED TO JOIN (the payments plan, 3c). Only SeeBuyGet's staff
 * add a partner's people, so there is nothing to sign up here: an invitation to answer, a company to open — or, for somebody
 * in none yet, who to ask and which number to give them.
 */
export function ChooseScreen({ state, actions }: { state: PartnerState; actions: PartnerActions }) {
  const t = useT();
  const items = state.memberships ?? [];
  const invited = items.filter((m) => m.state === 'invited');
  const joined = items.filter((m) => m.state === 'joined');
  const error = state.error ? refusalSentence(state.error) : null;
  const countryOf = (m: { country: string }) => countryNameIn(m.country, getLocale());

  return (
    <div class="twr-signin pa-door">
      <div class="twr-signin__card pa-choose">
        <div class="twr-signin__brand">
          <BrandMark size={34} />
          <span class="cons__brandname">{t('partner.app.title')}</span>
        </div>
        <h1 class="cons__title">{t('partner.app.choose.title')}</h1>
        <p class="cons__lede">{t('partner.app.choose.lede')}</p>
        {error ? (
          <p class="cerr">
            <Abbreviated text={error} />
          </p>
        ) : null}

        {invited.length ? (
          <section>
            <h2 class="cons__panelt">{t('partner.app.choose.invitedTitle')}</h2>
            <Listing rows={invited} words={(m) => [m.name, countryOf(m), m.office?.company ?? '']}>
              {(shown) => (
            <div class="crows crows--full">
              {shown.map((m) => (
                <div class="crow" key={m.memberId}>
                  <span class="crow__body">
                    <span class="crow__top">
                      <span class="crow__name">{m.name}</span>
                    </span>
                    {/* 2026-12-09 (the owner) — "SeeBuyGet staff", and the office of the country: never who of our staff. */}
                    <span class="crow__sub">{t('partner.app.choose.invitedByStaff', { country: countryOf(m) })}</span>
                    {/* 2026-12-29 — the answer first, and whom to ask under it. */}
                    <span class="pa-choose__acts pa-choose__answer">
                      <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={state.busy} onClick={() => void actions.accept(m.memberId)}>
                        {t('partner.app.choose.join')}
                      </button>
                      <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={state.busy} onClick={() => void actions.decline(m.memberId)}>
                        {t('partner.app.choose.decline')}
                      </button>
                    </span>
                    {m.office ? <OfficeLine office={m.office} /> : null}
                  </span>
                </div>
              ))}
            </div>
              )}
            </Listing>
          </section>
        ) : null}

        {joined.length ? (
          <section>
            <h2 class="cons__panelt">{t('partner.app.choose.yoursTitle')}</h2>
            <Listing rows={joined} words={(m) => [m.name, countryOf(m)]}>
              {(shown) => (
            <div class="cdos">
              {shown.map((m) => (
                <button type="button" class="cdo" key={m.memberId} disabled={state.busy} onClick={() => void actions.open(m.entityId)} aria-label={`${t('partner.app.choose.open')} ${m.name}`}>
                  <span class="cdo__body">
                    <span class="cdo__t">{m.name}</span>
                    <span class="cdo__sub">{countryOf(m)}</span>
                  </span>
                  <Icon name="chevronRight" size={16} class="cdo__go" />
                </button>
              ))}
            </div>
              )}
            </Listing>
          </section>
        ) : null}

        {!invited.length && !joined.length ? (
          <>
            <p class="cons__empty">{t('partner.app.choose.none', { phone: state.phone || '—' })}</p>
            {/* 2026-12-26 — and somebody whose company is no partner yet: what it takes, and the form. */}
            <p class="twr-signin__alt">
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={actions.showPage}>
                <Icon name="info" size={16} /> {t('partner.land.about')}
              </button>
            </p>
          </>
        ) : null}

        <p class="twr-signin__foot">
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={actions.signOut}>
            {t('partner.app.signOut')}
          </button>
        </p>
      </div>
    </div>
  );
}
