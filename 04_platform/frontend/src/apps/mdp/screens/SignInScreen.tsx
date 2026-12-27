import { useStep } from '../../../shared/steps';
import { SignUpLink } from '../../../shared/ui/AllAppsLink';
import { SignedOutBar } from '../../../shared/ui/SignedOutBar';
import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { Button, Card, Checklist, ErrorNote, Icon, NeedsSignalNote, Sheet } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import type { SbgError } from '../../../lib/sbg';
import type { MdpActions } from '../useMdpApp';
import { StaffSignIn } from '../../agent/screens/StaffSignIn';
import { mdpConfig } from '../api';
import { HUB_STAFF_WORDS } from '../staffWords';
import { ConfirmDevice } from '../../../shared/account/ConfirmDevice';
import type { MdpState } from '../useMdpApp';
import { UnlockFirst, useUnlockFirst } from '../../../shared/account/UnlockFirst';
import { shopDeviceKey } from '../../../shared/account/shopDevice';
import { ComputerSignIn } from '../../../shared/account/ComputerSignIn';

/** 2026-11-02 — the hub's own fingerprint or face: by its address, with the key this phone holds for it. */
const HUB_PHONE = { keyOf: (email: string) => shopDeviceKey(email, 'hub') };

export interface SignInScreenProps {
  actions: MdpActions;
  error: SbgError | null;
  busy: boolean;
  /** Round 40 — a new phone for the hub: the code to its number, or first a number to send it to. */
  deviceAsk?: MdpState['deviceAsk'];
}

/** The real S2 sign-in (role: mdp) — the token binds to the hub's own DID. */
export function SignInScreen({ actions, error, busy, deviceAsk }: SignInScreenProps) {
  const t = useT();
  const [email, setEmail] = useState(actions.readEmail() ?? '');
  const [password, setPassword] = useState('');
  const [help, setHelp] = useState(false);
  // One of the hub's people, signing in as themselves (the ISO 28000 check: "a hub's own people by name").
  const [asStaff, setAsStaff] = useState(false);
  // 2026-11-02 (the owner: "ok go ahead with the fingerprint") — where it was turned on for this hub on this phone, the
  // first choice; the password one tap away. Never for the hub's people: they sign in as themselves, by PIN.
  const unlock = useUnlockFirst(email, HUB_PHONE);
  // One of the hub's people signs in on a screen of its own, which counts for itself (StaffSignIn).
  useStep('sign-in', deviceAsk ? 'device' : !asStaff && 'ask');
  if (deviceAsk) return <ConfirmDevice ask={deviceAsk} party="hub" busy={busy} error={error} onConfirm={(code) => void actions.confirmDevice(code)} onGivePhone={(phone) => void actions.giveDevicePhone(phone)} onBack={actions.cancelDeviceAsk} pair={{ config: mdpConfig(), onLinked: (signedIn) => void actions.devicePaired(signedIn) }} />;
  if (asStaff) return <StaffSignIn place="hub" config={mdpConfig()} words={HUB_STAFF_WORDS} onBack={() => setAsStaff(false)} onSession={actions.enterAsStaff} />;

  const submit = (e: JSX.TargetedEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (unlock.offered) return;
    void actions.signIn(email, password);
  };

  return (
    <form class="scr" onSubmit={submit}>
      <h1 class="scr__title">{t('mdp.signin.title')}</h1>
      <p class="scr__lede">{t('mdp.signin.lede')}</p>

      <NeedsSignalNote title={t('common.needsSignal.signInTitle')} detail={t('common.needsSignal.signInDetail')} />
      {error ? <ErrorNote error={error} /> : null}

      <Card>
        <div class="field">
          <label class="field__label" for="email">
            {t('mdp.signin.email')}
          </label>
          <input
            id="email"
            class="input"
            type="email"
            value={email}
            onInput={(e) => setEmail(e.currentTarget.value)}
            placeholder="hub@example.com"
            autocomplete="username"
            autocapitalize="none"
            spellcheck={false}
            enterkeyhint="next"
          />
        </div>
        <UnlockFirst state={unlock} phone={email} config={mdpConfig()} busy={busy} onTicket={(ticket) => actions.signIn(email, ticket)}>
          <div class="field" style="margin-top:12px">
            <label class="field__label" for="password">
              {t('mdp.signin.password')}
            </label>
            <input
              id="password"
              class="input"
              type="password"
              value={password}
              onInput={(e) => setPassword(e.currentTarget.value)}
              placeholder={t('mdp.signin.passwordPh')}
              autocomplete="current-password"
              enterkeyhint="go"
            />
            {/* 2026-11-02 — the password's own way round, under the password (it stood in the foot with four other links). */}
            <Button variant="link" icon="key" full={false} class="field__aside" onClick={() => setHelp(true)}>
              {t('mdp.signin.forgot')}
            </Button>
          </div>
        </UnlockFirst>
      </Card>

      {unlock.offered ? null : (
        <div class="scr__cta">
          <Button type="submit" disabled={!email.trim() || !password} busy={busy}>
            {t('mdp.signin.submit')}
          </Button>
        </div>
      )}
      {/* The call for somebody with no account yet, with the form it stands beside. */}
      <div class="linkcol">
        <SignUpLink role="mdp" />
      </div>

      {/* 2026-12-26 — on a computer: the code its owner's phone scans (shared/account/ComputerSignIn.tsx). */}
      <ComputerSignIn config={mdpConfig()} app="mdp" onConnected={actions.computerConnected} />

      {/* Not the hub's password: the people on its floor sign in as themselves — the same row as the shop's counter. */}
      <button type="button" class="row" onClick={() => setAsStaff(true)}>
        <span class="row__ic">
          <Icon name="person" size={24} />
        </span>
        <span class="row__body">
          <span class="row__t">{t('mdp.staff.entry')}</span>
          <span class="row__s">{t('mdp.staff.entrySub')}</span>
        </span>
        <span class="row__end">
          <Icon name="chevronRight" size={22} />
        </span>
      </button>

      <Card title={t('mdp.signin.cardTitle')} tone="soft">
        <Checklist
          items={[t('mdp.signin.item1'), t('mdp.signin.item2'), t('mdp.signin.item3')]}
        />
      </Card>

      {/* 2026-11-02 — Help ("Trouble signing in?"), Read aloud and All apps, pinned to the bottom until signed in (the owner:
          "that clutter would be better off in a sticky footer for as long as the page goes. It changes after the sign in"). */}
      <SignedOutBar help={{ app: 'mdp' }} aloud={() => t('mdp.signin.spoken')} />

      <ForgotSheet open={help} onClose={() => setHelp(false)} actions={actions} email={email} />
    </form>
  );
}

/** Forgot/reset in one sheet — the sandbox returns the reset token in the response. */
function ForgotSheet({ open, onClose, actions, email: initial }: { open: boolean; onClose: () => void; actions: MdpActions; email: string }) {
  const t = useT();
  const [email, setEmail] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  const [token, setToken] = useState('');
  const [issued, setIssued] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);

  const request = async () => {
    setBusy(true);
    setError(null);
    const r = await actions.forgot(email);
    setBusy(false);
    if (r.error) return setError(r.error);
    setSent(true);
    setIssued(r.resetToken);
    if (r.resetToken) setToken(r.resetToken);
  };

  const apply = async () => {
    setBusy(true);
    setError(null);
    const e = await actions.reset(token, password);
    setBusy(false);
    if (e) return setError(e);
    setDone(true);
  };

  const close = () => {
    setSent(false);
    setIssued(null);
    setToken('');
    setPassword('');
    setDone(false);
    setError(null);
    onClose();
  };

  return (
    <Sheet open={open} onClose={close} title={t('mdp.signin.resetTitle')}>
      {error ? <ErrorNote error={error} /> : null}
      {done ? (
        <>
          <p class="t-body">{t('mdp.signin.resetDone')}</p>
          <Button chevron={false} onClick={close}>
            {t('mdp.signin.backToSignIn')}
          </Button>
        </>
      ) : !sent ? (
        <>
          <div class="field">
            <label class="field__label" for="fp-email">
              {t('mdp.signin.email')}
            </label>
            <input
              id="fp-email"
              class="input"
              type="email"
              value={email}
              onInput={(e) => setEmail(e.currentTarget.value)}
              autocomplete="username"
              autocapitalize="none"
            />
          </div>
          <Button chevron={false} busy={busy} disabled={!email.trim()} onClick={() => void request()}>
            {t('mdp.signin.sendReset')}
          </Button>
        </>
      ) : (
        <>
          {issued ? <p class="hint">{t('mdp.signin.sandboxCode', { code: issued })}</p> : <p class="hint">{t('mdp.signin.checkEmail')}</p>}
          <div class="field">
            <label class="field__label" for="fp-token">
              {t('mdp.signin.resetCode')}
            </label>
            <input
              id="fp-token"
              class="input input--mono"
              value={token}
              onInput={(e) => setToken(e.currentTarget.value)}
              placeholder="RST-…"
              autocapitalize="characters"
              spellcheck={false}
            />
          </div>
          <div class="field" style="margin-top:12px">
            <label class="field__label" for="fp-pass">
              {t('mdp.signin.newPassword')}
            </label>
            <input
              id="fp-pass"
              class="input"
              type="password"
              value={password}
              onInput={(e) => setPassword(e.currentTarget.value)}
              autocomplete="new-password"
            />
          </div>
          <Button chevron={false} busy={busy} disabled={!token.trim() || password.length < 8} onClick={() => void apply()}>
            {t('mdp.signin.setNewPassword')}
          </Button>
        </>
      )}
    </Sheet>
  );
}
