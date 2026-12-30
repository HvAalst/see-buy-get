import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { OtherWays, rememberWay, type CodeWay } from '../../../shared/account/CodeWays';
import { EmailStep } from '../../../shared/account/EmailStep';
import { PinGuessHint } from '../../../shared/account/PinGuessHint';
import { PIN_LENGTH, pinGuessable } from '../../../shared/account/pin';
import { recoveryApi } from '../../../shared/account/recovery';
import type { DriverInvitationView, HeldInvite } from '../../../shared/driverInvite';
import { LOCALE_ENDONYMS, localeChosen, localesOfCountry, localesWithWords, setLocale, useLocale, useT } from '../../../shared/i18n';
import { firstGuess } from '../../../shared/phone/dial';
import { useStep } from '../../../shared/steps';
import { Button, CodeBoxes, ErrorNote, Icon, NeedsSignalNote, ReadAloud, RefusalNote } from '../../../shared/ui';
import { BootScreen } from '../../../shared/ui/BootScreen';
import { confirmInvite, driverConfig, inviteWays, readDriverInvite, sendInviteCode } from '../api';
import { CodePicture, PinPicture, WELCOME_PICTURES } from './WelcomePictures';

/**
 * 2026-12-30 — THE FIRST TIME IN THE DRIVER APP, FROM THE OFFICE'S INVITATION (the owner: "We must keep the onboarding friction low for them
 * since they might be less literate. from changing language, to using the fleet sign in code to actualy start using the app").
 *
 * One thing on a screen, each with a picture and a speaker that reads it out: the language first, in its own letters; who invites them and
 * the four things to do; the code, sent to the number their office registered, so nobody types a number; five digits of their own. No email
 * address, and nothing of the fleet's own sign-in, which is the office's. What comes after — the app on the phone, a practice round — is
 * asked once they are in (FirstDaySheet.tsx).
 *
 * Somebody who has five digits already, from another app of ours, types those. Whoever lost them, or has a new phone, chooses new ones: the
 * same link is their way back in.
 */
export type InviteOver = 'used' | 'ended' | 'unknown';

export interface WelcomeScreenProps {
  invite: HeldInvite;
  /** The number was confirmed by the code: the PIN is chosen without another. */
  onPhoneConfirmed: (phone: string) => void;
  onSetPin: (phone: string, code: string, pin: string, recovery?: { email: string; code: string }) => Promise<'ok' | 'email' | 'email-reset' | 'failed'>;
  onSignIn: (phone: string, pin: string) => Promise<boolean>;
  /** Signed in: the invitation did its work. */
  onDone: () => void;
  /** To the sign-in everybody has: by choice, or because this invitation opens nothing (any more). */
  onLeave: (why?: InviteOver) => void;
  error: SbgError | null;
}

type Step = 'lang' | 'hello' | 'code' | 'pin' | 'known' | 'email';
const recovery = recoveryApi(driverConfig());

export function WelcomeScreen({ invite, onPhoneConfirmed, onSetPin, onSignIn, onDone, onLeave, error }: WelcomeScreenProps) {
  const t = useT();
  const locale = useLocale();
  const [view, setView] = useState<DriverInvitationView | null>(null);
  const [away, setAway] = useState(false);
  // The language is asked first, unless the office said it or somebody chose one on this phone.
  const [step, setStep] = useState<Step>(() => (invite.lang || localeChosen() ? 'hello' : 'lang'));
  const [before, setBefore] = useState<Step>('hello');
  const [allLangs, setAllLangs] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<SbgError | null>(null);
  const [sent, setSent] = useState<{ at: number; via: CodeWay }>({ at: 0, via: 'sms' });
  const [testCode, setTestCode] = useState('');
  const [code, setCode] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [email, setEmail] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [reset, setReset] = useState(false);
  /** They said they lost their digits: after another code, new ones are chosen, not asked for. */
  const wantsNew = useRef(false);
  const phoneKnown = useRef(false);
  useStep('sign-in', ({ lang: 'new', hello: 'new', code: 'code', pin: 'pin', known: 'ask', email: 'mail' } as const)[step]);

  const read = async () => {
    setAway(false);
    const r = await readDriverInvite(invite.code);
    if (r.error) {
      if (r.error.code === 'NOT_FOUND') return onLeave('unknown');
      return setAway(true);
    }
    if (r.data!.state !== 'open') return onLeave(r.data!.state);
    setView(r.data!);
  };
  useEffect(() => {
    void read();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invite.code]);

  const go = (to: Step) => {
    setRefused(null);
    setStep(to);
    globalThis.scrollTo?.(0, 0);
  };
  const busyWhile = async (work: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setRefused(null);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };

  const send = (via?: CodeWay) =>
    busyWhile(async () => {
      const r = await sendInviteCode(invite.code, via);
      if (r.error) return setRefused(r.error);
      if (via && via !== 'sms') rememberWay(via);
      setSent({ at: Date.now(), via: r.data?.via ?? via ?? 'sms' });
      setTestCode(r.data?.code ?? '');
      setCode('');
      setPin('');
      setStep('code');
    });

  const confirm = (typed: string) =>
    busyWhile(async () => {
      const r = await confirmInvite(invite.code, typed);
      if (r.error) {
        setCode('');
        return setRefused(r.error);
      }
      setPhone(r.data!.phone);
      phoneKnown.current = false;
      onPhoneConfirmed(r.data!.phone);
      setPin('');
      go(r.data!.hasPin && !r.data!.again && !wantsNew.current ? 'known' : 'pin');
    });

  const save = (withEmail?: { email: string; code: string }) =>
    busyWhile(async () => {
      const next = await onSetPin(phone, '', pin, withEmail);
      if (next === 'ok') return onDone();
      if (next === 'email' || next === 'email-reset') {
        setReset(next === 'email-reset');
        go('email');
      }
    });

  const withTheirs = (typed: string) =>
    busyWhile(async () => {
      if (!phoneKnown.current) {
        const known = await recovery.confirmDevice(phone);
        if (known.error) return setRefused(known.error);
        phoneKnown.current = true;
      }
      if (await onSignIn(phone, typed)) return onDone();
      setPin('');
    });

  if (away)
    return (
      <div class="scr welcome">
        <NeedsSignalNote title={t('common.needsSignal.signInTitle')} detail={t('common.needsSignal.signInDetail')} />
        <h1 class="scr__title">{t('driver.welcome.away')}</h1>
        <Button chevron={false} onClick={() => void read()}>
          {t('driver.welcome.tryAgain')}
        </Button>
        <Button variant="link" icon="key" onClick={() => onLeave()}>
          {t('driver.welcome.otherWay')}
        </Button>
      </div>
    );
  if (!view) return <BootScreen text={t('driver.boot')} />;

  const names = { name: view.name, fleet: view.fleet, ending: view.phoneEnding };
  const again = view.again;
  const does = again
    ? [t('driver.welcome.do.code', names), t('driver.welcome.do.newPin')]
    : [t('driver.welcome.do.code', names), t('driver.welcome.do.pin'), t('driver.welcome.do.app'), t('driver.welcome.do.vehicle')];
  // What the last tap was told, by the server or by the app: never both.
  const said = refused ?? (step === 'pin' || step === 'known' || step === 'email' ? error : null);
  const proofGone = said?.code === 'PHONE_NOT_VERIFIED';

  if (step === 'lang') {
    const written = localesWithWords();
    const here = localesOfCountry(firstGuess());
    const near = written.filter((l) => here.includes(l) || l === locale);
    const offered = allLangs || near.length < 2 ? written : near;
    return (
      <div class="scr welcome" data-welcome="lang">
        <h1 class="scr__title">
          <Icon name="globe" size={26} /> {t('common.language')}
        </h1>
        <div class="welcome__langs">
          {offered.map((l) => (
            <button
              key={l}
              type="button"
              lang={l}
              dir="auto"
              class="welcome__langbtn"
              onClick={() => {
                setLocale(l);
                go(before);
              }}
            >
              {LOCALE_ENDONYMS[l]}
            </button>
          ))}
        </div>
        {offered.length < written.length ? (
          <Button variant="link" icon="globe" onClick={() => setAllLangs(true)}>
            {t('common.otherLanguages')}
          </Button>
        ) : null}
      </div>
    );
  }

  const top = (title: string, aloud: () => string) => (
    <>
      <div class="welcome__top">
        <button
          type="button"
          class="welcome__lang"
          aria-label={`${t('common.language')}: ${LOCALE_ENDONYMS[locale]}`}
          onClick={() => {
            setBefore(step);
            setStep('lang');
          }}
        >
          <Icon name="globe" size={20} />
          <span>{LOCALE_ENDONYMS[locale]}</span>
        </button>
        <ReadAloud compact text={aloud} />
      </div>
      <h1 class="scr__title">{title}</h1>
    </>
  );
  const notes = said ? (
    <>
      {step === 'email' || said.code === 'FORBIDDEN' ? <RefusalNote error={said} /> : <ErrorNote error={said} showDetail />}
      {proofGone ? (
        <Button chevron={false} busy={busy} onClick={() => void send()}>
          {t('driver.welcome.newCode')}
        </Button>
      ) : null}
    </>
  ) : null;
  // The one way on of a step. Where the number has to be confirmed again nothing else can go through: the new code stands in its place.
  const on = (label: string, ready = true, stays = false) =>
    proofGone ? null : (
      <div class={stays ? 'scr__cta welcome__cta' : 'scr__cta'}>
        <Button type="submit" busy={busy} disabled={!ready}>
          {label}
        </Button>
      </div>
    );
  const form = (act: () => unknown, children: ComponentChildren) => (
    <form
      class="scr welcome"
      data-welcome={step}
      onSubmit={(e: JSX.TargetedEvent<HTMLFormElement>) => {
        e.preventDefault();
        void act();
      }}
    >
      {children}
    </form>
  );

  if (step === 'hello')
    return form(
      () => send(),
      <>
        {top(t(again ? 'driver.welcome.titleAgain' : 'driver.welcome.title', names), () => [t(again ? 'driver.welcome.titleAgain' : 'driver.welcome.title', names), t(again ? 'driver.welcome.ledeAgain' : 'driver.welcome.lede', names), ...does].join('. '))}
        <p class="scr__lede">{t(again ? 'driver.welcome.ledeAgain' : 'driver.welcome.lede', names)}</p>
        <ol class="welcome__steps">
          {does.map((say, i) => {
            const Picture = WELCOME_PICTURES[i];
            return (
              <li key={say} class="welcome__step">
                <span class="welcome__pic">
                  <Picture />
                </span>
                <span class="welcome__say">
                  <span class="welcome__n">{i + 1}</span>
                  <span>{say}</span>
                </span>
              </li>
            );
          })}
        </ol>
        {notes}
        {on(t('driver.welcome.start'), true, true)}
        <Button variant="link" icon="key" onClick={() => onLeave()}>
          {t('driver.welcome.otherWay')}
        </Button>
      </>,
    );

  if (step === 'code')
    return form(
      () => (code.length === 6 ? confirm(code) : undefined),
      <>
        {top(t('driver.welcome.code.title'), () => `${t('driver.welcome.code.title')}. ${t('driver.welcome.code.lede', names)}`)}
        <span class="welcome__pic welcome__pic--one">
          <CodePicture />
        </span>
        <p class="scr__lede">{t('driver.welcome.code.lede', names)}</p>
        <CodeBoxes
          id="welcome-code"
          label={t('driver.signin.codeLabel')}
          length={6}
          value={code}
          disabled={busy}
          onInput={(v) => {
            setCode(v);
            // The last digit is the tap: nothing else is left to do here.
            if (v.length === 6) void confirm(v);
          }}
        />
        {testCode ? <p class="hint">{t('driver.signin.testCode', { code: testCode })}</p> : null}
        {notes}
        {on(t('common.next'), code.length === 6)}
        <OtherWays config={() => inviteWays(invite.code)} phone={`000000000${view.phoneEnding}`} sentAt={sent.at} sentVia={sent.via} busy={busy} onSend={(via) => void send(via)} />
        <p class="card__note">{t('driver.welcome.code.none', names)}</p>
        <Button variant="link" icon="refresh" disabled={busy} onClick={() => void send()}>
          {t('driver.welcome.newCode')}
        </Button>
      </>,
    );

  if (step === 'known')
    return form(
      () => (pin.length === PIN_LENGTH ? withTheirs(pin) : undefined),
      <>
        {top(t('driver.welcome.known.title'), () => `${t('driver.welcome.known.title')}. ${t('driver.welcome.known.lede')}`)}
        <span class="welcome__pic welcome__pic--one">
          <PinPicture />
        </span>
        <p class="scr__lede">{t('driver.welcome.known.lede')}</p>
        <CodeBoxes id="welcome-known" label={t('driver.signin.pinLabel')} length={PIN_LENGTH} value={pin} onInput={setPin} disabled={busy} mask />
        {notes}
        {on(t('driver.signin.continue'), pin.length === PIN_LENGTH)}
        <Button
          variant="link"
          icon="key"
          disabled={busy}
          onClick={() => {
            wantsNew.current = true;
            setPin('');
            go('pin');
          }}
        >
          {t('driver.welcome.known.lost')}
        </Button>
      </>,
    );

  if (step === 'email')
    return form(
      () => (email.trim() && emailCode ? save({ email: email.trim(), code: emailCode }) : undefined),
      <>
        {top(t(reset ? 'account.safety.resetTitle' : 'account.safety.signupTitle'), () => t(reset ? 'account.safety.resetLede' : 'account.safety.signupLede'))}
        <p class="scr__lede">{t(reset ? 'account.safety.resetLede' : 'account.safety.signupLede')}</p>
        <EmailStep id="welcome-mail" email={email} code={emailCode} onEmail={setEmail} onCode={setEmailCode} send={recovery.emailCode} disabled={busy} />
        {notes}
        {on(t(reset ? 'account.safety.resetCta' : 'account.safety.signupCta'), Boolean(email.trim() && emailCode))}
      </>,
    );

  return form(
    () => (pin.length === PIN_LENGTH && !pinGuessable(pin) ? save() : undefined),
    <>
      {top(t('driver.welcome.pin.title'), () => `${t('driver.welcome.pin.title')}. ${t('driver.welcome.pin.lede')}`)}
      <span class="welcome__pic welcome__pic--one">
        <PinPicture />
      </span>
      <p class="scr__lede">{t('driver.welcome.pin.lede')}</p>
      <CodeBoxes id="welcome-pin" label={t('driver.signin.newPinLabel')} length={PIN_LENGTH} value={pin} onInput={setPin} disabled={busy} />
      <PinGuessHint pin={pin} />
      {notes}
      {on(t('driver.welcome.pin.save'), pin.length === PIN_LENGTH && !pinGuessable(pin))}
    </>,
  );
}
