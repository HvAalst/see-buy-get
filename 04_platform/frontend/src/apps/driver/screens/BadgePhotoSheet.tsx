import { useState } from 'preact/hooks';
import { BadgePhotoShown, Button, Note, PhotoField, RefusalNote, Sheet } from '../../../shared/ui';
import type { SbgError } from '../../../lib/sbg';
import { readerLocale, useT, type Translate } from '../../../shared/i18n';
import type { DriverActions, DriverState } from '../useDriverApp';
import { BsnCoverNote } from '../../../shared/ui/IdNumberNote';

type Driver = NonNullable<DriverState['driver']>;

/** The menu row's second line: a new one being checked, the last not accepted, shown at counters, or none yet. */
export function badgePhotoRowSub(driver: Driver, t: Translate): string {
  if (driver.portraitSent) return t('driver.badgePhoto.rowWaiting');
  if (driver.portraitRefusal && !driver.managerDid) return t('driver.badgePhoto.rowRefused');
  return driver.portrait ? t('driver.badgePhoto.rowOn') : t('driver.badgePhoto.rowNone');
}

const dayOf = (iso: string) => new Date(iso).toLocaleDateString(readerLocale());

/**
 * 2026-12-05 — YOUR BADGE PHOTO (the owner: "Improve as recommended"): the photo every counter sees beside your name and
 * plate before it hands you anything, and a new one any time. A courier sends their own face with a photo of their ID;
 * counters show it once SeeBuyGet has compared the two, and the photo of the ID is deleted then. A fleet's driver is shown
 * theirs, and that their office adds it — its notice ("Your badge photo was changed") opens here, so they see it is them.
 */
export function BadgePhotoSheet({ state, actions, onClose }: { state: DriverState; actions: DriverActions; onClose: () => void }) {
  const t = useT();
  const [face, setFace] = useState('');
  const [id, setId] = useState('');
  const [refused, setRefused] = useState<SbgError | null>(null);
  const driver = state.driver;
  if (!driver) return null;
  const office = Boolean(driver.managerDid);
  const sent = driver.portraitSent;

  return (
    <Sheet open onClose={onClose} title={t('driver.badgePhoto.row')}>
      <p class="t-body">{t('driver.badgePhoto.lede')}</p>
      <BadgePhotoShown
        read={actions.badgePhotoShown}
        name={driver.displayName}
        version={`${driver.portrait?.photoRef ?? ''}:${driver.portrait?.checkedAt ?? ''}`}
        whenPhoto={<p class="hint">{t('driver.badgePhoto.notYou')}</p>}
      />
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
      <Button variant="link" onClick={onClose}>
        {t('common.close')}
      </Button>
    </Sheet>
  );
}
