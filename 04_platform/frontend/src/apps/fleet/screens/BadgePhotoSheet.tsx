import { useState } from 'preact/hooks';
import { BadgePhotoShown, Button, Card, Note, PhotoField, RefusalNote, Sheet } from '../../../shared/ui';
import type { SbgError } from '../../../lib/sbg';
import { formatDate, useT, type Translate } from '../../../shared/i18n';
import { typedWords } from '../../../shared/typedWords';
import type { DriverRow } from '../types';
import type { FleetActions, FleetState } from '../useFleetApp';
import { BsnCoverNote } from '../../../shared/ui/IdNumberNote';

/**
 * A line under the driver in the pool, while a badge photo waits or was sent back, the driver said the one shown is not
 * them, or SeeBuyGet took it off; and (2026-12-06) when they have none at all, so their office knows counters see only the
 * name and plate. Nothing once counters show their photo.
 */
export function badgePhotoLine(d: DriverRow, t: Translate): { text: string; warn: boolean } | null {
  if (d.portraitSent) return { text: t('fleet.badgePhoto.rowWaiting', { date: formatDate(d.portraitSent.sentAt) }), warn: false };
  if (d.portraitDisputed) return { text: t('fleet.badgePhoto.rowDisputed'), warn: true };
  if (d.portraitRefusal) return { text: t('fleet.badgePhoto.rowRefused'), warn: true };
  if (d.portraitTakenOff && !d.portrait) return { text: t('fleet.badgePhoto.rowTakenOff'), warn: true };
  // The photo stays optional (the owner, 2026-12-05): said, not marked.
  if (!d.portrait) return { text: t('fleet.badgePhoto.rowNone'), warn: false };
  return null;
}

/**
 * 2026-12-06 — STOPPED BY SEEBUYGET STAFF (the owner: "fix all as recommended", the first): a line under the driver with when,
 * the words of staff, and how to answer; and what their chip says. Null when they are not stopped. Who of staff did it is never
 * sent to an office.
 */
export function stoppedLine(d: DriverRow, t: Translate): string | null {
  // 2027-01-01 — or the shift goes on until what is aboard is brought.
  return d.stoppedByStaff ? t(d.stoppedByStaff.bringsFirst ? 'fleet.drivers.stoppedBring' : 'fleet.drivers.stoppedRow', { date: formatDate(d.stoppedByStaff.at), reason: typedWords(d.stoppedByStaff.reason) }) : null;
}

/**
 * 2026-12-06 — THE DRIVERS COUNTERS SEE WITHOUT A FACE, AND WHOSE OFFICE CAN SEND ONE: no photo shown, none waiting with
 * SeeBuyGet, none the driver said is not them (SeeBuyGet decides that one first). A photo taken off or sent back counts: a new
 * one is sent the same way.
 */
export function withoutBadgePhoto(drivers: DriverRow[]): DriverRow[] {
  return drivers.filter((d) => !d.portrait && !d.portraitSent && !d.portraitDisputed);
}

/** 2026-12-06 — on the home screen: how many drivers have no badge photo, and the way to them. Nothing when none. */
export function NoBadgePhotoCard({ drivers, onOpen }: { drivers: DriverRow[]; onOpen: () => void }) {
  const t = useT();
  const n = withoutBadgePhoto(drivers).length;
  if (n === 0) return null;
  return (
    <Card
      title={t('fleet.badgePhoto.homeTitle')}
      aside={
        <Button variant="link" icon="person" full={false} onClick={onOpen}>
          {t('fleet.nav.drivers')}
        </Button>
      }
    >
      <p class="card__note">{t('fleet.badgePhoto.homeBody', { n })}</p>
    </Card>
  );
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
  const upheld = driver.portrait?.upheld;
  const disputed = driver.portraitDisputed;
  const takenOff = !driver.portrait && !disputed ? driver.portraitTakenOff : undefined;

  return (
    <Sheet open onClose={close} title={t('fleet.badgePhoto.title', { name: driver.displayName })}>
      <p class="card__note">{t('fleet.badgePhoto.lede')}</p>
      <BadgePhotoShown
        read={() => actions.badgePhotoShown(driver.did)}
        name={driver.displayName}
        version={`${driver.did}:${driver.portrait?.photoRef ?? ''}:${driver.portrait?.checkedAt ?? ''}:${upheld?.at ?? ''}:${disputed?.saidAt ?? ''}`}
        whenPhoto={upheld ? <Note tone="info" icon="info" title={t('fleet.badgePhoto.keptTitle')} detail={upheld.reason} /> : null}
      />
      {/* 2026-12-05 — the driver said "This is not me", or SeeBuyGet took the photo off: why, and how a new one comes. */}
      {disputed ? <Note tone="warn" icon="info" title={t('fleet.badgePhoto.disputedTitle')} detail={t('fleet.badgePhoto.disputed', { date: formatDate(disputed.saidAt) })} /> : null}
      {takenOff ? (
        <>
          <Note tone="warn" icon="info" title={t('fleet.badgePhoto.takenOffTitle')} detail={takenOff.reason} />
          <p class="card__note">{t('fleet.badgePhoto.takenOffNext')}</p>
        </>
      ) : null}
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
      <Button variant="link" icon="close" onClick={close}>
        {t('common.close')}
      </Button>
    </Sheet>
  );
}
