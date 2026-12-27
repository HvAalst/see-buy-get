import { useStep } from '../../../shared/steps';
import { SignedOutBar } from '../../../shared/ui/SignedOutBar';
import { AgreementBlock } from '../../../shared/documents/Agreement';
import { countryOfNumber } from '../../../shared/phone/dial';
import { Button, Card, Checklist, CodeBoxes, ErrorNote, Note, RefusalNote, PhoneField as CountryPhoneField } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import { canPickContact } from '../../../shared/device';
import { codeReady, phoneReady, pinBlocker } from '../logic';
import type { SendActions, SendState } from '../useSendApp';
import { useState } from 'preact/hooks';
import { EmailStep } from '../../../shared/account/EmailStep';
import { NewDeviceSheet } from '../../../shared/account/NewDeviceSheet';
import { PIN_LENGTH, isNewDevice, pinGuessable } from '../../../shared/account/pin';
import { recoveryApi } from '../../../shared/account/recovery';
import { UnlockFirst, useUnlockFirst } from '../../../shared/account/UnlockFirst';
import { sendConfig } from '../api';
import { ComputerSignIn } from '../../../shared/account/ComputerSignIn';
import { TestingAsk } from '../../../shared/opening/TestingAsk';
import { CodeWayChoice, OtherWays, rememberedWay, type CodeWay } from '../../../shared/account/CodeWays';
import { TruecallerOffer } from '../../../shared/account/Truecaller';

// Built once: the doors a person uses before they are signed in.
const recovery = recoveryApi(sendConfig());

export interface AuthScreenProps {
  state: SendState;
  actions: SendActions;
}

/**
 * The consumer sign-in. Two ways in: a returning person enters their phone + 4-digit PIN (login); a
 * new person verifies their phone by a one-time code, then chooses a PIN (enroll). The PIN is the
 * everyday credential; the code is the fallback whenever the PIN is forgotten or locked. One solid
 * blue CTA per step; the mode/step switches are plain links.
 */
export function AuthScreen({ state, actions }: AuthScreenProps) {
  const t = useT();
  const busy = state.authBusy;
  useStep('sign-in', state.authMode === 'login' ? (isNewDevice(state.authError) ? 'device' : 'ask') : ({ phone: 'new', code: 'code', pin: 'pin', email: 'mail' } as const)[state.authStep]);

  return (
    <div class="scr">
      {state.invited ? <Note tone="ok" icon="person" title={t('send.auth.invitedTitle')} detail={t('send.auth.invitedDetail')} /> : null}
      {/* From a shop's checkout: the ONE thing to get right is which number — the one the shop is given. */}
      {state.following ? <Note tone="ok" icon="box" title={t('send.auth.followTitle')} detail={t('send.auth.followDetail')} /> : null}

      {state.authMode === 'login' ? (
        <LoginView state={state} actions={actions} busy={busy} />
      ) : (
        <EnrollView state={state} actions={actions} busy={busy} />
      )}

      {/* 2026-12-26 — on a computer: the code its owner's phone scans (shared/account/ComputerSignIn.tsx). Not once a code was sent to a number. */}
      {state.authMode === 'login' || state.authStep === 'phone' ? <ComputerSignIn config={sendConfig()} app="genesis" onConnected={actions.computerConnected} /> : null}

      {/* 2026-11-02 — the bar every sign-in screen has (the owner: "that clutter would be better off in a sticky footer"):
          Back from a code or a PIN to the number, Help — the cases a code to the number cannot solve, and how signing in
          works — Read aloud and the other apps. In the page, not pinned: Send and Track are open to everybody, so the
          bottom of this screen is already the app's own tab bar, and a second bar over it would take two bars' height. */}
      <SignedOutBar
        inline
        onBack={state.authMode === 'enroll' && state.authStep !== 'phone' ? () => actions.authBack() : undefined}
        backKey={state.authStep}
        help={{ app: 'send', api: recovery }}
        aloud={() =>
          state.authMode === 'login'
            ? t('send.auth.aloudLogin')
            : state.authStep === 'phone'
              ? t('send.auth.aloudPhone')
              : state.authStep === 'code'
                ? t('send.auth.aloudCode')
                : t('send.auth.aloudPin')
        }
      />
    </div>
  );
}

/** A phone-number field with the optional "pick from contacts" shortcut (Android only; hidden elsewhere). */
function PhoneField({ id, state, actions, hint }: { id: string; state: SendState; actions: SendActions; hint: 'send' | 'next' }) {
  const t = useT();
  return (
    <div class="field">
      <label class="field__label" for={id}>{t('send.auth.yourPhone')}</label>
      <CountryPhoneField id={id} value={state.authPhone} onInput={(v) => actions.setAuthPhone(v)} enterKeyHint={hint} />
      {canPickContact() ? (
        <Button variant="link" icon="person" chevron={false} onClick={() => void actions.pickContact()}>{t('send.pickContacts')}</Button>
      ) : null}
    </div>
  );
}

function LoginView({ state, actions, busy }: { state: SendState; actions: SendActions; busy: boolean }) {
  const t = useT();
  // PIN-only ONLY when the number was remembered from a prior session — never just because a digit was
  // typed (that would collapse the field mid-entry for a first-time signer).
  const known = state.phoneKnown;
  const ready = phoneReady(state.authPhone) && codeReady(state.authPin, PIN_LENGTH);
  // A PIN typed on a phone or browser no code was ever typed on: not an error, a step — the code, once.
  const [closedFor, setClosedFor] = useState<unknown>(null);
  const confirming = isNewDevice(state.authError) && closedFor !== state.authError;
  // 2026-11-02 — where the fingerprint or face was turned on for this number here, it is the first choice; the PIN is one tap away.
  const unlock = useUnlockFirst(state.authPhone);
  return (
    <>
      <h1 class="scr__title">{t('send.auth.loginTitle')}</h1>
      <p class="scr__lede">{known ? t('send.auth.ledeKnown') : t('send.auth.ledeNew')}</p>

      {state.authError && !confirming ? <ErrorNote error={state.authError} /> : null}

      <Card>
        {known ? (
          <div class="field">
            <span class="field__label">{t('send.auth.yourPhone')}</span>
            <p class="signedas">{state.authPhone}</p>
            <Button variant="link" icon="refresh" chevron={false} onClick={() => actions.setAuthPhone('')}>{t('send.auth.notYou')}</Button>
          </div>
        ) : (
          <PhoneField id="auth-phone" state={state} actions={actions} hint="next" />
        )}
        <UnlockFirst state={unlock} phone={state.authPhone} config={sendConfig()} busy={busy} onTicket={(ticket) => actions.submitLogin(ticket)}>
          <div class="field">
            <span class="field__label">{t('send.auth.pin')}</span>
            <CodeBoxes id="auth-pin" label={t('send.auth.pin')} length={PIN_LENGTH} value={state.authPin} onInput={actions.setAuthPin} disabled={busy} mask />
            {/* 2026-11-02 — the PIN's own way round, under the PIN (it stood in the foot with the other links). */}
            <Button variant="link" icon="key" full={false} class="field__aside" onClick={() => actions.setAuthMode('enroll')}>{t('send.auth.forgot')}</Button>
          </div>
        </UnlockFirst>
      </Card>

      {unlock.offered ? null : (
        <div class="scr__cta">
          <Button chevron={false} onClick={() => void actions.submitLogin()} disabled={!ready} busy={busy}>
            {t('send.auth.signIn')}
          </Button>
        </div>
      )}

      {/* Forgot-PIN and sign-up are the same step here — a code, then a PIN — but they are two questions, so two links: the
          first under the PIN, this one with the form, as the call it is for somebody with no account yet. */}
      <Button variant="link" icon="plus" onClick={() => actions.setAuthMode('enroll')}>{t('send.auth.newHere')}</Button>
      <NewDeviceSheet
        open={confirming}
        onClose={() => setClosedFor(state.authError)}
        api={recovery}
        phone={state.authPhone}
        onConfirmed={() => {
          setClosedFor(state.authError);
          void actions.submitLogin();
        }}
      />
    </>
  );
}

function EnrollView({ state, actions, busy }: { state: SendState; actions: SendActions; busy: boolean }) {
  const t = useT();
  // 2026-11-16 — how the code comes: by text, or an app offered for this number (the plan's D2 and D3).
  const [way, setWay] = useState<CodeWay>(rememberedWay());
  if (state.authStep === 'code') {
    return (
      <>
        <h1 class="scr__title">{t('send.auth.codeTitle')}</h1>
        <p class="scr__lede">{t('send.auth.codeLede', { phone: state.authPhone })}</p>
        {state.authError ? <ErrorNote error={state.authError} showDetail /> : null}
        <TestingAsk error={state.authError} kind="other" config={sendConfig()} />
        <Card>
          <div class="field">
            <span class="field__label">{t('send.auth.codeLabel')}</span>
            <CodeBoxes id="auth-otp" label={t('send.auth.codeLabel')} length={6} value={state.authCode} onInput={actions.setAuthCode} disabled={busy} />
            {/* 2026-11-02 — the code's own way round, under the code. Changing the number is Back, in the bar below. */}
            <Button variant="link" icon="refresh" full={false} class="field__aside" onClick={() => void actions.requestCode(state.authVia)}>{t('send.auth.newCode')}</Button>
          </div>
          {state.authDevCode ? <p class="hint">{t('send.auth.testCode', { code: state.authDevCode })}</p> : null}
          <OtherWays config={sendConfig()} phone={state.authPhone} sentAt={state.authSentAt ?? 0} sentVia={state.authVia ?? 'sms'} busy={busy} onSend={(w) => void actions.requestCode(w)} />
        </Card>
        <div class="scr__cta">
          <Button chevron={false} onClick={() => void actions.submitCode()} disabled={!codeReady(state.authCode, 6)} busy={busy}>
            {t('send.auth.checkCode')}
          </Button>
        </div>
      </>
    );
  }

  // A first PIN needs a recovery email: asked for only when the server says this person has none yet.
  if (state.authStep === 'email') {
    return (
      <>
        <h1 class="scr__title">{t(state.authReset ? 'account.safety.resetTitle' : 'account.safety.signupTitle')}</h1>
        <p class="scr__lede">{t(state.authReset ? 'account.safety.resetLede' : 'account.safety.signupLede')}</p>
        {/* The server's own sentence: "that is not the recovery email on this account" is the message, not a detail of one. */}
        {state.authError ? <RefusalNote error={state.authError} /> : null}
        <Card>
          <EmailStep id="auth" email={state.authEmail} code={state.authEmailCode} onEmail={actions.setAuthEmail} onCode={actions.setAuthEmailCode} send={recovery.emailCode} disabled={busy} />
        </Card>
        <div class="scr__cta">
          <Button chevron={false} onClick={() => void actions.submitEnroll()} disabled={!state.authEmail.trim() || !codeReady(state.authEmailCode, 6)} busy={busy}>
            {t(state.authReset ? 'account.safety.resetCta' : 'account.safety.signupCta')}
          </Button>
        </div>
      </>
    );
  }

  if (state.authStep === 'pin') {
    return (
      <>
        <h1 class="scr__title">{t('send.auth.pinTitle')}</h1>
        <p class="scr__lede">{t('send.auth.pinLede')}</p>
        {state.authError ? <ErrorNote error={state.authError} /> : null}
        <TestingAsk error={state.authError} kind="other" config={sendConfig()} />
        <Card>
          <div class="field">
            <span class="field__label">{t('send.newPin')}</span>
            <CodeBoxes id="auth-newpin" label={t('send.newPin')} length={PIN_LENGTH} value={state.authPin} onInput={actions.setAuthPin} disabled={busy} />
          </div>
          {/* Too easy to guess: said as it is typed, not after a round trip (2026-10-25). */}
          {pinGuessable(state.authPin) ? <p class="card__note" role="status">{t('account.pin.guessable')}</p> : null}
          {/* Where the account is made: everybody signing up agrees here (2026-10-25) — with their phone's country's own. */}
          <AgreementBlock agreed={state.authAgreement} onChange={actions.setAuthAgreement} countries={[countryOfNumber(state.authPhone)]} />
        </Card>
        <div class="scr__cta">
          <Button chevron={false} onClick={() => void actions.submitEnroll()} disabled={Boolean(pinBlocker(state.authPin, t)) || !state.authAgreement} busy={busy}>
            {t('send.auth.createAccount')}
          </Button>
          {!pinBlocker(state.authPin, t) && !state.authAgreement ? <p class="hint" style="margin-top:8px">{t('agreement.needed')}</p> : null}
        </div>
      </>
    );
  }

  return (
    <>
      <h1 class="scr__title">{t('send.auth.title')}</h1>
      <p class="scr__lede">{t('send.auth.lede')}</p>
      {/* With the server's own words: "use a mobile number" and "wait 40s" are the part somebody can act on. */}
      {state.authError ? <ErrorNote error={state.authError} showDetail /> : null}
      <TestingAsk error={state.authError} kind="other" config={sendConfig()} />
      <Card>
        <PhoneField id="enroll-phone" state={state} actions={actions} hint="send" />
        <CodeWayChoice config={sendConfig()} phone={state.authPhone} value={way} onChange={setWay} />
        <TruecallerOffer config={sendConfig()} phone={state.authPhone} disabled={busy || !phoneReady(state.authPhone)} onConfirmed={actions.truecallerConfirmed} onFallback={() => actions.requestCode('sms')} />
      </Card>
      <div class="scr__cta">
        <Button chevron={false} onClick={() => void actions.requestCode(way)} disabled={!phoneReady(state.authPhone)} busy={busy}>
          {t('send.auth.sendCode')}
        </Button>
      </div>
      {/* The other door, with the form it stands in for. */}
      <Button variant="link" icon="person" onClick={() => actions.setAuthMode('login')}>{t('send.auth.haveAccount')}</Button>
      <Card tone="soft">
        <Checklist items={[t('send.auth.perk1'), t('send.auth.perk2'), t('send.auth.perk3')]} />
      </Card>
    </>
  );
}
