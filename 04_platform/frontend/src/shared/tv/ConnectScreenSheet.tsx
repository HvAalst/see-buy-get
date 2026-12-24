import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { SbgError } from '../../lib/sbg';
import { primeAudio } from '../feedback';
import { useT } from '../i18n';
import { Button, Note, refusalSentence, Sheet } from '../ui';
import { Scanner } from '../ui/Scanner';
import { tvAddress, tvCodeOf, tvCodeSaid } from './tvCode';
import './connect.css';

/** The most and the fewest letters a screen's name has (the server's ConnectScreenDto). */
export const SCREEN_NAME_MOST = 40;
export const SCREEN_NAME_LEAST = 2;

/** What connecting, changing or taking off a screen came to: a refusal in words, or it is done. */
export type ScreenAnswer = Promise<{ error?: SbgError | null }>;

/**
 * 2026-12-24 — A SCREEN CONNECTED FROM THE PHONE, one sheet for the Hub and the Business app. The television opens seebuyget.com/tv
 * and shows a square code; here it is scanned — or typed, for a desk with no camera — held beside the screen's own (`compare`: the
 * defence against a code somebody sent), named, and connected on a tap. Opened from the phone's own camera (shared/launch.ts
 * `screen`) it starts with the code filled in. `children`: what the app asks besides the name.
 */
export function ConnectScreenSheet({ code: linked, connect, onConnected, onClose, children }: { code?: string | null; connect: (code: string, name: string) => ScreenAnswer; onConnected: () => void; onClose: () => void; children?: ComponentChildren }) {
  const t = useT();
  const [code, setCode] = useState<string | null>(() => tvCodeOf(linked));
  const [typed, setTyped] = useState('');
  const [scanning, setScanning] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const address = tvAddress();

  const take = (raw: string) => {
    setTyped(raw);
    const read = tvCodeOf(raw);
    if (!read) return;
    setProblem(null);
    setCode(read);
  };
  // As long as a code is, and not one: a zero for an O, a letter left out. Said only then, never while it is being typed.
  const wrong = typed.replace(/[^a-z0-9]/gi, '').length >= 8 && !tvCodeOf(typed);
  const send = async () => {
    if (!code) return;
    setProblem(null);
    setBusy(true);
    const r = await connect(code, name.trim());
    setBusy(false);
    if (r.error) return setProblem(refusalSentence(r.error));
    setDone(name.trim());
    onConnected();
  };

  if (done) {
    return (
      <Sheet open onClose={onClose} title={t('screens.connect.done', { name: done })}>
        <Note tone="ok" icon="check" title={t('screens.connect.doneBody', { address })} />
        <Button chevron={false} onClick={onClose}>
          {t('screens.connect.close')}
        </Button>
      </Sheet>
    );
  }

  if (code) {
    return (
      <Sheet open onClose={onClose} title={t('screens.connect')}>
        <p class="t-body">{t('screens.connect.compare')}</p>
        <p class="tvconnect__code mono" aria-label={t('screens.connect.codeAria', { code: code.split('').join(' ') })}>
          {tvCodeSaid(code)}
        </p>
        <Button
          variant="link"
          icon="repeat"
          disabled={busy}
          onClick={() => {
            setCode(null);
            setTyped('');
            setProblem(null);
          }}
        >
          {t('screens.connect.other')}
        </Button>
        <div class="field">
          <label class="field__label" for="screen-name">
            {t('screens.connect.name')}
          </label>
          <input id="screen-name" class="input" maxLength={SCREEN_NAME_MOST} autoComplete="off" value={name} onInput={(e) => setName(e.currentTarget.value)} />
          <p class="hint">{t('screens.connect.nameHint')}</p>
        </div>
        {children}
        <p class="hint">{t('screens.connect.only')}</p>
        {problem ? <Note tone="danger" icon="warning" title={problem} /> : null}
        <Button chevron={false} busy={busy} disabled={name.trim().length < SCREEN_NAME_LEAST} onClick={() => void send()}>
          {t('screens.connect.go')}
        </Button>
        <Button variant="link" icon="close" disabled={busy} onClick={onClose}>
          {t('screens.connect.notNow')}
        </Button>
      </Sheet>
    );
  }

  return (
    <Sheet open onClose={onClose} title={t('screens.connect')}>
      <p class="t-body">{t('screens.connect.step', { address })}</p>
      <Button
        icon="scan"
        chevron={false}
        onClick={() => {
          primeAudio(); // inside this tap, so the sound of a code read is heard
          setScanning(true);
        }}
      >
        {t('screens.connect.scan')}
      </Button>
      <div class="field">
        <label class="field__label" for="screen-code">
          {t('screens.connect.type')}
        </label>
        <input
          id="screen-code"
          class="input mono tvconnect__type"
          value={typed}
          maxLength={200}
          autoComplete="off"
          autoCapitalize="characters"
          spellcheck={false}
          placeholder="ABCD-2345"
          onInput={(e) => take(e.currentTarget.value)}
        />
        {wrong ? (
          <p class="hint" role="alert">
            {t('screens.connect.notACode')}
          </p>
        ) : null}
      </div>
      <Button variant="link" icon="close" onClick={onClose}>
        {t('screens.connect.notNow')}
      </Button>
      <Scanner
        open={scanning}
        expect="screen"
        title={t('screens.connect.scanTitle')}
        onClose={() => setScanning(false)}
        onResult={(value) => {
          setScanning(false);
          take(value);
        }}
      />
    </Sheet>
  );
}

/** Taking a screen off, asked first: its board is gone within a minute, and only connecting it again brings it back. */
export function RemoveScreenSheet({ name, remove, onClose, onDone }: { name: string; remove: () => ScreenAnswer; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const send = async () => {
    setProblem(null);
    setBusy(true);
    const r = await remove();
    setBusy(false);
    if (r.error) return setProblem(refusalSentence(r.error));
    onDone();
  };
  return (
    <Sheet open onClose={onClose} title={t('screens.removeTitle', { name })}>
      <p class="t-body">{t('screens.removeBody')}</p>
      {problem ? <Note tone="danger" icon="warning" title={problem} /> : null}
      <Button chevron={false} busy={busy} onClick={() => void send()}>
        {t('screens.removeYes')}
      </Button>
      <Button variant="link" icon="close" onClick={onClose}>
        {t('screens.removeNo')}
      </Button>
    </Sheet>
  );
}
