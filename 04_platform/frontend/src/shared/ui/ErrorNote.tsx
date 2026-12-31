import { Abbreviated } from './Abbr';
import type { ComponentChildren } from 'preact';
import { presentationFor, type SbgError } from '../../lib/sbg';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { isUploadRefusal, refusalWords, type UploadKind } from '../upload';
import { t, useT, type MessageKey } from '../i18n';
import { bsnRefused } from '../idNumbers';
import { useSignInDoor } from '../signInAgain';

/**
 * The read-aloud keys a refusal can be said by, each a word in the reader’s language (catalogs/en.ts, `error.*`).
 *
 * `presentationFor(code)` gives an icon, a tone and a `say` key. The key is what an audio clip is filed under; until the
 * clips ship, its word is the text the clip will say. Going through the key (and not through `error.detail`) is the
 * point: the server’s detail is developer English — "Offer has lapsed (auto-ignored)", "Driver is not currently coupled
 * to a vehicle" — and dumping it on a driver is the failure mode this contract exists to stop.
 *
 * 2026-12-08 — the sentences were English here, to every reader of every app whatever language they had chosen (the second
 * review of W1). They are words now, in five languages, each with the note on why it says what it says; a say-key with no
 * word of its own says the generic one, as before.
 */
const SAYS: ReadonlySet<string> = new Set<MessageKey>([
  'error.generic',
  'error.offline',
  'error.offline_needed',
  'error.slow_network',
  'error.update_app',
  'error.too_late',
  'error.not_now',
  'error.hours_exceeded',
  'error.too_heavy',
  'error.not_a_tester',
  'error.site_too_small',
  'error.no_room',
  'error.invoice_details',
  'error.carrier_not_trading',
  'error.reason_required',
  'error.already_registered',
  'error.vehicle_capability',
  'error.cargo_incompatible',
  'error.checklist',
  'error.receiver',
  'error.pod_photo',
  'error.no_fragile',
  'error.not_found',
  'error.wrong_code',
  'error.wrong_destination',
  'error.code_locked',
  'error.not_near',
  'error.held',
  'error.wrong_sign_in',
  'error.pin_digits',
  'error.device_new',
  'error.unlock_off',
  'error.unlock_failed',
  'error.pin_locked',
  'error.pin_wrong',
  'error.password_wrong',
  'error.driver_pass',
  'error.vehicle_check',
  'error.password_locked',
  'error.password_short',
  'error.password_guessable',
  'error.secret_wrong',
  'error.pin_guessable',
  'error.role_not_held',
  'error.phone_invalid',
  'error.phone_not_served',
  'error.sms_not_sent',
  'error.country_not_open',
  'error.agreement',
  'error.verify_phone',
  'error.verify_email',
  'error.bag_full',
  'error.already_in_bag',
  'error.staging_full',
  'error.shelf_full',
  'error.manifest_incomplete',
  'error.parcel_lost',
  'error.photo_too_large',
  'error.photo_type',
  'error.photo_expired',
  'error.photo_locked',
  'error.sign_in',
  'error.not_allowed',
  'error.slow_down',
  'error.check_fields',
  'error.locked',
  'error.top_up',
  'error.unpaid',
  'error.wrong_place',
  'error.photo_needed',
  'error.needs_dedicated',
  'error.price_changed',
]);

/** Codes that deserve their own sentence, more specific than the shared say-key. */
const OVERRIDE: Partial<Record<string, MessageKey>> = {
  NOT_COUPLED: 'error.not_coupled',
  ALREADY_COUPLED: 'error.already_coupled',
  CARRIER_NOT_TRADING: 'error.carrier_not_trading', // the detail names the reason
  REASON_REQUIRED: 'error.reason_required',
  CANNOT_COUPLE: 'error.cannot_couple', // FP4 — the detail names the paper, or the status
  BAG_RESERVED: 'error.bag_reserved',
  CONFLICT: 'error.conflict',
  INTERNAL: 'error.internal',
};

/**
 * Refusals whose one useful fact only the server has — how long a lock has left to run. Its sentence was written
 * for the person reading it and IS the message; the shared line could only say "for now".
 */
// NEW_LABEL (2026-10-27): which new label goes over the old one is the server's to say — a parcel called off at a hub.
// SET_ASIDE: which load's driver the box waits for, and where — a store's parcel called off at a hub, going to its door.
// NOT_NEAR and CHECK_CODE_WRONG (2026-12-03): how far from the bag or vehicle, and whose sticker — the server's to say.
// UNIT_HELD (2026-12-04): what was found, where, and that it is held — on every screen, not only those that ask (asSaid).
// DRIVER_OFF_ROAD (2026-12-07): why a driver takes on nothing new, in the reader's language and voice — the driver, their office
// by name, or only "cannot now" across a counter.
// SAID (2026-12-08): not the server's — a refusal the app has already said in the reader's words (saidError, lib/sbg/errors.ts).
const SERVER_SAYS = new Set<string>(['PASSWORD_LOCKED', 'LINK_PENDING', 'LINK_EXPIRED','PARCEL_LOST', 'COUNTRY_NOT_OPEN', 'AGREEMENT_REQUIRED', 'NEW_LABEL', 'SET_ASIDE', 'NOT_NEAR', 'CHECK_CODE_WRONG', 'UNIT_HELD', 'DRIVER_OFF_ROAD', 'INVOICE_DETAILS_NEEDED', 'SAID']);

export function errorSentence(error: SbgError): string {
  // A FILE refused for its size or its kind: said with the size and the most where the server gave them (2026-11-02).
  const file = refusalWords(error);
  if (file) return file;
  if (SERVER_SAYS.has(error.code) && error.detail?.trim()) return error.detail.trim();
  // 2026-12-23 — no code can be texted here at all: the server says what works meanwhile. "Try again in a little while" sent people round
  // in a circle for a text that was not coming.
  if (error.code === 'SMS_NOT_SENT' && (error.params as { reason?: unknown } | undefined)?.reason === 'no_texts' && error.detail?.trim()) return error.detail.trim();
  // 2026-12-05 — a number refused as a Dutch citizen service number: what to type instead is the server's sentence.
  if (bsnRefused(error) && error.detail?.trim()) return error.detail.trim();
  const say = presentationFor(error.code).say;
  return t(OVERRIDE[error.code] ?? (SAYS.has(say) ? (say as MessageKey) : 'error.generic'));
}

/** Does this refusal say "Please sign in again."? Then the box that says it takes the reader there (shared/signInAgain.ts). */
export const asksToSignIn = (error: SbgError): boolean => presentationFor(error.code).say === 'error.sign_in';

/** The box of a sign-in that ended: one tap, and the app's sign-in page is there. The alert stays an alert around the button. */
function SignInAgain({ error, go }: { error: SbgError; go: () => void }) {
  const p = presentationFor(error.code);
  return (
    <div role="alert">
      <button type="button" class={`note note--${p.tone} note--go`} onClick={go}>
        <Icon name={p.icon} size={22} class="note__ic" />
        <span class="note__body note__t">{errorSentence(error)}</span>
        <Icon name="chevronRight" size={20} class="note__go" />
      </button>
    </div>
  );
}

export interface ErrorNoteProps {
  error: SbgError;
  /** Shown only when the error is retryable — otherwise retrying is theatre. */
  onRetry?: () => void;
  retryLabel?: string;
  /** Reveals the server's own wording. Off by default. */
  showDetail?: boolean;
  /**
   * 2026-12-04 — the server's own sentence for a refusal, as RefusalNote says it (`refusalSentence`): for counter screens,
   * where a refusal's one useful fact is the server's — typing closed until the QR code is scanned, an old tag, a pass
   * replaced, a bag held after a third wrong seal number. The shared line only where the server wrote none.
   */
  asSaid?: boolean;
}

export function ErrorNote({ error, onRetry, retryLabel, showDetail = false, asSaid = false }: ErrorNoteProps) {
  // Drawn again in the reader's language when they choose another: its sentence and "Try again" are words (2026-12-08).
  useT();
  const door = useSignInDoor();
  if (door && asksToSignIn(error)) return <SignInAgain error={error} go={door} />;
  const p = presentationFor(error.code);
  const sentence = asSaid ? refusalSentence(error) : errorSentence(error);
  // 2026-12-08 — only a sentence the server wrote for the person: never the browser's "Failed to fetch", the app's English
  // "No answer within 15000 ms." or a broken server's words, which 50 screens showed under the line when asked for the detail.
  const detail = writtenFor(error);
  return (
    <div class={`note note--${p.tone}`} role="alert">
      {/* The presentation carries an icon NAME, never a glyph — the symbol is drawn from the
          monoline set so it inherits the note's colour and renders on every device. */}
      <Icon name={p.icon} size={22} class="note__ic" />
      <div class="note__body">
        <p class="note__t">{asSaid ? <Abbreviated text={sentence} /> : sentence}</p>
        {/* Never the same sentence twice: where the server's words are the headline, they are not also the detail. */}
        {showDetail && detail && detail !== sentence ? <p class="note__d">{detail}</p> : null}
        {onRetry && error.retryable ? (
          <div class="note__retry">
            <Button variant="link" icon="refresh" full={false} onClick={onRetry}>
              {retryLabel ?? t('common.retry')}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The sentence a refusal should be read as: the server's own, when the server wrote one for the person reading it.
 *
 * "No driver signs in with that number", "Mover 12 is carrying KX-1 — it has to be delivered or handed back": these
 * ARE the message. The shared line for their code would only sit above them saying less — "We could not find that.
 * Check the code." over a refusal that has nothing to do with a code. Anything the client made up (no signal, a
 * timeout: the browser's English, or the app's), a server that broke (INTERNAL: "Something went wrong", in English) and
 * a sign-in that ended (UNAUTHORIZED: a guard's words) keep the shared wording.
 *
 * 2026-12-08 — it is also what every screen says that used to show `detail || title` (the second review of W1): there a
 * lost signal read "Failed to fetch", and a refusal with no sentence the server's English title. Its rule was widened for
 * them: a payment provider that did not answer (503) and a sign-in not active yet (401) are sentences the server wrote
 * for the person as well, in their language, and they are said; before, they said "Something went wrong".
 */
export function refusalSentence(error: SbgError): string {
  const file = refusalWords(error);
  if (file) return file;
  return writtenFor(error) || errorSentence(error);
}

/**
 * The sentence the server wrote for the person, where it answered and wrote one — '' for what the client made up (no signal,
 * a timeout: the browser's English, or the app's), an app too old to be answered (426), a server that broke (INTERNAL) and a
 * sign-in that ended (UNAUTHORIZED: a guard's words). The one rule for a refusal's headline and for the detail under a line.
 */
function writtenFor(error: SbgError): string {
  const answered = error.status > 0 && error.status !== 426 && error.code !== 'INTERNAL' && error.code !== 'UNAUTHORIZED';
  return answered ? (error.detail?.trim() ?? '') : '';
}

/**
 * WHY A FILE DID NOT GO, IN WORDS (the owner, 2026-11-02: "if we put a filesize limit, it needs to show or tell"). One
 * sentence for anything an upload can end in: a refusal on this phone (too large, a kind the server does not read, a
 * picture the phone cannot open), the server's (with the size and the most), no signal, or anything else the server
 * said. `kind` says what to do: a paper can be photographed instead, a recording made shorter.
 */
export function uploadFailureSentence(error: unknown, kind: UploadKind = 'document'): string {
  const file = refusalWords(error, kind);
  if (file) return file;
  if (!isUploadRefusal(error) && error && typeof error === 'object' && 'code' in error && 'status' in error) return refusalSentence(error as SbgError);
  return t('upload.failed');
}

/** A by-name refusal, shown where the person acted — one sentence, the server's. See `refusalSentence`. */
export function RefusalNote({ error }: { error: SbgError }) {
  useT();
  const door = useSignInDoor();
  if (door && asksToSignIn(error)) return <SignInAgain error={error} go={door} />;
  const p = presentationFor(error.code);
  return (
    <div class={`note note--${p.tone}`} role="alert">
      <Icon name={p.icon} size={22} class="note__ic" />
      <div class="note__body">
        <p class="note__t">
          <Abbreviated text={refusalSentence(error)} />
        </p>
      </div>
    </div>
  );
}

export interface NoteProps {
  tone?: 'info' | 'warn' | 'danger' | 'ok';
  /** A name from the monoline set. Typed so an emoji cannot be passed here at all. */
  icon?: IconName;
  title: string;
  /** Words, or words with the trade's short forms marked (<Abbreviated>). */
  detail?: ComponentChildren;
}

/** The same shape for a non-error message (shift started, rate matched, bag loaded). */
export function Note({ tone = 'info', icon, title, detail }: NoteProps) {
  return (
    <div class={`note note--${tone}`} role="status">
      {icon ? <Icon name={icon} size={22} class="note__ic" /> : null}
      <div class="note__body">
        <p class="note__t">{title}</p>
        {detail ? <p class="note__d">{detail}</p> : null}
      </div>
    </div>
  );
}
