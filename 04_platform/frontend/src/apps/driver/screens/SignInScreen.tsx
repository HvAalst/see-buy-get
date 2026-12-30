import { useStep } from '../../../shared/steps';
import { CodeWayChoice, OtherWays, rememberedWay, type CodeWay } from '../../../shared/account/CodeWays';
import { TruecallerOffer } from '../../../shared/account/Truecaller';
import { SignUpLink } from '../../../shared/ui/AllAppsLink';
import { SignedOutBar } from '../../../shared/ui/SignedOutBar';
import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { Button, Card, Checklist, CodeBoxes, ErrorNote, Icon, NeedsSignalNote, Note, RefusalNote, PhoneField } from '../../../shared/ui';
import { useT, type MessageKey } from '../../../shared/i18n';
import type { SbgError } from '../../../lib/sbg';
import { EmailStep } from '../../../shared/account/EmailStep';
import { NewDeviceSheet } from '../../../shared/account/NewDeviceSheet';
import { PIN_LENGTH, isNewDevice, pinGuessable } from '../../../shared/account/pin';
import { PinGuessHint } from '../../../shared/account/PinGuessHint';
import { recoveryApi } from '../../../shared/account/recovery';
import { UnlockFirst, useUnlockFirst } from '../../../shared/account/UnlockFirst';
import { driverConfig } from '../api';
import { TestingAsk } from '../../../shared/opening/TestingAsk';

export interface SignInScreenProps {
  /** Phone + PIN. Resolves to whether it worked. */
  onSignIn: (phone: string, pin: string) => Promise<boolean>;
  /** Send a code to the phone. Resolves to the code in a sandbox, `''` once sent, null on failure. */
  onSendCode: (phone: string, via?: CodeWay) => Promise<string | null>;
  /** Verify the code, set the new PIN, sign in. `'email'`: this is a first PIN, and it needs a recovery email. */
  onSetPin: (phone: string, code: string, pin: string, recovery?: { email: string; code: string }) => Promise<'ok' | 'email' | 'email-reset' | 'failed'>;
  /** 2026-11-17 — the number confirmed by Truecaller instead of a code: the PIN is then chosen without one. */
  onPhoneConfirmed?: (phone: string) => void;
  error: SbgError | null;
  /** 2026-12-30 — an office's invitation was opened that lets nobody in (any more), and why. */
  inviteOver?: 'used' | 'ended' | 'unknown' | null;
}

type Step = 'pin' | 'phone' | 'code' | 'email';

/** A new PIN on a phone this one never worked on: their fleet's office lets them in, with an invitation. The server says so. */
const asksTheFleet = (error: SbgError): boolean => (error.params as { why?: unknown } | undefined)?.why === 'ask-fleet';

// Built once: the doors a person uses before they are signed in.
const recovery = recoveryApi(driverConfig());

/**
 * Who is driving: the phone number the fleet registered, and a PIN.
 *
 * This screen used to take a driver ID, which is printed on the badge — anyone who had read it could drive as
 * that person, and the app minted itself a token for it. The phone and PIN are the credential now. A driver who
 * has never chosen a PIN (or forgot it, or locked it) proves the phone with a one-time code and chooses one.
 */
export function SignInScreen({ onSignIn, onSendCode, onSetPin, onPhoneConfirmed, error, inviteOver }: SignInScreenProps) {
  const t = useT();
  const [step, setStep] = useState<Step>('pin');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [code, setCode] = useState('');
  const [testCode, setTestCode] = useState('');
  // 2026-11-16 — how the code comes, and when and how it was sent (the plan's D2 to D4).
  const [way, setWay] = useState<CodeWay>(rememberedWay());
  const [sent, setSent] = useState<{ at: number; via: CodeWay }>({ at: 0, via: 'sms' });
  // 2026-11-17 — confirmed by Truecaller: the code step asks only for the new PIN.
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [emailCode, setEmailCode] = useState('');
  /** The email step is "confirm it is you" (a PIN replaced on a new phone), not "add a recovery email" (a first PIN). */
  const [reset, setReset] = useState(false);
  // A PIN typed on a phone no code was ever typed on: not an error, a step — the code, once.
  const [closedFor, setClosedFor] = useState<unknown>(null);
  const confirming = step === 'pin' && isNewDevice(error) && closedFor !== error;
  useStep('sign-in', confirming ? 'device' : ({ pin: 'ask', phone: 'new', code: 'code', email: 'mail' } as const)[step]);
  // 2026-11-02 — where the fingerprint or face was turned on for this number here, it is the first choice; the PIN is one tap away.
  const unlock = useUnlockFirst(phone);
  const faceFirst = step === 'pin' && unlock.offered;

  const busyWhile = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };

  const sendFirst = (via: CodeWay) =>
    void busyWhile(async () => {
      const code = await onSendCode(phone, via);
      if (code === null) return;
      setConfirmed(false);
      setSent({ at: Date.now(), via });
      setTestCode(code);
      setCode('');
      setPin('');
      setStep('code');
    });

  const truecallerConfirmed = () => {
    onPhoneConfirmed?.(phone);
    setConfirmed(true);
    setTestCode('');
    setCode('');
    setPin('');
    setStep('code');
  };

  const submit = (e: JSX.TargetedEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Enter goes no further than the button would: a PIN too easy to guess is said here, not sent (2026-10-25).
    if (busy || !ready) return;
    if (step === 'pin') {
      void busyWhile(() => onSignIn(phone, pin));
    } else if (step === 'phone') {
      sendFirst(way);
    } else if (step === 'code') {
      // A first PIN: the server answers that it wants a recovery email, and that is the next thing to fill in.
      void busyWhile(async () => {
        const next = await onSetPin(phone, code, pin);
        if (next === 'email' || next === 'email-reset') {
          // …or this phone is new to the account and the PIN is being replaced: the same step, asked for another reason.
          setReset(next === 'email-reset');
          setStep('email');
        }
      });
    } else {
      void busyWhile(() => onSetPin(phone, code, pin, { email: email.trim(), code: emailCode }));
    }
  };

  const back = () => {
    setConfirmed(false);
    setStep('pin');
    setPin('');
    setCode('');
    setTestCode('');
    setEmail('');
    setEmailCode('');
  };

  const phoneField = (
    <div class="field">
      <label class="field__label" for="drv-phone">
        {t('driver.signin.phoneLabel')}
      </label>
      <PhoneField id="drv-phone" value={phone} onInput={(v) => setPhone(v)} disabled={busy || step === 'code' || step === 'email'} />
      {step === 'phone' ? <CodeWayChoice config={driverConfig()} phone={phone} value={way} onChange={setWay} /> : null}
      {step === 'phone' && onPhoneConfirmed ? <TruecallerOffer config={driverConfig()} phone={phone} disabled={busy || phone.trim() === ''} onConfirmed={truecallerConfirmed} onFallback={() => sendFirst('sms')} /> : null}
    </div>
  );

  const ready =
    step === 'pin' ? phone.trim() !== '' && pin.length === PIN_LENGTH : step === 'phone' ? phone.trim() !== '' : step === 'code' ? (confirmed || code.length === 6) && pin.length === PIN_LENGTH && !pinGuessable(pin) : email.trim() !== '' && emailCode.length === 6;

  return (
    <>
    <form class="scr" onSubmit={submit}>
      <h1 class="scr__title">{step === 'pin' ? t('driver.signin.title') : step === 'email' ? t(reset ? 'account.safety.resetTitle' : 'account.safety.signupTitle') : t('driver.signin.codeTitle')}</h1>
      <p class="scr__lede">{step === 'pin' ? t('driver.signin.lede') : step === 'email' ? t(reset ? 'account.safety.resetLede' : 'account.safety.signupLede') : t('driver.signin.codeLede')}</p>

      {inviteOver && step === 'pin' && !error ? <Note tone="info" icon="info" title={t(`driver.welcome.over.${inviteOver}` as MessageKey)} detail={t(inviteOver === 'used' ? 'driver.welcome.over.usedDetail' : 'driver.welcome.over.detail')} /> : null}
      <NeedsSignalNote title={t('common.needsSignal.signInTitle')} detail={t('common.needsSignal.signInDetail')} />
      {/* The PIN was right but this phone drives for nobody: the generic "you cannot open that" would send a driver
          looking for a problem with their PIN, when the fix is the number their fleet registered. */}
      {error?.code === 'ROLE_NOT_HELD' ? (
        <Note tone="warn" icon="block" title={t('driver.signin.notDriver')} detail={t('driver.signin.notDriverNote')} />
      ) : error?.code === 'UNAUTHORIZED' ? (
        /* The sign-in ended under them. One phone at a time means that is how a driver LEARNS somebody else signed
           in as them — so it says so, and says what undoes it, rather than a bare "sign in again". */
        <Note tone="warn" icon="lock" title={t('driver.signin.signedOutTitle')} detail={t('driver.signin.signedOutNote')} />
      ) : error && !confirming ? (
        /* On the email step the server's own sentence is the message: "that is not the recovery email on this account". */
        /* …and so it is where only their fleet's office can let them in again (2026-12-30). */
        step === 'email' || asksTheFleet(error) ? <RefusalNote error={error} /> : (
          <>
            <ErrorNote error={error} />
            <TestingAsk error={error} kind="carrier" config={driverConfig()} />
          </>
        )
      ) : null}

      <Card>
        {step === 'email' ? <EmailStep id="drv-mail" email={email} code={emailCode} onEmail={setEmail} onCode={setEmailCode} send={recovery.emailCode} disabled={busy} /> : phoneField}
        {step === 'pin' ? (
          <UnlockFirst state={unlock} phone={phone} config={driverConfig()} busy={busy} onTicket={(ticket) => busyWhile(() => onSignIn(phone, ticket))}>
            <div class="field">
              <span class="field__label">{t('driver.signin.pinLabel')}</span>
              <CodeBoxes id="drv-pin" label={t('driver.signin.pinLabel')} length={PIN_LENGTH} value={pin} onInput={setPin} disabled={busy} mask />
              {/* 2026-11-02 — the PIN's own way round, under the PIN (it stood in the foot with four other links). */}
              <button type="button" class="btn btn--link field__aside" onClick={() => setStep('phone')} disabled={busy}>
                <Icon name="key" size={20} class="btn__ic" />
                <span>{t('driver.signin.firstTime')}</span>
              </button>
            </div>
          </UnlockFirst>
        ) : null}
        {step === 'code' && confirmed ? <p class="hint">{t('account.truecaller.confirmed')}</p> : null}
        {step === 'code' && !confirmed ? (
          <>
            <div class="field">
              <span class="field__label">{t('driver.signin.codeLabel')}</span>
              <CodeBoxes id="drv-code" label={t('driver.signin.codeLabel')} length={6} value={code} onInput={setCode} disabled={busy} />
            </div>
            {testCode ? <p class="hint">{t('driver.signin.testCode', { code: testCode })}</p> : null}
            <OtherWays
              config={driverConfig()}
              phone={phone}
              sentAt={sent.at}
              sentVia={sent.via}
              busy={busy}
              onSend={(w) =>
                void busyWhile(async () => {
                  const again = await onSendCode(phone, w);
                  if (again === null) return;
                  setSent({ at: Date.now(), via: w });
                  setTestCode(again);
                })
              }
            />
          </>
        ) : null}
        {step === 'code' ? (
          <div class="field">
            <span class="field__label">{t('driver.signin.newPinLabel')}</span>
            <CodeBoxes id="drv-new-pin" label={t('driver.signin.newPinLabel')} length={PIN_LENGTH} value={pin} onInput={setPin} disabled={busy} />
            <PinGuessHint pin={pin} />
          </div>
        ) : null}
        {step === 'email' ? null : <p class="card__note">{t('driver.signin.phoneNote')}</p>}
      </Card>

      {faceFirst ? null : (
        <div class="scr__cta">
          <Button type="submit" disabled={!ready} busy={busy}>
            {step === 'pin' ? t('driver.signin.continue') : step === 'phone' ? t('driver.signin.sendCode') : step === 'email' ? t(reset ? 'account.safety.resetCta' : 'account.safety.signupCta') : t('driver.signin.savePin')}
          </Button>
        </div>
      )}
      {/* The call for somebody with no account yet, with the form — not in the middle of choosing a PIN. */}
      {step === 'pin' || step === 'phone' ? (
        <div class="linkcol">
          <SignUpLink role="driver" />
        </div>
      ) : null}

      {step === 'pin' ? (
        <Card title={t('driver.signin.whyTitle')} tone="soft">
          <Checklist items={[t('driver.signin.why1'), t('driver.signin.why2'), t('driver.signin.why3')]} />
        </Card>
      ) : null}

      {/* 2026-11-02 — pinned to the bottom until signed in (the owner: "that clutter would be better off in a sticky footer
          for as long as the page goes. It changes after the sign in"): Back from choosing a PIN to the PIN, Help — the
          cases a code to the number cannot solve, and how signing in works — Read aloud and the other apps. */}
      <SignedOutBar onBack={step === 'pin' ? undefined : () => (busy ? undefined : back())} backKey={step} help={{ app: 'driver', api: recovery }} aloud={() => t('driver.signin.aloud')} />
    </form>
    {/* Outside the form: Enter in one of its fields must not submit the sign-in behind it. */}
    <NewDeviceSheet
      open={confirming}
      onClose={() => setClosedFor(error)}
      api={recovery}
      phone={phone}
      onConfirmed={() => {
        setClosedFor(error);
        void busyWhile(() => onSignIn(phone, pin));
      }}
    />
    </>
  );
}
