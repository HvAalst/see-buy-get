import { qrPayload } from '../qr';
import { QrBlock } from './QrBlock';
import { ReadAloud } from './ReadAloud';
import { useWakeLock } from '../wakeLock';

export interface CodeCardProps {
  /** Uppercase 14px label above the code. */
  label: string;
  /** The code itself — rendered 46px mono in brand blue, the rev-5 "moment of truth". */
  code: string;
  /** Read-aloud control text; the code is always spoken digit by digit. */
  sayLabel?: string;
  /**
   * Show the code as a scannable QR beside the digits. Rev 5 draws exactly this — a code
   * a person can read AND a machine can scan, because at a counter either one may be the
   * faster path. Give the payload kind; omit to render digits only.
   */
  scanAs?: 'collect' | 'parcel' | 'track';
  /** 2026-12-03 — the QR code's whole text, where the server made it (a bag's tag, its secret in it): drawn instead of
   *  one made from the code. */
  qr?: string;
  /** …and the check code printed under it, said under the code: typed with the number when a camera cannot read the QR. */
  checkLine?: string;
  /**
   * A longer code — a reference somebody reads to another person, not four digits. It is kept on ONE line at any
   * width, giving up size to do it: a code broken across two lines reads as two codes.
   */
  long?: boolean;
}

/**
 * The rev-5 code card: a 46px mono code in blue on a white card with a "Hear the code"
 * control — the one place the palette lets BLUE carry a number, because the code IS the
 * action. Spoken digit-by-digit ("4, 7, 2, 9"): a synthesiser reading "4729" as
 * four-thousand-something is useless to the person at the counter.
 */
export function CodeCard({ label, code, sayLabel = 'Hear the code', scanAs, long, qr, checkLine }: CodeCardProps) {
  // 2026-11-02 — a code somebody reads off this screen keeps it on while it shows (shared/wakeLock.ts).
  useWakeLock();
  const spoken = () => code.split('').join(', ');
  return (
    <section class={`codecard${long ? ' codecard--long' : ''}`} aria-label={`${label}: ${code.split('').join(' ')}`}>
      <div class={scanAs || qr ? 'codecard__row' : undefined}>
        <div>
          <p class="codecard__label">{label}</p>
          <p class="codecard__code">{code}</p>
          {checkLine ? <p class="codecard__label">{checkLine}</p> : null}
          <ReadAloud text={spoken} label={sayLabel} />
        </div>
        {qr || scanAs ? (
          <QrBlock value={qr ?? qrPayload(scanAs!, code)} size={116} label={`${label} as a scannable code`} />
        ) : null}
      </div>
    </section>
  );
}
