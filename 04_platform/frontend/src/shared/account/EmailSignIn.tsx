import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, CodeBoxes, ErrorNote, RefusalNote, Sheet } from '../ui';
import { useT } from '../i18n';
import type { SbgError } from '../../lib/sbg';
import { EmailStep } from './EmailStep';
import type { RecoveryApi } from './recovery';
import { rememberSent } from './sentCode';

/**
 * SIGNING IN WITH AN EMAIL ADDRESS AND A PASSWORD (2026-12-23 — the owner: "Yes, we give both Sign up and Sign In options"). The second way
 * into the Fleet app, beside the phone number and the PIN: a fleet's office often has a shared computer and an inbox, and no phone of
 * its own. What is here is what the phone's way has too: the field, the step that confirms a new phone or browser, and the way back
 * for somebody who forgot.
 */

/** Eight characters or more: the server's floor. What is too easy to guess is the server's to say. */
export const PASSWORD_MIN = 8;

export function PasswordField({ id, label, value, onInput, isNew, disabled }: { id: string; label: string; value: string; onInput: (v: string) => void; isNew?: boolean; disabled?: boolean }) {
  return (
    <>
      <label class="field__label" for={id}>
        {label}
      </label>
      <input id={id} class="input" type="password" autocomplete={isNew ? 'new-password' : 'current-password'} value={value} disabled={disabled} onInput={(e) => onInput(e.currentTarget.value)} />
    </>
  );
}

export interface EmailDeviceSheetProps {
  open: boolean;
  onClose: () => void;
  api: RecoveryApi;
  /** The address and the password that were typed. */
  email: string;
  password: string;
  /** This phone or browser is known now: do again what was refused, with the password that proved right. */
  onConfirmed: (password: string) => void;
}

/**
 * THIS PHONE OR BROWSER, CONFIRMED BY A CODE TO THE INBOX — what NewDeviceSheet is for a phone number. The server looks at no password
 * typed on a phone or browser it does not know, so the first sign-in here is this step: a code goes to the address, once. The password
 * goes with the code and is checked then; wrong, it is typed again here, on the same code. Whether anybody has an account with the
 * address is not said: the sentence is "if".
 */
export function EmailDeviceSheet({ open, onClose, api, email, password, onConfirmed }: EmailDeviceSheetProps) {
  const t = useT();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  const [echoed, setEchoed] = useState<string | null>(null);
  /** The password, typed again here once the server has said it is not right; null while it is the one on the screen behind. */
  const [again, setAgain] = useState<string | null>(null);
  const askedFor = useRef('');
  const address = email.trim();

  const send = async () => {
    setBusy(true);
    setError(null);
    const r = await api.accountCode(address, 'device');
    setBusy(false);
    if (r.error) return setError(r.error);
    // The same code opens "Forgot your password?" while it is good: its box is open there too, instead of "wait a minute" for another.
    rememberSent(address);
    setEchoed(r.data?.code ?? null);
  };

  // Sent by OPENING this, once per address: nobody should have to ask for the thing the sheet is about.
  useEffect(() => {
    if (!open) {
      askedFor.current = '';
      return;
    }
    if (askedFor.current === address) return;
    askedFor.current = address;
    setCode('');
    setEchoed(null);
    setAgain(null);
    void send();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, address]);

  const secret = again ?? password;
  const confirm = async () => {
    setBusy(true);
    setError(null);
    const r = await api.emailDevice(address, secret, code);
    setBusy(false);
    if (!r.error) return onConfirmed(secret);
    setError(r.error);
    // The code was right and the password was not: that is what is typed again.
    if (r.error.code === 'AUTH_FAILED') setAgain('');
  };

  return (
    <Sheet open={open} onClose={onClose} title={t('account.device.title')}>
      <p class="t-body">{t('account.byEmail.deviceLede', { email: address })}</p>
      {error ? <ErrorNote error={error} showDetail /> : null}
      <div class="field">
        <span class="field__label">{t('account.safety.emailCodeLabel')}</span>
        <CodeBoxes id="email-device-code" label={t('account.safety.emailCodeLabel')} length={6} value={code} onInput={setCode} disabled={busy} />
        {echoed ? <p class="hint">{t('account.device.sandbox', { code: echoed })}</p> : null}
      </div>
      {again !== null ? (
        <div class="field">
          <PasswordField id="email-device-password" label={t('account.byEmail.password')} value={again} onInput={setAgain} disabled={busy} />
        </div>
      ) : null}
      <Button chevron={false} busy={busy} disabled={code.length !== 6 || !secret} onClick={() => void confirm()}>
        {t('account.device.confirm')}
      </Button>
      <p class="card__note">{t('account.byEmail.deviceWhy')}</p>
      <Button variant="link" icon="refresh" full={false} onClick={() => void send()}>
        {t('account.device.again')}
      </Button>
      <Button variant="link" icon="close" full={false} onClick={onClose}>
        {t('common.cancel')}
      </Button>
    </Sheet>
  );
}

export interface EmailPasswordSheetProps {
  open: boolean;
  onClose: () => void;
  api: RecoveryApi;
  /** The address already typed on the screen behind: where this starts. */
  email: string;
  /** A new password is set and this phone or browser confirmed: sign in with both. */
  onChosen: (email: string, password: string) => void;
}

/**
 * "FORGOT YOUR PASSWORD?" — the address, the code sent to it, and a new password, on one sheet. It signs nobody in: it hands both back to
 * the screen that opened it. For an account that has a phone number too, on a phone or browser it never used, the server says to sign
 * in with that number instead: the inbox alone does not replace a password there.
 */
export function EmailPasswordSheet({ open, onClose, api, email: typed, onChosen }: EmailPasswordSheetProps) {
  const t = useT();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);

  useEffect(() => {
    if (!open) return;
    setEmail(typed.trim());
    setCode('');
    setPassword('');
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = async () => {
    setBusy(true);
    setError(null);
    const r = await api.emailReset(email.trim(), code, password);
    setBusy(false);
    if (r.error) return setError(r.error);
    onChosen(email.trim(), password);
  };

  return (
    <Sheet open={open} onClose={onClose} title={t('account.byEmail.resetTitle')}>
      <p class="t-body">{t('account.byEmail.resetLede')}</p>
      <EmailStep id="email-reset" email={email} code={code} onEmail={setEmail} onCode={(v) => { setCode(v); setError(null); }} send={(e) => api.accountCode(e, 'password')} disabled={busy} />
      <div class="field">
        <PasswordField id="email-reset-password" label={t('account.password.new')} value={password} onInput={(v) => { setPassword(v); setError(null); }} isNew disabled={busy} />
        {password && password.length < PASSWORD_MIN ? <p class="hint">{t('account.password.tooShort')}</p> : null}
      </div>
      {/* The server's own sentence: which password is too easy to guess, or that this account's number is the way in here. */}
      {error ? <RefusalNote error={error} /> : null}
      <Button chevron={false} busy={busy} disabled={code.length !== 6 || password.length < PASSWORD_MIN} onClick={() => void save()}>
        {t('account.byEmail.resetSave')}
      </Button>
      <Button variant="link" icon="close" full={false} onClick={onClose}>
        {t('common.cancel')}
      </Button>
    </Sheet>
  );
}
