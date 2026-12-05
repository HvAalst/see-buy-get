import { useState } from 'preact/hooks';
import { BadgePhotoShown, Button, Note, PhotoField, RefusalNote, Sheet } from '../../../shared/ui';
import type { SbgError } from '../../../lib/sbg';
import { formatDate, useT, type Translate } from '../../../shared/i18n';
import type { DriverRow } from '../types';
import type { FleetActions, FleetState } from '../useFleetApp';
import { BsnCoverNote } from '../../../shared/ui/IdNumberNote';

/** A line under the driver in the pool, while a badge photo waits or was sent back; nothing otherwise. */
export function badgePhotoLine(d: DriverRow, t: Translate): { text: string; warn: boolean } | null {
  if (d.portraitSent) return { text: t('fleet.badgePhoto.rowWaiting', { date: formatDate(d.portraitSent.sentAt) }), warn: false };
  if (d.portraitRefusal) return { text: t('fleet.badgePhoto.rowRefused'), warn: true };
  return null;
}

/**
 * 2026-12-05 — A DRIVER'S BADGE PHOTO, ANY TIME (the owner: "Improve as recommended"): the photo every counter sees now beside
 * the driver's name and plate, and a new one — the face, and a photo of the driver's ID it is compared with. Counters show the
 * new face only once SeeBuyGet has compared the two and read on the ID the number the driver signed up with; the photo of the
 * ID is deleted then. Sent back, it says why, in the words of whoever compared it.
 */
export function BadgePhotoSheet({ driver, onClose, state, actions }: { driver: DriverRow | null; onClose: () => void; state: FleetState; actions: FleetActions }) {
  const t = useT();
  const [face, setFace] = useState('');
  const [id, setId] = useState('');
  const [refused, setRefused] = useState<SbgError | null>(null);
  const close = () => {
    setFace('');
    setId('');
    setRefused(null);
    onClose();
  };
  if (!driver) return null;
  const sent = driver.portraitSent;

  return (
    <Sheet open onClose={close} title={t('fleet.badgePhoto.title', { name: driver.displayName })}>
      <p class="card__note">{t('fleet.badgePhoto.lede')}</p>
      <BadgePhotoShown read={() => actions.badgePhotoShown(driver.did)} name={driver.displayName} version={`${driver.did}:${driver.portrait?.photoRef ?? ''}:${driver.portrait?.checkedAt ?? ''}`} />
      {sent ? <Note tone="info" icon="clock" title={t('fleet.badgePhoto.waitingTitle')} detail={t('fleet.badgePhoto.waiting', { date: formatDate(sent.sentAt) })} /> : null}
      {driver.portraitRefusal && !sent ? <Note tone="warn" icon="info" title={t('fleet.badgePhoto.refusedTitle')} detail={driver.portraitRefusal.reason} /> : null}
      <PhotoField id="badge-face" value={face} label={t('fleet.badgePhoto.face')} upload={(file) => actions.uploadPhoto('avatar', file)} onCapture={setFace} />
      <p class="card__note">{t('fleet.badgePhoto.faceNote')}</p>
      <PhotoField id="badge-id" value={id} label={t('fleet.badgePhoto.id')} upload={(file) => actions.uploadPhoto('kyc_id', file)} onCapture={setId} />
      <p class="card__note">{t('fleet.badgePhoto.idNote')}</p>
      <BsnCoverNote country={state.dashboard?.country} />
      {refused ? <RefusalNote error={refused} /> : null}
      <Button
        chevron={false}
        disabled={!face || !id}
        busy={state.busy === `badge-photo:${driver.did}`}
        onClick={async () => {
          setRefused(null);
          const r = await actions.sendBadgePhoto(driver.did, face, id);
          if (r) return setRefused(r);
          close();
        }}
      >
        {t(sent ? 'fleet.badgePhoto.sendAgain' : 'fleet.badgePhoto.send')}
      </Button>
      <Button variant="link" onClick={close}>
        {t('common.close')}
      </Button>
    </Sheet>
  );
}
