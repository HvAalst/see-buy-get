import { useEffect, useRef, useState } from 'preact/hooks';
import type { SbgError } from '../../lib/sbg';
import { useT } from '../i18n';
import { stickerScanned } from '../sticker';
import { ErrorNote } from './ErrorNote';
import { Icon } from './Icon';

/** Who a badge is, as a counter is shown it once the driver's pass is proved (the server's BadgeHolderView). */
export interface BadgeHolderShown {
  badgeId: string;
  name: string;
  /** The plate of the vehicle of their shift. */
  plate?: string;
  /** Their badge photo, small, as a data URL: absent when their fleet added none. */
  photo?: string;
  /** A bus driver on SeeBuyGet's list for a route, who has no app and so no photo. */
  corridor?: boolean;
}

/** How a screen asks: the client's answer as it came (null where there is no client yet). */
export type BadgeRead = (shown: string) => Promise<{ data: unknown; error: SbgError | null } | null>;

/** Waited after the last key before a pass is read: a handheld scanner types a whole QR code well within it. */
export const BADGE_READ_WAIT_MS = 400;

/**
 * Whether what is in a badge field is a whole pass, worth asking about: the QR code off the driver's phone (the shift's
 * secret after it), or a badge with the six digits of the code under it. A badge number on its own, or digits still being
 * typed, is not asked about — and so not counted as a wrong code either.
 */
export function passWhole(shown: string | null | undefined): boolean {
  const s = stickerScanned(shown);
  return Boolean(s.qr) || /^[A-Z0-9][A-Z0-9-]*-\d{6}$/i.test(s.code);
}

/** A refusal: the server's answer about this pass (a wrong code, not on shift), not a missing connection. */
function refusedNow(e: SbgError): boolean {
  return e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 408 && e.status !== 429;
}

/** No answer came (no signal, or the server out of reach): asked again when signal comes back. */
function noAnswer(e: SbgError): boolean {
  return e.status === 0 || e.status === 408 || (e.status >= 502 && e.status <= 504);
}

export interface BadgeHolderProps {
  /** What is in the badge field now, scanned or typed. */
  shown: string;
  read: BadgeRead | null | undefined;
}

/**
 * 2026-12-04 — WHO A BADGE IS, under the field a counter scans it into (the owner: "go ahead with your suggestions"): once a
 * whole pass is there, the driver's badge photo, their name and the plate of the vehicle of their shift, so whoever hands a
 * parcel or a bag over sees who they hand it to — a pass read out over the phone, or a badge lent to somebody else, shows a
 * face that is not the one at the counter. It only informs: the hand-over is still the screen's own button, and the server
 * proves the pass again there. A wrong code is said here in the server's words, before anything is handed. Nothing of it is
 * kept on the phone; with no signal it says so, and asks again when signal comes back.
 */
export function BadgeHolder({ shown, read }: BadgeHolderProps) {
  const t = useT();
  const pass = passWhole(shown) ? shown.trim() : '';
  const [holder, setHolder] = useState<BadgeHolderShown | null>(null);
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  const [offline, setOffline] = useState(false);
  const [asking, setAsking] = useState(false);
  const reader = useRef(read);
  reader.current = read;
  const canRead = Boolean(read);

  useEffect(() => {
    setHolder(null);
    setRefusal(null);
    setOffline(false);
    setAsking(false);
    if (!pass || !reader.current) return;
    let current = true;
    let lost = false;
    const ask = async () => {
      setAsking(true);
      const r = await (reader.current?.(pass) ?? Promise.resolve(null)).catch(() => null);
      if (!current) return; // the field moved on: this answer is about another pass
      setAsking(false);
      const got = r && !r.error ? (r.data as BadgeHolderShown | null) : null;
      lost = !got && (!r || (r.error ? noAnswer(r.error) : false));
      setOffline(lost);
      if (got?.name) setHolder(got);
      else if (r?.error && refusedNow(r.error)) setRefusal(r.error);
      // Anything else (a busy door, a sign-in run out) shows nothing here: the hand-over says its own answer.
    };
    const timer = setTimeout(() => void ask(), BADGE_READ_WAIT_MS);
    const again = () => {
      if (current && lost) void ask();
    };
    globalThis.addEventListener?.('online', again);
    return () => {
      current = false;
      clearTimeout(timer);
      globalThis.removeEventListener?.('online', again);
    };
  }, [pass, canRead]);

  if (!pass) return null;
  if (refusal) return <ErrorNote error={refusal} asSaid />;
  if (offline) {
    return (
      <p class="hint" role="status">
        {t('common.badgeHolder.noSignal')}
      </p>
    );
  }
  if (!holder) {
    return asking ? (
      <p class="hint" role="status">
        {t('common.badgeHolder.reading')}
      </p>
    ) : null;
  }
  // Only a picture carried in the answer itself: nothing is fetched from anywhere else.
  const photo = holder.photo?.startsWith('data:image/') ? holder.photo : undefined;
  return (
    <div class="badgeholder" role="status">
      <span class="badgeholder__face">
        {photo ? <img src={photo} alt={t('common.badgeHolder.photoAlt', { name: holder.name })} /> : <Icon name="person" size={40} />}
      </span>
      <span class="badgeholder__body">
        <span class="badgeholder__name">{holder.name}</span>
        {holder.plate ? <span class="badgeholder__s">{t('common.badgeHolder.vehicle', { plate: holder.plate })}</span> : null}
        {holder.corridor ? (
          <span class="badgeholder__s">{t('common.badgeHolder.corridor')}</span>
        ) : !photo ? (
          <span class="badgeholder__s">{t('common.badgeHolder.noPhoto')}</span>
        ) : null}
        <span class="badgeholder__ask">{t('common.badgeHolder.check')}</span>
      </span>
    </div>
  );
}
