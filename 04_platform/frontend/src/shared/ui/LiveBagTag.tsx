import { useEffect, useRef, useState } from 'preact/hooks';
import type { SbgError } from '../../lib/sbg';
import { useT } from '../i18n';
import { checkPrinted } from '../sticker';
import { Abbreviated } from './Abbr';
import { Button } from './Button';
import { CodeCard } from './CodeCard';
import { ErrorNote, Note, refusalSentence } from './ErrorNote';
import { Icon, type IconName } from './Icon';

/** A bag's tag as a screen shows it (the server's BagStickerView): its QR code changes every 30 seconds. */
export interface LiveTag {
  code: string;
  qr: string;
  check: string;
  /** When the server makes the next one — by the server's clock, which this phone's may not match. */
  changesAt?: string;
  typingClosed?: boolean;
}

/** How a screen asks for it: the client's answer as it came (null where there is no client yet). */
export type LiveTagRead = (code: string) => Promise<{ data: unknown; error: SbgError | null } | null>;

/**
 * Asked again this often, by this phone's own timer: twice in each 30-second window, so the code on the screen is never far
 * behind the server's — whatever this phone's clock says the time is.
 */
export const LIVE_TAG_EVERY_MS = 15_000;
/**
 * A code shown this long without a new one may have run out (its own 30 seconds and the 45 after): a driver's scan of it
 * then counts only where their phone shows them at the bag, as a printed tag does.
 */
export const LIVE_TAG_STALE_MS = 45_000;

/** A refusal: the server's answer about the bag (not here any more, not yours), not a missing connection. */
function refusedNow(e: SbgError): boolean {
  return e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 408 && e.status !== 429;
}

export interface LiveBagTagProps {
  /** The bag's number. */
  code: string;
  read: LiveTagRead;
  /** Above the number on the card. */
  label: string;
  sayLabel?: string;
  /**
   * The driver's own phone, showing a bag it carries to the shop or hub it hands it to: a counter takes a code that ran out
   * too, so one shown without signal stays, and nothing is said about the 30 seconds.
   */
  carried?: boolean;
  /** The console's look (the Business app): its notes and button, never a phone app's. */
  console?: boolean;
  /** Told when the server refuses (the bag is not here any more): the caller may go back to its list. */
  onRefused?: (error: SbgError) => void;
}

/**
 * 2026-12-04 — A BAG'S TAG ON THE SCREEN OF WHOEVER HOLDS IT (the owner: "I love the idea of point 1 and 2"): a shop, a hub,
 * a store's dock or a business's own place shows the driver taking the bag a QR code that changes every 30 seconds, and the
 * check code under it. A photo of the printed tag counts for a driver only where their phone shows them at the bag; a
 * photo of this screen is dead within a minute, so scanned off the screen it counts wherever the driver's phone is.
 *
 * Asked again every 15 seconds and when signal comes back. With no signal the last code stays on the screen, and after 45
 * seconds it says the code could not change, so the driver's scan counts only at the bag. A refusal (the bag left, or is
 * not this place's) is said in the server's words and asks no more. The driver's own phone (`carried`) shows the bag it
 * carries the same way, for the counter it hands the bag to.
 */
export function LiveBagTag({ code, read, label, sayLabel, carried = false, console: inConsole = false, onRefused }: LiveBagTagProps) {
  const t = useT();
  const [tag, setTag] = useState<LiveTag | null>(null);
  const [gotAt, setGotAt] = useState(0);
  const [failed, setFailed] = useState<SbgError | null>(null);
  const [refusal, setRefusal] = useState<SbgError | null>(null);
  const [asked, setAsked] = useState(0);
  const told = useRef(onRefused);
  told.current = onRefused;
  const reader = useRef(read);
  reader.current = read;

  useEffect(() => {
    setTag(null);
    setGotAt(0);
    setFailed(null);
    setRefusal(null);
  }, [code]);

  useEffect(() => {
    if (!code || refusal) return;
    let current = true;
    let busy = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => {
      if (busy) return;
      busy = true;
      clearTimeout(timer);
      const r = await reader.current(code).catch(() => null);
      busy = false;
      if (!current) return;
      const got = r && !r.error ? (r.data as LiveTag | null) : null;
      if (got?.qr && got.check) {
        setTag(got);
        setGotAt(Date.now());
        setFailed(null);
      } else if (r?.error && refusedNow(r.error)) {
        setRefusal(r.error);
        told.current?.(r.error);
        return;
      } else if (r?.error) {
        setFailed(r.error);
      }
      timer = setTimeout(() => void ask(), LIVE_TAG_EVERY_MS);
    };
    void ask();
    const again = () => void ask();
    globalThis.addEventListener?.('online', again);
    return () => {
      current = false;
      clearTimeout(timer);
      globalThis.removeEventListener?.('online', again);
    };
  }, [code, asked, refusal]);

  const stale = !carried && Boolean(tag && failed) && Date.now() - gotAt > LIVE_TAG_STALE_MS;
  const note = (icon: IconName, words: string) =>
    inConsole ? (
      <p class="cnote" role="status">
        <Icon name={icon} size={16} /> {words}
      </p>
    ) : (
      <Note tone="warn" icon={icon} title={words} />
    );

  return (
    <>
      <CodeCard
        label={label}
        code={tag?.code ?? code}
        {...(tag ? { qr: tag.qr, checkLine: t('common.sticker.checkLine', { check: checkPrinted(tag.check) }) } : {})}
        {...(sayLabel ? { sayLabel } : {})}
      />
      {refusal ? (
        inConsole ? (
          <p class="cerr" role="alert">
            <Abbreviated text={refusalSentence(refusal)} />
          </p>
        ) : (
          <ErrorNote error={refusal} asSaid />
        )
      ) : !tag && failed ? (
        <>
          {note('offline', t('common.sticker.tagNotLoaded'))}
          {inConsole ? (
            <button type="button" class="cbtn cbtn--sm" onClick={() => setAsked((n) => n + 1)}>
              {t('common.retry')}
            </button>
          ) : (
            <Button variant="link" icon="refresh" full={false} onClick={() => setAsked((n) => n + 1)}>
              {t('common.retry')}
            </Button>
          )}
        </>
      ) : !tag ? (
        <p class={inConsole ? 'chint' : 'hint'}>{t('common.sticker.tagLoading')}</p>
      ) : (
        <>
          {carried ? null : <p class={inConsole ? 'chint' : 'hint'}>{t('common.sticker.liveHint')}</p>}
          {stale ? note('offline', t('common.sticker.liveStale')) : null}
          {/* Five wrong codes closed typing its number: the driver scans the QR code above instead. */}
          {tag.typingClosed ? note('lock', t('common.sticker.bagClosedNow')) : null}
        </>
      )}
    </>
  );
}
