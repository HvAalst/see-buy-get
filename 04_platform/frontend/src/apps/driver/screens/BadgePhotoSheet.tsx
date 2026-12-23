import { useState } from 'preact/hooks';
import { BadgePhotoShown, Button, Note, PhotoField, RefusalNote, Sheet } from '../../../shared/ui';
import type { SbgError } from '../../../lib/sbg';
import { readerLocale, useT, type Translate } from '../../../shared/i18n';
import type { DriverActions, DriverState } from '../useDriverApp';
import { BsnCoverNote } from '../../../shared/ui/IdNumberNote';

type Driver = NonNullable<DriverState['driver']>;

/**
 * The menu row's second line: a new one being checked, one they said is not them being looked at, the last not accepted,
 * shown at counters, taken off by SeeBuyGet, or none yet.
 */
export function badgePhotoRowSub(driver: Driver, t: Translate): string {
  if (driver.portraitSent) return t('driver.badgePhoto.rowWaiting');
  if (driver.portraitDisputed) return t('driver.badgePhoto.rowDisputed');
  if (driver.portraitRefusal && !driver.managerDid) return t('driver.badgePhoto.rowRefused');
  if (driver.portrait) return t('driver.badgePhoto.rowOn');
  return driver.portraitTakenOff ? t('driver.badgePhoto.rowTakenOff') : t('driver.badgePhoto.rowNone');
}

const dayOf = (iso: string) => new Date(iso).toLocaleDateString(readerLocale());

/**
 * 2026-12-05 — YOUR BADGE PHOTO (the owner: "Improve as recommended"): the photo every counter sees beside your name and
 * plate before it hands you anything, and a new one any time. A courier sends their own face with a photo of their ID;
 * counters show it once SeeBuyGet has compared the two, and the photo of the ID is deleted then. A fleet's driver is shown
 * theirs, and that their office adds it — its notice ("Your badge photo was changed") opens here, so they see it is them.
 *
 * "THIS IS NOT ME" (the fourth of the five): under the photo counters show, one tap and a yes take it off every counter at
 * once, and SeeBuyGet looks at it; meanwhile counters see their name and plate only. A photo SeeBuyGet looked at after they
 * said so, and kept, says why, and that they write to us if it is still not them. One SeeBuyGet took off says why, and how a
 * new one comes.
 */
export function BadgePhotoSheet({ state, actions, onClose }: { state: DriverState; actions: DriverActions; onClose: () => void }) {
  const t = useT();
  const [face, setFace] = useState('');
  const [id, setId] = useState('');
  const [refused, setRefused] = useState<SbgError | null>(null);
  const [asking, setAsking] = useState(false);
  const [notMeRefused, setNotMeRefused] = useState<SbgError | null>(null);
  const driver = state.driver;
  if (!driver) return null;
  const office = Boolean(driver.managerDid);
  const sent = driver.portraitSent;
  const upheld = driver.portrait?.upheld;
  const disputed = driver.portraitDisputed;
  const takenOff = !driver.portrait && !disputed ? driver.portraitTakenOff : undefined;

  // Under the photo counters show: "This is not me", or why SeeBuyGet kept it and where to write.
  const underPhoto = upheld ? (
    <>
      <Note tone="info" icon="info" title={t('driver.badgePhoto.keptTitle')} detail={upheld.reason} />
      <p class="hint">{t('driver.badgePhoto.notYou')}</p>
    </>
  ) : asking ? (
    <div class="stack" role="group" aria-label={t('driver.badgePhoto.notMe')}>
      <p class="t-body">{t('driver.badgePhoto.notMeAsk')}</p>
      {notMeRefused ? <RefusalNote error={notMeRefused} /> : null}
      <Button
        danger
        chevron={false}
        busy={state.busy === 'badge-photo-not-me'}
        onClick={async () => {
          setNotMeRefused(null);
          const r = await actions.badgePhotoNotMe();
          if (r) return setNotMeRefused(r);
          setAsking(false);
        }}
      >
        {t('driver.badgePhoto.notMeYes')}
      </Button>
      <Button
        variant="link"
        icon="close"
        onClick={() => {
          setAsking(false);
          setNotMeRefused(null);
        }}
      >
        {t('driver.badgePhoto.notMeKeep')}
      </Button>
    </div>
  ) : (
    <>
      <p class="hint">{t('driver.badgePhoto.notMeHint')}</p>
      <Button variant="outline" chevron={false} onClick={() => setAsking(true)}>
        {t('driver.badgePhoto.notMe')}
      </Button>
    </>
  );

  return (
    <Sheet open onClose={onClose} title={t('driver.badgePhoto.row')}>
      <p class="t-body">{t('driver.badgePhoto.lede')}</p>
      <BadgePhotoShown
        read={actions.badgePhotoShown}
        name={driver.displayName}
        version={`${driver.portrait?.photoRef ?? ''}:${driver.portrait?.checkedAt ?? ''}:${upheld?.at ?? ''}:${disputed?.saidAt ?? ''}`}
        whenPhoto={driver.portrait ? underPhoto : null}
      />
      {/* 2026-12-21 — the owner: "The No photo doesn't auto refresh after a picture is taken". It is not meant to: counters see
          a photo only once it is sent with the ID card and compared. Said right under what counters see, so a photo just taken
          is not taken for one that is on show — and what is still to do. */}
      {face && !office ? (
        <Note tone="info" icon="camera" title={t('driver.badgePhoto.notSentTitle')} detail={t(id ? 'driver.badgePhoto.notSentReady' : 'driver.badgePhoto.notSentNeedsId')} />
      ) : null}
      {disputed ? <Note tone="warn" icon="info" title={t('driver.badgePhoto.disputedTitle')} detail={t('driver.badgePhoto.disputed', { day: dayOf(disputed.saidAt) })} /> : null}
      {takenOff ? (
        <>
          <Note tone="warn" icon="info" title={t('driver.badgePhoto.takenOffTitle')} detail={takenOff.reason} />
          <p class="hint">{t(office ? 'driver.badgePhoto.takenOffOffice' : 'driver.badgePhoto.takenOffOwn')}</p>
        </>
      ) : null}
      {sent ? (
        <Note
          tone="info"
          icon="clock"
          title={t('driver.badgePhoto.waitingTitle')}
          detail={t(sent.sentBy === 'office' ? 'driver.badgePhoto.officeWaiting' : 'driver.badgePhoto.waiting', { day: dayOf(sent.sentAt) })}
        />
      ) : null}
      {driver.portraitRefusal && !sent && !office ? <Note tone="warn" icon="info" title={t('driver.badgePhoto.refusedTitle')} detail={driver.portraitRefusal.reason} /> : null}
      {office ? (
        <p class="t-body">{t('driver.badgePhoto.byOffice')}</p>
      ) : (
        <>
          <PhotoField id="badge-face" value={face} label={t('driver.badgePhoto.face')} upload={(file) => actions.uploadPhoto('avatar', file)} onCapture={setFace} />
          <p class="hint">{t('driver.badgePhoto.faceNote')}</p>
          <PhotoField id="badge-id" value={id} label={t('driver.badgePhoto.id')} upload={(file) => actions.uploadPhoto('kyc_id', file)} onCapture={setId} />
          <p class="hint">{t('driver.badgePhoto.idNote')}</p>
          <BsnCoverNote country={driver.workCountry} />
          {refused ? <RefusalNote error={refused} /> : null}
          <Button
            chevron={false}
            busy={state.busy === 'badge-photo'}
            disabled={!face || !id}
            onClick={async () => {
              setRefused(null);
              const r = await actions.sendBadgePhoto(face, id);
              if (r) return setRefused(r);
              setFace('');
              setId('');
            }}
          >
            {t(sent ? 'driver.badgePhoto.sendAgain' : 'driver.badgePhoto.send')}
          </Button>
        </>
      )}
      <Button variant="link" icon="close" onClick={onClose}>
        {t('common.close')}
      </Button>
    </Sheet>
  );
}
