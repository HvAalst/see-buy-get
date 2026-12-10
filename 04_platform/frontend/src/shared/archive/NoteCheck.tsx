import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import { Button, Card, Icon, Note } from '../ui';
import { useT } from '../i18n';
import { primeAudio } from '../feedback';
import type { ScannerProps } from '../ui/Scanner';
import type { ProofAnswer } from '../../lib/sbg/personas/archive';
import { fingerprintIn } from './fingerprint';

export interface NoteCheckProps {
  /** Runs the check. Returns the answer, or null when the call itself failed. */
  check: (sha256: string) => Promise<ProofAnswer | null>;
  /**
   * From a deep link (the code on the printed note) or from a copy the page already holds (a shared document's page):
   * a fingerprint in it is checked at once, so the scan lands on the answer with nothing to press.
   */
  initial?: string;
  /** Standalone on the public page; inside a card in an app. */
  bare?: boolean;
}

/** Why the camera gave nothing to check: none to be had here, or a code that is not the one at the foot of a note. */
type ScanSaid = 'noCamera' | 'notACheckCode';

/**
 * IS THIS THE DOCUMENT SEEBUYGET ISSUED?
 *
 * The same component in two places, and the second one is the point. Inside an app it saves a fleet
 * holding a note a shipper emailed them from leaving to a web page. On the public front door it serves
 * the people who actually need this answer and will never have an account here — an insurer weighing a
 * claim, a forwarder, a magistrate, the other side's lawyer.
 *
 * It takes the fingerprint printed at the foot of the note, and answers about that alone: never the
 * document, never the parties, never the route. A fingerprint cannot be guessed or reversed, so whoever
 * is asking already holds the document and there is nothing here to probe at.
 *
 * 2026-12-10 — WITHOUT TYPING (the owner: typing 64 characters "is 64 rooms for error"). The printed note carries a
 * code with the check link in it, as an e-invoice carries one: scanned with the phone's own camera it opens this page
 * on the answer, and scanned here (the camera, fetched only when asked for) it checks at once. Pasting the link, or a
 * line with the fingerprint in it, checks at once too. Typing still works as it did. No shorter code stands in for the
 * fingerprint: the whole of it is the proof.
 */
export function NoteCheck({ check, initial = '', bare = false }: NoteCheckProps) {
  const t = useT();
  const [value, setValue] = useState(() => fingerprintIn(initial) ?? initial);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<ProofAnswer | null>(null);
  const [failed, setFailed] = useState(false);
  const [Scanner, setScanner] = useState<ComponentType<ScannerProps> | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanSaid, setScanSaid] = useState<ScanSaid | null>(null);
  // Only the newest question is answered: a paste while an earlier check is still out must not be overwritten by it.
  const asked = useRef(0);

  // Somebody typing 64 characters off a printed page will introduce spaces and capitals; neither is a
  // different fingerprint, and refusing them would be pedantry dressed as rigour. A pasted link or line is
  // read for the fingerprint in it (fingerprint.ts).
  const found = fingerprintIn(value);

  const run = async (sha256: string) => {
    const mine = ++asked.current;
    setBusy(true);
    setFailed(false);
    setAnswer(null);
    const result = await check(sha256);
    if (mine !== asked.current) return;
    setBusy(false);
    if (!result) return setFailed(true);
    setAnswer(result);
  };

  // The code on the note, scanned with the phone's own camera, opens this page with the fingerprint in its address:
  // the answer, at once.
  useEffect(() => {
    const fp = fingerprintIn(initial);
    if (!fp) return;
    setValue(fp);
    void run(fp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  /** Whatever arrived whole — a paste, a scan — is checked straight away when a fingerprint is in it. */
  const take = (text: string): boolean => {
    const fp = fingerprintIn(text);
    if (!fp) return false;
    setValue(fp);
    setScanSaid(null);
    void run(fp);
    return true;
  };

  const openCamera = async () => {
    setScanSaid(null);
    // No camera to be had (a computer without one, a page not served securely): said in words, and the field stays.
    if (!globalThis.navigator?.mediaDevices?.getUserMedia) return setScanSaid('noCamera');
    primeAudio(); // inside this tap, so the read's sound is heard
    if (!Scanner) {
      try {
        const { Scanner: loaded } = await import('../ui/Scanner');
        setScanner(() => loaded);
      } catch {
        // Offline the first time it was wanted: the same words as no camera, and the field is still there.
        return setScanSaid('noCamera');
      }
    }
    setScanning(true);
  };

  const body = (
    <>
      <p class="hint">{t('verify.lede')}</p>
      <Button variant="outline" onClick={() => void openCamera()}>
        <span class="btn__row">
          <Icon name="scan" size={20} />
          {t('verify.scan')}
        </span>
      </Button>
      {scanSaid ? (
        <p class="hint" role="status">
          {t(scanSaid === 'noCamera' ? 'verify.noCamera' : 'verify.notACheckCode')}
        </p>
      ) : null}
      <div class="field">
        <label class="field__label" for="verify-fp">{t('verify.label')}</label>
        <input
          id="verify-fp"
          class="input mono-t"
          type="text"
          autocomplete="off"
          spellcheck={false}
          placeholder={t('verify.placeholder')}
          value={value}
          onInput={(e) => setValue(e.currentTarget.value)}
          onPaste={(e) => {
            // The whole link, or a line with the fingerprint in it: the 64 characters out of it, and the answer.
            if (take(e.clipboardData?.getData('text') ?? '')) e.preventDefault();
          }}
        />
        {/* Said while they type rather than after they press: 64 characters is easy to get wrong and a
            refusal after the fact reads as "your document is not ours", which is a different claim. */}
        {value && !found ? <p class="hint">{t('verify.notAFingerprint')}</p> : null}
        {!value && scanSaid !== 'noCamera' ? <p class="hint">{t('verify.pasteHint')}</p> : null}
      </div>
      <Button busy={busy} onClick={() => found && void run(found)} disabled={!found}>
        {t('verify.check')}
      </Button>

      {failed ? <Note tone="warn" icon="offline" title={t('verify.failedTitle')} detail={t('verify.failedDetail')} /> : null}
      {answer ? (
        <Note
          tone={answer.known ? 'ok' : 'danger'}
          icon={answer.known ? 'check' : 'warning'}
          title={answer.known ? t('verify.genuine') : t('verify.unknown')}
          /* The server's own sentence, shown as written: it IS the finding, and paraphrasing a finding
             on the client is how two versions of one answer start existing. */
          detail={answer.says}
        />
      ) : null}

      {Scanner ? (
        <Scanner
          open={scanning}
          expect="note"
          title={t('verify.scan')}
          onClose={() => setScanning(false)}
          onResult={(read) => {
            if (!take(read)) setScanSaid('notACheckCode');
          }}
        />
      ) : null}
    </>
  );

  // Standalone, the page needs its own heading: inside an app the Card supplies one, and a public page
  // that opens straight onto a paragraph reads as a fragment of something else.
  return bare ? (
    <div class="scr">
      <h1 class="scr__title">{t('verify.title')}</h1>
      {body}
    </div>
  ) : (
    <Card title={t('verify.inApp')}>{body}</Card>
  );
}
