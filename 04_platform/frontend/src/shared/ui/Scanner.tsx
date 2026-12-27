import { cameraWrong, wentWrong } from '../steps';
import { useEffect, useRef, useState } from 'preact/hooks';
import { checkScan, kindWord, type ScanKind } from '../scan';
import { useT } from '../i18n';
import { signal } from '../feedback';
import { Icon } from './Icon';
import { useWakeLock } from '../wakeLock';
import { useBackLayer } from '../nav';

/** BarcodeDetector is not in the DOM lib types; the shape we use is tiny. */
interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
}
interface BarcodeDetectorCtor {
  new (opts?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}
/** The torch capability is not in lib.dom's MediaTrack types; read it through a cast. */
function trackHasTorch(track: MediaStreamTrack): boolean {
  try {
    return Boolean((track.getCapabilities?.() as { torch?: boolean } | undefined)?.torch);
  } catch {
    return false;
  }
}
function setTrackTorch(track: MediaStreamTrack, on: boolean): Promise<void> {
  return track.applyConstraints({ advanced: [{ torch: on }] } as unknown as MediaTrackConstraints);
}

export interface ScannerProps {
  open: boolean;
  /** The kind of code this field wants — a code of any other kind is rejected loudly. */
  expect: ScanKind;
  title: string;
  /**
   * Fired once, with the parsed value, on the first accepted read — or on every read, where `continuous`. Kept open, what it returns is
   * heard: 'wrong' sounds the refusal (a package of another load), 'quiet' sounds nothing (a code that says nothing here).
   */
  onResult: (value: string) => unknown;
  onClose: () => void;
  /**
   * 2026-12-08 — THE CAMERA STAYS OPEN (hub plan part 1, the sort floor): every accepted read is sent and the camera looks for
   * the next, until "Done scanning". The same code read again within a moment is the same label still in view, not a second.
   */
  continuous?: boolean;
  /** What the last read came to, said over the camera where it stays open (the bag to put the parcel in). */
  said?: string;
  /** 2026-12-24 — how far it is, where the screen knows better than a number of reads ("2 of 3 labels scanned"). */
  counted?: string;
  /** …and what the way out is called where there is no camera and nothing to type. */
  instead?: string;
}

/** The same code seen again this soon is the label still in front of the camera. */
const SAME_LABEL_MS = 2500;

type Phase = 'starting' | 'scanning' | 'denied' | 'unsupported';

/**
 * The camera scanner — the compendium's "camera opens instantly" for every scan step.
 *
 * Uses the platform BarcodeDetector, which ships on Chromium/Android — the exact "cheap
 * Android" this product targets. Where it is absent (iOS Safari, Firefox) a reader of our own
 * is fetched the first time it is needed (zxingDetector.ts, 2026-11-09 — the owner: "implement
 * the Iphone scan") and reads the same codes. Only where that cannot be had either (offline
 * before it was ever fetched) the overlay says so and points back to the keyboard: the field behind is always typeable, so a missing
 * camera is a slower path, never a dead end (a WS-UX non-negotiable). A read of the WRONG
 * kind of code fires the red signal and keeps scanning rather than filling the wrong box.
 *
 * The camera stream is the thing that must never leak: every exit path — a read, a close,
 * an unmount, a denied permission — runs through the same effect cleanup that stops every
 * track.
 */
export function Scanner({ open, expect, title, onResult, onClose, continuous = false, said, counted, instead }: ScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>('starting');
  const t = useT();
  const [mismatch, setMismatch] = useState<{ got: ScanKind | null } | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const torchTrackRef = useRef<MediaStreamTrack | null>(null);
  const [torchable, setTorchable] = useState(false);
  const [reads, setReads] = useState(0);
  const keepOpen = useRef(continuous);
  keepOpen.current = continuous;
  // 2026-11-02 — the screen stays on while the camera looks for a label (shared/wakeLock.ts).
  useWakeLock(open);
  // 2026-11-02 — the phone's Back puts the camera away, as it closes a sheet, instead of leaving the screen under it.
  useBackLayer(open, onClose);

  // Latest onResult/onClose without re-subscribing the camera effect (they are inline arrows).
  const cb = useRef({ onResult, onClose });
  cb.current = { onResult, onClose };

  useEffect(() => {
    if (!open) return;

    let stream: MediaStream | null = null;
    let interval: number | undefined;
    let done = false; // a single read wins; later frames are ignored
    let lastMismatchAt = 0;
    // When each code was last in view: a label often carries several, and all of them are read in every picture.
    const inView = new Map<string, number>();
    const restoreTo = document.activeElement as HTMLElement | null;

    const stop = () => {
      done = true;
      window.clearInterval(interval);
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
    };

    // Focus + Escape are set up FIRST, on every branch — the 'unsupported' fallback is a
    // real role=dialog too, so a browser without BarcodeDetector (iOS Safari/Firefox) must
    // still trap focus into it and honour Escape, or the fallback card is an unreachable,
    // un-dismissable overlay for a keyboard user.
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cb.current.onClose();
      }
    };
    document.addEventListener('keydown', onKey, true);

    const cleanup = () => {
      document.removeEventListener('keydown', onKey, true);
      stop();
      torchTrackRef.current = null;
      setTorchable(false);
      setTorchOn(false);
      setMismatch(null);
      setReads(0);
      setPhase('starting');
      restoreTo?.focus?.();
    };

    const detectorCtor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;

    (async () => {
      // 2026-11-09 — no reader in the browser (an iPhone, Firefox): ours, fetched now and kept after. Not to be had
      // (offline the first time): the keyboard, as before.
      let fallback: BarcodeDetectorLike | null = null;
      if (!detectorCtor) {
        try {
          const { createFallbackDetector } = await import('./zxingDetector');
          fallback = createFallbackDetector() as BarcodeDetectorLike;
        } catch {
          if (!done) setPhase('unsupported');
          wentWrong('CAMERA_NO_READER');
          return;
        }
        if (done) return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (done) {
          // The sheet was closed before the permission resolved — do not leak the stream.
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        video.srcObject = stream;
        video.setAttribute('playsinline', 'true');
        video.muted = true;
        await video.play().catch(() => undefined);
        setPhase('scanning');

        const track = stream.getVideoTracks()[0];
        if (track && trackHasTorch(track)) {
          torchTrackRef.current = track;
          setTorchable(true);
        }

        // Round 19 — and the GS1-128 barcode on a load's package (Code 128), where the phone can read one: an SSCC
        // scanned here finds its load (ScanField). A phone that reads QR only still reads every code we print.
        const supported = detectorCtor ? ((await detectorCtor.getSupportedFormats?.().catch(() => undefined)) ?? []) : [];
        const detector = fallback ?? new detectorCtor!({ formats: ['qr_code', ...(supported.includes('code_128') ? ['code_128'] : [])] });
        interval = window.setInterval(async () => {
          if (done || !videoRef.current) return;
          let codes: DetectedBarcode[] = [];
          try {
            codes = await detector.detect(videoRef.current);
          } catch {
            return; // a frame that is not ready yet — try the next tick
          }
          // detect() is async: the scanner may have CLOSED (X / Escape / unmount ran stop())
          // or a slower overlapping tick may already have won while we awaited. Without this
          // re-check, a frame decoded after close injects a value and fires onResult/onClose
          // a second time — a phantom read and a double submit.
          if (done) return;
          for (const code of codes) {
            const { value, mismatch: wrong, scannedKind } = checkScan(code.rawValue, expect);
            if (value && keepOpen.current) {
              // Kept open: sent, and the next label looked for. The same one still in view is not read twice.
              const now = Date.now();
              const before = inView.get(value);
              inView.set(value, now);
              if (before !== undefined && now - before < SAME_LABEL_MS) continue;
              const came = cb.current.onResult(value);
              setMismatch(null);
              if (came !== 'quiet') signal(came === 'wrong' ? 'error' : 'ok');
              setReads((n) => n + 1);
              continue;
            }
            if (value) {
              done = true;
              signal('ok');
              stop();
              cb.current.onResult(value);
              cb.current.onClose();
              return;
            }
            if (wrong && Date.now() - lastMismatchAt > 1400) {
              lastMismatchAt = Date.now();
              signal('error');
              setMismatch({ got: scannedKind });
              wentWrong('SCANNED_ANOTHER_CODE');
            }
          }
        }, 220);
      } catch (e) {
        if (!done) setPhase('denied');
        wentWrong(cameraWrong(e));
      }
    })();

    return cleanup;
  }, [open, expect]);

  if (!open) return null;

  const toggleTorch = () => {
    const track = torchTrackRef.current;
    if (!track) return;
    const next = !torchOn;
    void setTrackTorch(track, next)
      .then(() => setTorchOn(next))
      .catch(() => undefined);
  };

  return (
    <div class="scanner" role="dialog" aria-modal="true" aria-label={title} ref={panelRef} tabIndex={-1}>
      <video ref={videoRef} class="scanner__video" aria-hidden="true" />

      <div class="scanner__top">
        <span class="scanner__title">{title}</span>
        <button type="button" class="scanner__x" onClick={onClose} aria-label={t('common.scan.close')}>
          <Icon name="close" size={26} />
        </button>
      </div>

      {phase === 'scanning' ? (
        <>
          <div class="scanner__reticle" aria-hidden="true" />
          <p class="scanner__hint" role="status">
            {mismatch ? t('common.scan.wrongKind', { got: t(kindWord(mismatch.got)), want: t(kindWord(expect)) }) : continuous && reads ? (said ?? t('common.scan.next')) : t('common.scan.pointAt')}
          </p>
          {continuous ? (
            <div class="scanner__more">
              <p class="scanner__count" aria-live="polite">
                {counted ?? (reads ? t('common.scan.count', { count: reads }) : t('common.scan.next'))}
              </p>
              <button type="button" class="btn btn--primary" onClick={onClose}>
                <span>{t('common.scan.done')}</span>
              </button>
            </div>
          ) : null}
          {torchable ? (
            <button type="button" class={`scanner__torch${torchOn ? ' scanner__torch--on' : ''}`} onClick={toggleTorch} aria-pressed={torchOn}>
              <Icon name="power" size={20} />
              <span>{torchOn ? t('common.scan.lightOff') : t('common.scan.lightOn')}</span>
            </button>
          ) : null}
        </>
      ) : null}

      {phase === 'starting' ? <p class="scanner__hint" role="status">{t('common.scan.opening')}</p> : null}

      {phase === 'denied' || phase === 'unsupported' ? (
        <div class="scanner__fallback" role="alert">
          <Icon name="camera" size={40} class="scanner__fallback-ic" />
          <p class="scanner__fallback-t">{phase === 'denied' ? t('common.scan.blocked') : t('common.scan.needsConnection')}</p>
          <p class="scanner__fallback-s">
            {phase === 'denied' ? t('common.scan.blockedHow') : t('common.scan.needsConnectionHow')}
          </p>
          <button type="button" class="btn btn--primary btn--full" onClick={onClose}>
            <span>{instead ?? t('common.scan.typeInstead')}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
