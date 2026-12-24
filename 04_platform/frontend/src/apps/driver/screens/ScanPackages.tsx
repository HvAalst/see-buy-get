import { useRef, useState } from 'preact/hooks';
import { primeAudio } from '../../../shared/feedback';
import { useT } from '../../../shared/i18n';
import { allScanned, numbersSaid, readLabel, toScan, type LabelCodes } from '../../../shared/packageScan';
import { Button, Note } from '../../../shared/ui';
import { Scanner } from '../../../shared/ui/Scanner';
import type { Claimable } from '../types';

/** What was just read is left on the screen this long before a code that says nothing may take its place. */
const SAID_MS = 3000;

export interface ScanProps {
  claim: Claimable;
  /** The driver's other loads: a label of one of them is named by its code. */
  claims: readonly Claimable[];
  scanned: number[];
  onScanned: (numbers: number[]) => void;
  disabled?: boolean;
}

/**
 * 2026-12-24 — THE LABELS SCANNED, one after another with the camera kept open: which packages were read, which not yet, and at once — in
 * words, with the sound of a refusal — a package of another load. It closes by itself when every one was read. It never stops the goods:
 * a label that cannot be read is counted or checked by hand, and the consignment note says which it was (backend package-scan.ts).
 */
export function ScanPackages({ claim, claims, scanned, onScanned, disabled }: ScanProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [said, setSaid] = useState<{ words: string; detail?: string; wrong?: boolean } | null>(null);
  // Two labels can be in one picture: the second is read before the screen was drawn again with the first.
  const kept = useRef(scanned);
  kept.current = scanned;
  const saidAt = useRef(0);
  const labels = claim.labels;
  if (!labels) return null;
  const atPickup = claim.status === 'claimed';
  const one = labels.expected === 1;
  const all = allScanned(labels, scanned);
  const ask = one ? t('driver.scan.openOne') : t('driver.scan.open', { n: labels.expected });
  const left = toScan(labels, scanned);

  const say = (next: { words: string; detail?: string; wrong?: boolean }) => {
    saidAt.current = Date.now();
    setSaid(next);
  };
  /** Said only where nothing else was just now: the label's other barcodes are in the same picture. */
  const mention = (words: string) => {
    if (Date.now() - saidAt.current > SAID_MS) say({ words });
    return 'quiet';
  };
  const read = (raw: string) => {
    const r = readLabel(raw, labels, claims.filter((c) => c.ref !== claim.ref));
    if (r.is === 'none') return mention(t('driver.scan.notOurs'));
    if (r.is === 'unnumbered') {
      say({ words: t('driver.scan.unnumbered'), detail: t('driver.scan.unnumberedDetail'), wrong: true });
      return 'wrong';
    }
    if (r.is === 'other') {
      const words = r.load?.code ? (r.load.forName ? t('driver.scan.otherFor', { code: r.load.code, name: r.load.forName }) : t('driver.scan.otherOf', { code: r.load.code })) : t('driver.scan.other');
      say({ words, detail: t(atPickup ? 'driver.scan.otherPickup' : 'driver.scan.otherDoor'), wrong: true });
      return 'wrong';
    }
    if (kept.current.includes(r.no)) return mention(t('driver.scan.again', { no: r.no }));
    const next = [...kept.current, r.no].sort((a, b) => a - b);
    kept.current = next;
    say({ words: t('driver.scan.ok', { no: r.no }) });
    onScanned(next);
    if (allScanned(labels, next)) {
      setOpen(false);
      setSaid(null);
    }
    return undefined;
  };
  const progress = left?.length ? t('driver.scan.progress', { done: scanned.length, n: labels.expected, left: numbersSaid(left) }) : t('driver.scan.progressCount', { done: scanned.length, n: labels.expected });

  return (
    <div class="scanpk">
      {all ? (
        <Note tone="ok" icon="check" title={one ? t('driver.scan.allOne') : t('driver.scan.all', { n: labels.expected })} />
      ) : (
        <>
          <Button
            variant="outline"
            icon="scan"
            chevron={false}
            disabled={disabled}
            onClick={() => {
              primeAudio(); // the beep of a read, allowed by this tap
              setSaid(null);
              setOpen(true);
            }}
          >
            {scanned.length ? t('driver.scan.rest') : ask}
          </Button>
          <p class="hint" role="status">
            {scanned.length ? progress : t(one ? 'driver.scan.hintOne' : atPickup ? 'driver.scan.hintPickup' : 'driver.scan.hintDoor')}
          </p>
        </>
      )}
      {said?.wrong ? <Note tone="warn" icon="warning" title={said.words} detail={said.detail} /> : null}
      <Scanner open={open} expect="load" title={ask} continuous said={said ? [said.words, said.detail].filter(Boolean).join('. ') : undefined} counted={progress} instead={t('driver.scan.instead')} onClose={() => setOpen(false)} onResult={read} />
    </div>
  );
}

/** At the door: the labels of a load of several packages, each scanned or said to be checked — or null where it is one, or not labelled. */
export const doorLabels = (c: Pick<Claimable, 'status' | 'labels'> | null | undefined): LabelCodes | null => (c?.status === 'in_transit' && c.labels && c.labels.expected > 1 ? c.labels : null);

/** One package, or one taken over: the scan offered, never asked for. */
export function ScanOne(props: ScanProps) {
  if (!props.claim.labels) return null;
  return (
    <div class="field" style="margin-top:14px">
      <ScanPackages {...props} />
    </div>
  );
}

/** Each package scanned as it is handed over — or, where a label cannot be read, the others said to be checked by hand. */
export function ScanAtDoor({ byHand, setByHand, ...props }: ScanProps & { byHand: boolean; setByHand: (on: boolean) => void }) {
  const t = useT();
  const labels = props.claim.labels;
  if (!labels) return null;
  return (
    <div class="field" style="margin-top:14px">
      <span class="field__label">{t('driver.scan.doorTitle')}</span>
      <ScanPackages {...props} />
      {!allScanned(labels, props.scanned) ? (
        <label class="checkline">
          <input type="checkbox" checked={byHand} disabled={props.disabled} onChange={(e) => setByHand(e.currentTarget.checked)} />
          <span>{t(props.scanned.length ? 'driver.scan.othersByHand' : 'driver.scan.allByHand')}</span>
        </label>
      ) : null}
    </div>
  );
}
