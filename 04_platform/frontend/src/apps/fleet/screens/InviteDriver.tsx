import { useEffect, useState } from 'preact/hooks';
import type { SbgClient, SbgError } from '../../../lib/sbg';
import { ShareLink } from '../../../shared/account/ShareLink';
import { channelsFor } from '../../../shared/device';
import { DRIVER_APP_PATH, driverInviteUrl, messageLocale, type DriverInviteView } from '../../../shared/driverInvite';
import { LOCALE_ENDONYMS, driverLocalesOf, formatDate, isLocale, localesOfDrivers, tIn, useT, wordsReady, type Locale, type MessageKey } from '../../../shared/i18n';
import { practiceHref } from '../../../shared/learn/learn';
import { practiceRun } from '../../../shared/learn/practice-boot';
import { Button, RefusalNote, Sheet } from '../../../shared/ui';
import { Choice } from '../../../shared/ui/Choice';
import { QrBlock } from '../../../shared/ui/QrBlock';
import type { DriverRow } from '../types';

/**
 * 2026-12-30 — THE OFFICE INVITES ITS DRIVER TO THE DRIVER APP (the owner: "A driver invited from within a fleet should get a thorough
 * instruction with the invitation. We must keep the onboarding friction low for them since they might be less literate").
 *
 * One tap makes it. Whoever stands beside the office scans the square code; anybody else is sent the link, by the app the office talks to
 * them in, from its own telephone: we send no message of our own. It opens the Driver app in the language chosen here, with everything one
 * step at a time. The same sheet lets a driver in again who has a new phone or lost their PIN.
 */
export function InviteDriverSheet({ sbg, driver, fleet, country, onClose, onInvited }: { sbg: SbgClient | null; driver: DriverRow | null; fleet: string; country?: string; onClose: () => void; onInvited: () => void }) {
  const t = useT();
  const [invite, setInvite] = useState<DriverInviteView | null>(null);
  const [refused, setRefused] = useState<SbgError | null>(null);
  const [lang, setLang] = useState<Locale | ''>('');
  const [all, setAll] = useState(false);
  // The message is written in their language: its words are fetched when it is chosen.
  const [spoken, setSpoken] = useState<Locale | ''>('');
  const did = driver?.did;

  const make = async (speaks?: Locale) => {
    if (!sbg || !did) return;
    const r = await sbg.request((c) => c.POST('/v1/sbg/fleet/drivers/{did}/invite', { params: { path: { did } }, body: speaks ? { lang: speaks } : {} }));
    if (r.error) return setRefused(r.error);
    const view = r.data as DriverInviteView;
    setRefused(null);
    setInvite(view);
    if (!speaks && isLocale(view.lang)) speak(view.lang);
  };
  const speak = (l: Locale) => {
    setLang(l);
    void wordsReady(l).then(() => setSpoken(l));
  };
  useEffect(() => {
    setInvite(null);
    setRefused(null);
    setLang('');
    setSpoken('');
    setAll(false);
    void make();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [did]);

  if (!driver) return null;
  const name = driver.displayName;
  // The languages of the Driver app, not of this one: a driver may read Polish or Russian where the office does not.
  const written = localesOfDrivers();
  const here = driverLocalesOf(country);
  const near = written.filter((l) => here.includes(l) || l === lang);
  const offered = all ? written : near;
  const practice = practiceRun();
  const url = invite ? (practice ? practiceUrl(practice.asked, lang) : driverInviteUrl(invite.code, lang)) : '';
  const close = () => {
    onClose();
    // How far they are stands on their line: read again, with the invitation in it.
    if (invite) onInvited();
  };

  return (
    <Sheet open onClose={close} title={t(invite?.again ? 'fleet.invite.titleAgain' : 'fleet.invite.title', { name })}>
      {refused ? <RefusalNote error={refused} /> : null}
      {invite ? (
        <>
          <p class="share__lede">{t(invite.again ? 'fleet.invite.ledeAgain' : 'fleet.invite.lede', { name })}</p>
          {practice ? <p class="hint">{t('fleet.invite.practice')}</p> : null}
          <div class="field">
            <Choice
              id="invite-lang"
              label={t('fleet.invite.lang')}
              value={lang}
              options={offered.map((l) => ({ value: l, label: LOCALE_ENDONYMS[l] }))}
              onChange={(l) => {
                if (!isLocale(l)) return;
                speak(l);
                void make(l);
              }}
            />
            {near.length < written.length && !all ? (
              <Button variant="link" icon="globe" full={false} onClick={() => setAll(true)}>
                {t('common.otherLanguages')}
              </Button>
            ) : null}
            <span class="hint">{t('fleet.invite.langHint')}</span>
          </div>
          <QrBlock value={url} size={216} ecc="M" label={t('fleet.invite.qr', { name })} />
          <p class="share__label">{t('fleet.invite.away')}</p>
          <ShareLink
            text={tIn(messageLocale(spoken), invite.again ? 'fleet.invite.messageAgain' : 'fleet.invite.message', { name, fleet })}
            url={url}
            channels={channelsFor(country)}
            linkLine={t('fleet.invite.link', { name, url })}
          />
          <p class="hint">{t('fleet.invite.phone', { ending: invite.phoneEnding })}</p>
          <p class="hint">{t('fleet.invite.until', { date: formatDate(invite.until) })}</p>
        </>
      ) : refused ? null : (
        <p class="hint" role="status">
          {t('common.loading')}
        </p>
      )}
      <Button variant="link" icon="close" onClick={close}>
        {t('common.close')}
      </Button>
    </Sheet>
  );
}

/** In a practice round the code leads to the Driver app's own practice round, in the same country's examples. */
function practiceUrl(asked: URLSearchParams, lang: string): string {
  const href = practiceHref('first-day', null, { country: asked.get('country') ?? undefined, currency: asked.get('currency') ?? undefined }, DRIVER_APP_PATH);
  return `${globalThis.location?.origin ?? ''}${href}${lang ? `&lang=${lang}` : ''}`;
}

/** How far a new driver is, in a sentence; nothing for one who drives. */
export function startLine(d: Pick<DriverRow, 'start'>, t: ReturnType<typeof useT>): string | null {
  const s = d.start;
  if (!s) return null;
  return t(`fleet.invite.state.${s.state}` as MessageKey, { date: formatDate(s.state === 'sent' ? (s.until ?? '') : (s.at ?? s.until ?? '')) });
}

/** The one tap beside it: to invite, to show the invitation again, or nothing once they are signed in. */
export function InviteButton({ d, onOpen }: { d: DriverRow; onOpen: () => void }) {
  const t = useT();
  if (!d.start || d.start.state === 'signed_in') return null;
  const open = d.start.state === 'sent' || d.start.state === 'opened';
  return (
    <Button variant={open ? 'link' : 'outline'} icon="scan" full={false} chevron={false} onClick={onOpen}>
      {t(open ? 'fleet.invite.show' : d.start.state === 'ended' ? 'fleet.invite.again' : 'fleet.invite.btn')}
    </Button>
  );
}
