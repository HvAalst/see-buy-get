import { useEffect, useRef, useState } from 'preact/hooks';
import type { SbgClient, SbgError } from '../../lib/sbg';
import { useT } from '../i18n';
import { printQrSheet } from '../print-qr';
import { checkPrinted } from '../sticker';
import { Button } from './Button';
import { ErrorNote, Note } from './ErrorNote';
import { QrBlock } from './QrBlock';

/** What the server gives the vehicle's owner to print (backend VehicleStickerView). */
export interface VehicleStickerShown {
  vehicleId: string;
  plate: string;
  code: string;
  qr: string;
  check: string;
  typingClosed: boolean;
}

export interface VehicleStickerProps {
  sbg: SbgClient | null;
  vehicleId: string;
  plate: string;
  /** Under the code on the printed sheet: where it goes, what it does — in the caller's own words. */
  printNote: string;
  /** The QR code's name for a screen reader. */
  qrLabel: string;
  printLabel: string;
  printBlocked: string;
}

/**
 * 2026-12-03 — A VEHICLE'S DASHBOARD STICKER, AS ITS OWNER PRINTS IT (a fleet's office; a courier for their own): the QR
 * code with the vehicle's secret in it, the number under it, and the check code under that (the owner: "a QR and a code
 * that needs to match"). Read from the server each time it is opened — never kept on the phone — and made anew on
 * request, which stops the sticker printed before. Typing closed for it after five wrong check codes is said here, with
 * what to do.
 */
export function VehicleSticker({ sbg, vehicleId, plate, printNote, qrLabel, printLabel, printBlocked }: VehicleStickerProps) {
  const t = useT();
  const [shown, setShown] = useState<VehicleStickerShown | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [renewed, setRenewed] = useState(false);
  // 2026-12-04 — a renewal that failed is said under its button, with the sticker still shown (the review of 12-04).
  const [renewError, setRenewError] = useState<SbgError | null>(null);
  const [blocked, setBlocked] = useState(false);
  // 2026-12-04 — A NEW STICKER ASKED FOR, AND NO ANSWER (the review of 12-04): it may have been made, and the one shown is
  // then dead — so nothing is shown to print until the sticker in force is read again, by a tap or when there is signal.
  // Holds the QR code shown before, to tell whether the new one was made.
  const [doubt, setDoubt] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const read = () => (sbg ? sbg.request((c) => c.GET('/v1/sbg/vehicles/{id}/sticker', { params: { path: { id: vehicleId } } })) : null);

  useEffect(() => {
    let current = true;
    setShown(null);
    setError(null);
    setRenewed(false);
    setRenewError(null);
    setDoubt(null);
    void read()?.then((r) => {
      if (!current) return;
      if (r.error) setError(r.error);
      else setShown(r.data as VehicleStickerShown);
    });
    return () => {
      current = false;
    };
  }, [sbg, vehicleId]);

  /** The sticker in force, read after a new one went unanswered: shown again, and said new when it changed. */
  const settle = (before: string) => {
    void read()?.then((again) => {
      if (again.error) return;
      const fresh = again.data as VehicleStickerShown;
      setShown(fresh);
      setDoubt(null);
      setRenewed(Boolean(before) && fresh.qr !== before);
    });
  };
  useEffect(() => {
    if (doubt === null) return;
    const again = () => settle(doubt);
    globalThis.addEventListener?.('online', again);
    return () => globalThis.removeEventListener?.('online', again);
  }, [doubt]);

  const renew = async () => {
    if (!sbg) return;
    const before = shown?.qr ?? '';
    setBusy(true);
    const r = await sbg.request((c) => c.POST('/v1/sbg/vehicles/{id}/sticker/renew', { params: { path: { id: vehicleId } } }));
    setBusy(false);
    setAsking(false);
    if (r.error) {
      // No answer (no signal, or the server did not answer) may still mean it was made: the one in force is read again.
      if (r.error.status === 0 || r.error.status === 502 || r.error.status === 503 || r.error.status === 504) {
        setRenewError(null);
        setDoubt(before);
        settle(before);
        return;
      }
      setRenewError(r.error);
      return;
    }
    setRenewError(null);
    setShown(r.data as VehicleStickerShown);
    setRenewed(true);
  };

  if (error) return <ErrorNote error={error} />;
  if (!shown) return <p class="hint">{t('common.sticker.loading')}</p>;
  if (doubt !== null)
    return (
      <>
        <Note tone="warn" icon="offline" title={t('common.sticker.renewUnknown')} />
        <Button variant="outline" chevron={false} onClick={() => settle(doubt)}>
          {t('common.retry')}
        </Button>
      </>
    );
  const checkLine = t('common.sticker.checkLine', { check: checkPrinted(shown.check) });
  return (
    <>
      {renewed ? <Note tone="ok" icon="check" title={t('common.sticker.renewed')} /> : null}
      {shown.typingClosed ? <Note tone="warn" icon="lock" title={t('common.sticker.closedNow')} /> : null}
      <div ref={box}>
        <QrBlock value={shown.qr} size={196} caption={shown.code} label={qrLabel} />
      </div>
      <p class="t-body">
        <strong>{checkLine}</strong>
      </p>
      <p class="hint">{t('common.sticker.checkWhy')}</p>
      <Button
        variant="outline"
        chevron={false}
        onClick={() => {
          const svg = box.current?.querySelector('svg') ?? null;
          setBlocked(!printQrSheet({ title: plate, caption: shown.code, checkLine, note: printNote, svg }));
        }}
      >
        {printLabel}
      </Button>
      {blocked ? <p class="hint">{printBlocked}</p> : null}
      {asking ? (
        <>
          <Note tone="warn" icon="warning" title={t('common.sticker.renewTitle', { plate })} detail={t('common.sticker.renewBody')} />
          <Button chevron={false} busy={busy} onClick={() => void renew()}>
            {t('common.sticker.renewYes')}
          </Button>
          <Button variant="link" icon="close" onClick={() => setAsking(false)}>
            {t('common.cancel')}
          </Button>
        </>
      ) : (
        <Button variant="link" icon="badge" full={false} onClick={() => setAsking(true)}>
          {t('common.sticker.renew')}
        </Button>
      )}
      {renewError ? <ErrorNote error={renewError} onRetry={() => void renew()} retryLabel={t('common.retry')} /> : null}
    </>
  );
}
