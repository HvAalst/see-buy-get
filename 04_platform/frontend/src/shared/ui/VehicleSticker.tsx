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
  const [blocked, setBlocked] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let current = true;
    setShown(null);
    setError(null);
    setRenewed(false);
    if (!sbg) return;
    void sbg.request((c) => c.GET('/v1/sbg/vehicles/{id}/sticker', { params: { path: { id: vehicleId } } })).then((r) => {
      if (!current) return;
      if (r.error) setError(r.error);
      else setShown(r.data as VehicleStickerShown);
    });
    return () => {
      current = false;
    };
  }, [sbg, vehicleId]);

  const renew = async () => {
    if (!sbg) return;
    setBusy(true);
    const r = await sbg.request((c) => c.POST('/v1/sbg/vehicles/{id}/sticker/renew', { params: { path: { id: vehicleId } } }));
    setBusy(false);
    setAsking(false);
    if (r.error) return setError(r.error);
    setShown(r.data as VehicleStickerShown);
    setRenewed(true);
  };

  if (error) return <ErrorNote error={error} />;
  if (!shown) return <p class="hint">{t('common.sticker.loading')}</p>;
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
          <Button variant="link" onClick={() => setAsking(false)}>
            {t('common.cancel')}
          </Button>
        </>
      ) : (
        <Button variant="link" full={false} onClick={() => setAsking(true)}>
          {t('common.sticker.renew')}
        </Button>
      )}
    </>
  );
}
