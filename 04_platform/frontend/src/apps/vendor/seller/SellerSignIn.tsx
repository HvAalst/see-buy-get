import { useState } from 'preact/hooks';
import { CodeWayChoice, OtherWays, rememberedWay, type CodeWay } from '../../../shared/account/CodeWays';
import { ComputerSignIn } from '../../../shared/account/ComputerSignIn';
import { EmailStep } from '../../../shared/account/EmailStep';
import { NewDeviceSheet } from '../../../shared/account/NewDeviceSheet';
import { PIN_LENGTH, isNewDevice, pinGuessable } from '../../../shared/account/pin';
import { PinGuessHint } from '../../../shared/account/PinGuessHint';
import { recoveryApi } from '../../../shared/account/recovery';
import { TruecallerOffer } from '../../../shared/account/Truecaller';
import { UnlockFirst, useUnlockFirst } from '../../../shared/account/UnlockFirst';
import { AgreementBlock } from '../../../shared/documents/Agreement';
import { useT } from '../../../shared/i18n';
import { countryOfNumber } from '../../../shared/phone/dial';
import { useStep } from '../../../shared/steps';
import { Button, Card, CodeBoxes, ErrorNote, Note, PhoneField, RefusalNote } from '../../../shared/ui';
import { SignUpLink } from '../../../shared/ui/AllAppsLink';
import { SignedOutBar } from '../../../shared/ui/SignedOutBar';
import { vendorConfig } from '../api';
import { digitsReady, phoneReady } from './logic';
import type { SellerActions, SellerState } from './useSellerApp';

// Built once: the doors a person uses before they are signed in.
const recovery = recoveryApi(vendorConfig());

/**
 * 2026-12-30 — HOW SOMEBODY WHO SELLS IN A CHAT SIGNS IN: their phone number and their PIN, as in the Send and the Driver app. A PIN
 * forgotten is replaced by a code to the number. A store with an email and a password has its own sign-in, one tap away.
 */
export function SellerSignIn({ state, actions, onWebStore }: { state: SellerState; actions: SellerActions; onWebStore: () => void }) {
  const t = useT();
  const { step } = state;
  const busy = state.busy === 'signin';
  const [closedFor, setClosedFor] = useState<unknown>(null);
  const [way, setWay] = useState<CodeWay>(rememberedWay());
  // A PIN typed on a phone no code was ever typed on: not an error, a step — the code, once.
  const confirming = step === 'login' && isNewDevice(state.error) && closedFor !== state.error;
  const unlock = useUnlockFirst(state.phone);
  useStep('sign-in', confirming ? 'device' : ({ login: 'ask', phone: 'new', code: 'code', pin: 'pin', email: 'mail' } as const)[step]);
  const back = step === 'code' ? () => actions.setStep('phone') : step === 'pin' ? () => actions.setStep('phone') : step === 'email' ? () => actions.setStep('pin') : step === 'phone' ? () => actions.setStep('login') : undefined;
  const title = t(step === 'email' ? (state.emailReset ? 'account.safety.resetTitle' : 'account.safety.signupTitle') : (({ login: 'seller.signin.title', phone: 'seller.signin.phoneTitle', code: 'seller.signin.codeTitle', pin: 'seller.signin.pinTitle' }) as const)[step]);
  const lede = step === 'code' ? t('seller.signin.codeLede', { phone: state.phone }) : t(step === 'email' ? (state.emailReset ? 'account.safety.resetLede' : 'account.safety.signupLede') : (({ login: 'seller.signin.lede', phone: 'seller.signin.phoneLede', pin: 'seller.signin.pinLede' }) as const)[step]);

  return (
    <div class="scr">
      <h1 class="scr__title">{title}</h1>
      <p class="scr__lede">{lede}</p>
      {state.error && !confirming ? step === 'email' ? <RefusalNote error={state.error} /> : <ErrorNote error={state.error} showDetail /> : null}
      {state.noStore ? <Note tone="info" icon="info" title={t('seller.signin.noStore')} detail={t('seller.signin.noStoreSub')} /> : null}

      <Card>
        {step === 'login' && state.phoneKnown ? (
          <div class="field">
            <span class="field__label">{t('seller.signin.phone')}</span>
            <p class="signedas"><bdi dir="ltr">{state.phone}</bdi></p>
            <Button variant="link" icon="refresh" full={false} chevron={false} onClick={actions.forgetPhone}>
              {t('seller.signin.notYou')}
            </Button>
          </div>
        ) : step === 'login' || step === 'phone' ? (
          <div class="field">
            <label class="field__label" for="seller-phone">
              {t('seller.signin.phone')}
            </label>
            <PhoneField id="seller-phone" value={state.phone} onInput={(phone) => actions.set({ phone })} enterKeyHint={step === 'phone' ? 'send' : 'next'} />
          </div>
        ) : null}

        {step === 'phone' ? (
          <>
            <CodeWayChoice config={vendorConfig()} phone={state.phone} value={way} onChange={setWay} />
            <TruecallerOffer config={vendorConfig()} phone={state.phone} disabled={busy || !phoneReady(state.phone)} onConfirmed={actions.truecallerConfirmed} onFallback={() => actions.requestCode('sms')} />
          </>
        ) : null}

        {step === 'login' ? (
          <UnlockFirst state={unlock} phone={state.phone} config={vendorConfig()} busy={busy} onTicket={(ticket) => actions.submitLogin(ticket)}>
            <div class="field">
              <span class="field__label">{t('seller.signin.pin')}</span>
              <CodeBoxes id="seller-pin" label={t('seller.signin.pin')} length={PIN_LENGTH} value={state.pin} onInput={(pin) => actions.set({ pin })} disabled={busy} mask />
              <Button variant="link" icon="key" full={false} class="field__aside" onClick={() => actions.setStep('phone')}>
                {t('seller.signin.forgot')}
              </Button>
            </div>
          </UnlockFirst>
        ) : null}

        {step === 'code' ? (
          <>
            <div class="field">
              <span class="field__label">{t('seller.signin.code')}</span>
              <CodeBoxes id="seller-code" label={t('seller.signin.code')} length={6} value={state.code} onInput={(code) => actions.set({ code })} disabled={busy} />
              <Button variant="link" icon="refresh" full={false} class="field__aside" onClick={() => void actions.requestCode(state.codeVia)}>
                {t('seller.signin.newCode')}
              </Button>
            </div>
            {state.devCode ? <p class="hint">{t('seller.signin.testCode', { code: state.devCode })}</p> : null}
            <OtherWays config={vendorConfig()} phone={state.phone} sentAt={state.codeSentAt ?? 0} sentVia={state.codeVia ?? 'sms'} busy={busy} onSend={(w) => void actions.requestCode(w)} />
          </>
        ) : null}

        {step === 'pin' ? (
          <>
            <div class="field">
              <span class="field__label">{t('seller.signin.newPin')}</span>
              <CodeBoxes id="seller-newpin" label={t('seller.signin.newPin')} length={PIN_LENGTH} value={state.pin} onInput={(pin) => actions.set({ pin })} disabled={busy} />
            </div>
            <PinGuessHint pin={state.pin} />
            <AgreementBlock agreed={state.agreement} onChange={(agreement) => actions.set({ agreement })} countries={[countryOfNumber(state.phone)]} />
          </>
        ) : null}

        {step === 'email' ? <EmailStep id="seller" email={state.email} code={state.emailCode} onEmail={(email) => actions.set({ email })} onCode={(emailCode) => actions.set({ emailCode })} send={recovery.emailCode} disabled={busy} /> : null}
      </Card>

      {step === 'login' && unlock.offered ? null : (
        <div class="scr__cta">
          {step === 'login' ? (
            <Button chevron={false} busy={busy} disabled={!phoneReady(state.phone) || !digitsReady(state.pin, PIN_LENGTH)} onClick={() => void actions.submitLogin()}>
              {t('seller.signin.signIn')}
            </Button>
          ) : step === 'phone' ? (
            <Button chevron={false} busy={busy} disabled={!phoneReady(state.phone)} onClick={() => void actions.requestCode(way)}>
              {t('seller.signin.sendCode')}
            </Button>
          ) : step === 'code' ? (
            <Button chevron={false} busy={busy} disabled={!digitsReady(state.code, 6)} onClick={() => void actions.submitCode()}>
              {t('seller.signin.checkCode')}
            </Button>
          ) : step === 'pin' ? (
            <Button chevron={false} busy={busy} disabled={!digitsReady(state.pin, PIN_LENGTH) || pinGuessable(state.pin) || !state.agreement} onClick={() => void actions.submitPin()}>
              {t('seller.signin.savePin')}
            </Button>
          ) : (
            <Button chevron={false} busy={busy} disabled={!state.email.trim() || !digitsReady(state.emailCode, 6)} onClick={() => void actions.submitPin()}>
              {t(state.emailReset ? 'account.safety.resetCta' : 'account.safety.signupCta')}
            </Button>
          )}
        </div>
      )}

      {step === 'login' ? (
        <div class="linkcol">
          <SignUpLink role="vendor" />
          {/* The other kind of store: an email, a password, and a web shop behind it. */}
          <Button variant="link" icon="mail" onClick={onWebStore}>
            {t('seller.signin.webStore')}
          </Button>
        </div>
      ) : null}

      {/* 2026-12-31 — on a computer: the code their phone scans, as at every other sign-in (shared/account/ComputerSignIn.tsx). */}
      {step === 'login' ? <ComputerSignIn config={vendorConfig()} app="vendor" onConnected={actions.computerConnected} /> : null}

      <SignedOutBar onBack={back} backKey={step} help={{ app: 'vendor', api: recovery }} aloud={() => `${title}. ${lede}`} />
      <NewDeviceSheet
        open={confirming}
        onClose={() => setClosedFor(state.error)}
        api={recovery}
        phone={state.phone}
        onConfirmed={() => {
          setClosedFor(state.error);
          void actions.submitLogin();
        }}
      />
    </div>
  );
}
