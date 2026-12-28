import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { SbgConfig } from '../../lib/sbg';
import { useT } from '../i18n';
import { Button, Card, Note } from '../ui';
import { QrBlock } from '../ui/QrBlock';
import { tvCodeSaid } from '../tv/tvCode';
import { noteBorrowed } from '../borrowed';
import { askComputerCode, collectComputer, computerLink, type ComputerApp, type ComputerSignedIn } from './computers';
import './computer.css';

/** How often the computer asks whether a phone said yes. */
export const POLL_MS = 3000;
/** With no answer it asks again after this long, twice as long each time, up to the most. */
export const RETRY_MS = 5000;
export const RETRY_MOST_MS = 60_000;
/** A code lives five minutes. After this many with nobody there it stops asking, and offers a new one. */
export const CODES_MOST = 2;

/** A computer: a mouse, and room for a square code beside the form. A phone is what scans it, and is not shown one. */
const COMPUTER = '(hover: hover) and (pointer: fine) and (min-width: 700px)';
export function useIsComputer(): boolean {
  const read = () => typeof globalThis.matchMedia === 'function' && globalThis.matchMedia(COMPUTER).matches;
  const [is, setIs] = useState(read);
  useEffect(() => {
    if (typeof globalThis.matchMedia !== 'function') return;
    const mq = globalThis.matchMedia(COMPUTER);
    const on = () => setIs(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return is;
}

type Shows = { at: 'asking' } | { at: 'code'; code: string } | { at: 'paused' } | { at: 'opening' };

/**
 * The code, asked for and asked after: a new one by itself when the first runs out, then on a tap. The server says when a code is
 * gone; this never goes by its own clock. A tab nobody is looking at asks nothing until it is looked at again.
 */
export function useComputerCode(config: SbgConfig, app: ComputerApp, onConnected: (c: ComputerSignedIn) => void | Promise<void>): { shows: Shows; noSignal: boolean; again: () => void } {
  const [shows, setShows] = useState<Shows>({ at: 'asking' });
  const [noSignal, setNoSignal] = useState(false);
  const [round, setRound] = useState(0);
  const told = useRef(onConnected);
  told.current = onConnected;
  // Every app makes its config anew where it is asked for it; it is the same one, and never a reason to show another code.
  const at = useRef(config);
  at.current = config;

  useEffect(() => {
    let on = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wait = (ms: number) => new Promise<void>((done) => (timer = setTimeout(done, ms)));
    const looked = async () => {
      while (on && globalThis.document?.visibilityState === 'hidden') await wait(POLL_MS);
    };
    let failed = 0;
    const noAnswer = async () => {
      setNoSignal(true);
      await wait(Math.min(RETRY_MOST_MS, RETRY_MS * 2 ** failed));
      failed += 1;
    };
    const answered = () => {
      failed = 0;
      setNoSignal(false);
    };
    const run = async () => {
      for (let shown = 0; shown < CODES_MOST; ) {
        await looked();
        if (!on) return;
        const asked = await askComputerCode(at.current, app);
        if (!on) return;
        if (asked.error || !asked.data) {
          // Answered, and refused (too many from this address): it stops, and is asked again on a tap.
          if (asked.error?.status && asked.error.status < 500) break;
          await noAnswer();
          if (!on) return;
          continue;
        }
        answered();
        shown += 1;
        setShows({ at: 'code', code: asked.data.code });
        for (;;) {
          await wait(POLL_MS);
          await looked();
          if (!on) return;
          const r = await collectComputer(at.current, asked.data.secret);
          if (!on) return;
          if (r.error || !r.data) {
            if (r.error?.status && r.error.status < 500) break;
            await noAnswer();
            if (!on) return;
            continue;
          }
          answered();
          if (r.data.state === 'connected') {
            setShows({ at: 'opening' });
            // Not said to be their own (no key of its own is handed over): from here on this tab keeps no copy of what it shows (borrowed.ts).
            noteBorrowed(!r.data.device);
            return void told.current(r.data);
          }
          if (r.data.state !== 'waiting') break;
        }
        setShows({ at: 'asking' });
      }
      setNoSignal(false);
      setShows({ at: 'paused' });
    };
    void run();
    return () => {
      on = false;
      if (timer) clearTimeout(timer);
    };
  }, [app, round]);

  const again = useCallback(() => {
    setShows({ at: 'asking' });
    setRound((n) => n + 1);
  }, []);
  return { shows, noSignal, again };
}

export interface ComputerSignInProps {
  config: SbgConfig;
  app: ComputerApp;
  /** Signed in: the app enters as it does after its own sign-in. */
  onConnected: (c: ComputerSignedIn) => void | Promise<void>;
  /** The Business and Partner apps draw their own look (the console's): a part of their card, not a card in it. */
  look?: 'app' | 'console';
  /** Said by a test; otherwise read from the screen. */
  computer?: boolean;
}

/**
 * THE COMPUTER'S HALF OF "CONNECT A COMPUTER" (computers.ts), beside every app's sign-in: a square code for the phone that is already
 * signed in, and the same code in letters. Nothing on a phone: it is the phone that scans.
 */
export function ComputerSignIn({ computer, ...rest }: ComputerSignInProps) {
  const is = useIsComputer();
  return (computer ?? is) ? <ShownCode {...rest} /> : null;
}

function ShownCode({ config, app, onConnected, look = 'app' }: Omit<ComputerSignInProps, 'computer'>) {
  const t = useT();
  const { shows, noSignal, again } = useComputerCode(config, app, onConnected);
  const name = t(`launcher.app.${app}` as never);
  const small = look === 'console' ? 'chint' : 'hint';
  const at = typeof location === 'undefined' ? { origin: '', pathname: `/${app}/` } : location;
  const body = (
    <div class="pcsign">
      <p class={look === 'console' ? 'cons__lede' : 't-body'}>{t(app === 'genesis' ? 'computer.signIn.howTab' : 'computer.signIn.how', { app: name })}</p>
      {shows.at === 'code' ? (
        <>
          <QrBlock value={computerLink(at, shows.code)} size={188} label={t('computer.signIn.qr', { app: name })} />
          <p class="pcsign__code mono" aria-label={t('computer.codeAria', { code: shows.code.split('').join(' ') })}>
            {tvCodeSaid(shows.code)}
          </p>
        </>
      ) : shows.at === 'paused' ? (
        <>
          <p class={small}>{t('computer.signIn.paused')}</p>
          {look === 'console' ? (
            <button type="button" class="cbtn" onClick={again}>
              {t('computer.signIn.again')}
            </button>
          ) : (
            <Button variant="outline" chevron={false} onClick={again}>
              {t('computer.signIn.again')}
            </Button>
          )}
        </>
      ) : (
        <p class={small} role="status">
          {t(shows.at === 'opening' ? 'computer.signIn.opening' : 'computer.signIn.asking')}
        </p>
      )}
      {noSignal ? look === 'console' ? <p class="chint">{t('computer.signIn.noSignal')}</p> : <Note tone="warn" icon="warning" title={t('computer.signIn.noSignal')} /> : null}
    </div>
  );
  if (look === 'console') {
    return (
      <section class="pcsign__part">
        <h2 class="pcsign__h">{t('computer.signIn.title')}</h2>
        {body}
      </section>
    );
  }
  return <Card title={t('computer.signIn.title')}>{body}</Card>;
}
