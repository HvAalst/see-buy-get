import { useEffect, useState } from 'preact/hooks';
import type { SbgError } from '../../lib/sbg';
import { primeAudio } from '../feedback';
import { useT, readerLocale } from '../i18n';
import { frontDoorUrl } from '../frontDoor';
import { Button, CheckGate, CodeBoxes, Icon, Note, refusalSentence } from '../ui';
import { Scanner } from '../ui/Scanner';
import { tvCodeSaid } from '../tv/tvCode';
import { PasswordField } from './EmailSignIn';
import { appAtComputer, computerAddress, computerCodeOf, type ComputerLook, type LinkedComputer } from './computers';
import type { PinDevicesApi } from './devices';
import { PIN_LENGTH, pinReady } from './pin';
import './computer.css';

/**
 * 2026-12-26 — "CONNECT A COMPUTER", THE PHONE'S HALF (computers.ts; the owner: "like WhatsApp connect a device"). The computer shows
 * a square code at the app's sign-in. Here it is scanned — or typed — held beside the computer's own (a code somebody sent is how a
 * stranger's computer gets in: said, and the PIN asked), and connected. Under it the computers connected now, each disconnected with
 * one tap. Opened by the phone's own camera (shared/launch.ts `computer`) it starts with the code filled in.
 */
export function ConnectComputer({ devices, byPassword, code: linked, onClose }: { devices: PinDevicesApi; /** Asked for a password where the sign-in has no PIN. */ byPassword: boolean; code?: string | null; onClose: () => void }) {
  const t = useT();
  const computers = devices.computers;
  const [code, setCode] = useState<string | null>(() => computerCodeOf(linked));
  const [typed, setTyped] = useState('');
  const [scanning, setScanning] = useState(false);
  const [shown, setShown] = useState<ComputerLook | null>(null);
  const [keep, setKeep] = useState(false);
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [list, setList] = useState<Array<LinkedComputer & { addedAt: string }> | null>(null);
  const [gone, setGone] = useState<string | null>(null);

  const named = (name: string) => name || t('computer.unnamed');
  const read = async () => {
    const r = await devices.read();
    if (r.data) setList(r.data.devices.flatMap((d) => (d.computer ? [{ ...d.computer, addedAt: d.addedAt }] : [])));
  };
  useEffect(() => {
    void read();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startOver = () => {
    setCode(null);
    setTyped('');
    setShown(null);
    setSecret('');
  };
  // What computer shows this code: asked as soon as there is one. None does: said, and back to scanning.
  useEffect(() => {
    if (!code || !computers) return;
    let live = true;
    setProblem(null);
    void computers.look(code).then((r) => {
      if (!live) return;
      if (r.data) return setShown(r.data);
      startOver();
      setProblem(refusalSentence(r.error as SbgError));
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  if (!computers) return null;

  const take = (raw: string) => {
    setTyped(raw);
    const found = computerCodeOf(raw);
    if (!found) return;
    setProblem(null);
    setGone(null);
    setDone(false);
    setCode(found);
  };
  const wrong = typed.replace(/[^a-z0-9]/gi, '').length >= 8 && !computerCodeOf(typed);
  const send = async () => {
    if (!code || !shown) return;
    setProblem(null);
    setBusy(true);
    const r = await computers.connect({ code, secret, keep, which: shown.which });
    setBusy(false);
    setSecret('');
    if (r.error) return setProblem(refusalSentence(r.error));
    startOver();
    setKeep(false);
    setDone(true);
  };
  const end = async (c: LinkedComputer) => {
    setProblem(null);
    setBusy(true);
    const r = await computers.disconnect(c.id);
    setBusy(false);
    if (r.error) return setProblem(refusalSentence(r.error));
    setGone(named(c.name));
    await read();
  };

  if (code) {
    if (!shown) return <p class="t-body">{t('common.loading')}</p>;
    const app = t(`launcher.app.${shown.app}` as never);
    if (!shown.fits) {
      return (
        <>
          <Note tone="info" icon="tv" title={t('computer.otherAppTitle', { app })} detail={t('computer.otherAppBody', { app })} />
          <a class="btn btn--full" href={appAtComputer(frontDoorUrl(), shown.app, code)}>
            {t('computer.otherAppOpen', { app })}
          </a>
          <Button variant="link" icon="repeat" onClick={startOver}>
            {t('computer.other')}
          </Button>
        </>
      );
    }
    return (
      <>
        <p class="t-body">{t('computer.compare')}</p>
        <p class="pcask__code mono" aria-label={t('computer.codeAria', { code: code.split('').join(' ') })}>
          {tvCodeSaid(code)}
        </p>
        <p class="t-body">{t('computer.which', { name: named(shown.name), app })}</p>
        <Note tone="warn" icon="warning" title={t('computer.only')} />
        <CheckGate items={[{ key: 'keep', label: t('computer.keep') }]} checked={keep ? ['keep'] : []} onChange={(keys) => setKeep(keys.length > 0)} disabled={busy} />
        <p class="hint">{t(byPassword ? 'computer.keepSubPassword' : 'computer.keepSub')}</p>
        <div class="field">
          {byPassword ? (
            <PasswordField id="computer-password" label={t('account.settings.passwordToConfirm')} value={secret} onInput={(v) => { setSecret(v); setProblem(null); }} disabled={busy} />
          ) : (
            <>
              <span class="field__label">{t('account.settings.pinToConfirm')}</span>
              <CodeBoxes id="computer-pin" label={t('account.settings.pinToConfirm')} length={PIN_LENGTH} value={secret} onInput={(v) => { setSecret(v); setProblem(null); }} disabled={busy} mask />
            </>
          )}
        </div>
        {problem ? <Note tone="danger" icon="warning" title={problem} /> : null}
        <Button chevron={false} busy={busy} disabled={byPassword ? !secret : !pinReady(secret)} onClick={() => void send()}>
          {t('computer.go')}
        </Button>
        <Button variant="link" icon="repeat" disabled={busy} onClick={() => { startOver(); setProblem(null); }}>
          {t('computer.other')}
        </Button>
      </>
    );
  }

  if (done) {
    return (
      <>
        <Note tone="ok" icon="check" title={t('computer.done')} detail={t('computer.doneBody')} />
        <Button chevron={false} onClick={onClose}>
          {t('computer.close')}
        </Button>
      </>
    );
  }

  return (
    <>
      <p class="t-body">{t('computer.step', { address: computerAddress() })}</p>
      {problem ? <Note tone="danger" icon="warning" title={problem} /> : null}
      {gone ? <Note tone="ok" icon="check" title={t('computer.disconnected', { name: gone })} /> : null}
      <Button
        icon="scan"
        chevron={false}
        onClick={() => {
          primeAudio(); // inside this tap, so the sound of a code read is heard
          setProblem(null);
          setScanning(true);
        }}
      >
        {t('computer.scan')}
      </Button>
      <div class="field">
        <label class="field__label" for="computer-code">
          {t('computer.type')}
        </label>
        <input id="computer-code" class="input mono pcask__type" value={typed} maxLength={200} autoComplete="off" autoCapitalize="characters" spellcheck={false} placeholder="ABCD-2345" onInput={(e) => take(e.currentTarget.value)} />
        {wrong ? (
          <p class="hint" role="alert">
            {t('computer.notACode')}
          </p>
        ) : null}
      </div>
      {list ? (
        <>
          <h3 class="field__label">{t('computer.listTitle')}</h3>
          {list.length ? (
            <div class="rows" role="list">
              {list.map((c) => {
                const on = new Date(c.addedAt).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });
                return (
                  <div class="row row--static" role="listitem" key={c.id}>
                    <span class="row__ic">
                      <Icon name="tv" size={22} />
                    </span>
                    <span class="row__body">
                      <span class="row__t">{named(c.name)}</span>
                      <span class="row__s">{t(c.kept ? 'computer.keptLine' : 'computer.onceLine', { on })}</span>
                      <Button variant="link" icon="close" full={false} disabled={busy} aria-label={t('computer.disconnectAria', { name: named(c.name) })} onClick={() => void end(c)}>
                        {t('computer.disconnect')}
                      </Button>
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p class="hint">{t('computer.none')}</p>
          )}
        </>
      ) : null}
      <Scanner
        open={scanning}
        expect="computer"
        title={t('computer.scanTitle')}
        onClose={() => setScanning(false)}
        onResult={(value) => {
          setScanning(false);
          take(value);
        }}
      />
    </>
  );
}
