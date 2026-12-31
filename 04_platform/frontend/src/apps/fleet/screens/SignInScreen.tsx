import { useStep } from '../../../shared/steps';
import { SignUpLink } from '../../../shared/ui/AllAppsLink';
import { SignedOutBar } from '../../../shared/ui/SignedOutBar';
import { InvitationNote } from '../../../shared/account/InvitationNote';
import { useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { Button, Card, Checklist, CodeBoxes, ErrorNote, Icon, PhoneField } from '../../../shared/ui';
import { useT, type MessageKey } from '../../../shared/i18n';
import type { SbgError } from '../../../lib/sbg';
import type { FleetActions } from '../useFleetApp';
import { EmailDeviceSheet, EmailPasswordSheet, PasswordField } from '../../../shared/account/EmailSignIn';
import { NewDeviceSheet } from '../../../shared/account/NewDeviceSheet';
import { ChoosePinSheet } from '../../../shared/account/ChoosePinSheet';
import { PIN_LENGTH, isNewDevice, pinReady } from '../../../shared/account/pin';
import { looksLikeEmail, recoveryApi } from '../../../shared/account/recovery';
import { UnlockFirst, useUnlockFirst } from '../../../shared/account/UnlockFirst';
import { fleetConfig, readLastFleet, readWho, type FleetChoice } from '../api';
import { frontDoorLink } from '../../../shared/frontDoor';
import { WhileWaiting } from '../../../shared/learn/WhileWaiting';
import { ComputerSignIn } from '../../../shared/account/ComputerSignIn';

// Built once: the doors a person uses before they are signed in.
const recovery = recoveryApi(fleetConfig());

/** Where a fleet stands, in words, on the list a phone and PIN find — only an active one opens. */
const FLEET_STANDS: Record<string, MessageKey> = {
  ACTIVE: 'fleet.signin.stands.active',
  KYC_PENDING: 'fleet.signin.stands.pending',
  APPROVED: 'fleet.signin.stands.approved',
  SUSPENDED: 'fleet.signin.stands.suspended',
};

/** What the list says of a fleet: one that sends its own papers reads whether they came back or are still to come (2026-12-30). */
const standsKey = (f: FleetChoice): MessageKey => (f.status === 'DRAFT' ? (f.papers === 'sent_back' ? 'fleet.signin.stands.draft' : f.papers === 'to_come' ? 'fleet.signin.stands.papers' : 'fleet.signin.stands.other') : (FLEET_STANDS[f.status] ?? 'fleet.signin.stands.other'));

/** The first of them that waits to be opened: signed up, its papers or its bond still to come. */
const waitingOf = (fleets: readonly FleetChoice[] | null): FleetChoice | undefined => fleets?.find((f) => ['DRAFT', 'KYC_PENDING', 'APPROVED'].includes(f.status));

export interface SignInScreenProps {
  actions: FleetActions;
  error: SbgError | null;
  busy: boolean;
  /** The fleet named by step one, or null while the company is still being asked for. */
  company: { code: string; did: string; name: string } | null;
}

/**
 * THE PERSON FIRST (the user, 2026-10-25, asked whether the Fleet app should open on the phone and PIN as every other
 * app does: yes). A phone and PIN find the fleets that person manages: one, and active, opens at once; several are
 * listed, each with where it stands — a fleet that signed itself up is on the list before it is active. The fleet's
 * code is the other way in: it names the fleet, then asks which person.
 *
 * It used to be one shared company code, and that code was the whole authentication. For a company
 * running twenty managers across as many depots that meant no record of who did what, no way to cut off
 * one leaver without re-issuing to everybody, and permanent access for anyone who ever saw the code.
 *
 * The code names the fleet now — shown back before a PIN is asked for, so nobody signs into the wrong
 * company and a mistyped code is not blamed on the PIN two fields later. The person's phone and PIN are
 * the credential, checked by the identity spine that already counts wrong attempts and locks out.
 *
 * And because the code only NAMES the fleet, nobody needs it to get in: the phone and PIN are the first door.
 *
 * 2026-12-23 — AN EMAIL ADDRESS AND A PASSWORD ARE THE SECOND (the owner: "Yes, we give both Sign up and Sign In options"): one link under the
 * phone's form. The same list of fleets, the same step on a new phone or browser (a code, here to the inbox), the same way back for
 * somebody who forgot. The phone and PIN stay first: a person added to a fleet's office is added by their number.
 *
 * A PIN can be CHOSEN here too — "Forgot your PIN?" (`ChoosePinSheet`). It could not: somebody
 * added to a fleet's office by their number had to go and choose a PIN in another app before this one would let
 * them in, and the screen did not say so.
 */
export function SignInScreen({ actions, error, busy, company }: SignInScreenProps) {
  const t = useT();
  // Who signed in here last (2026-12-31): the number or the address stands filled in, and only the PIN or the password is left to type.
  const [known] = useState(readWho);
  // The person first, as every other app opens (the user, 2026-10-25); the fleet's code is the other way in.
  const [mode, setMode] = useState<'code' | 'phone' | 'email'>(known.email ? 'email' : 'phone');
  const [code, setCode] = useState('');
  const [phone, setPhone] = useState(known.phone);
  const [pin, setPin] = useState('');
  const [email, setEmail] = useState(known.email);
  const [password, setPassword] = useState('');
  const [resetting, setResetting] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [fleets, setFleets] = useState<FleetChoice[] | null>(null);
  const waiting = waitingOf(fleets);
  const unsent = fleets?.find((f) => f.papers);
  // A PIN typed on a phone or browser no code was ever typed on: not an error, a step — the code, once. What was
  // being done when the server said so is done again afterwards, with the PIN that is still typed.
  const [closedFor, setClosedFor] = useState<unknown>(null);
  const again = useRef<() => void>(() => undefined);
  const confirming = isNewDevice(error) && closedFor !== error;
  useStep('sign-in', confirming ? 'device' : 'ask');
  /**
   * 2026-11-02 — where the fingerprint or face was turned on for this number here, it is the first choice; the PIN is one
   * tap away. The ticket it brings is held apart from the PIN box, and sent wherever the PIN would be — "which fleets are
   * mine", then the fleet chosen from that list (the server hands that second door a fresh ticket of its own).
   */
  const unlock = useUnlockFirst(phone);
  const [ticket, setTicket] = useState('');
  const byEmail = mode === 'email';
  const who = byEmail ? email : phone;
  const secret = byEmail ? password : ticket || pin;
  /**
   * Their fleets, found by phone and PIN. One fleet, and active: it opens at once, as every other app opens on a phone
   * and PIN. Several, or one not active yet: they are listed, each with where it stands. 2026-12-31 — of several, the one they had open when
   * their sign-in ended opens again.
   */
  const open = (p: string, n: string) =>
    void actions.findMyFleets(p, n).then((found) => {
      const last = readLastFleet();
      const only = found?.length === 1 ? found[0] : found?.find((f) => f.did === last);
      if (only && only.status === 'ACTIVE') void actions.signInToFleet(only.did, p, n);
      else setFleets(found);
    });
  const findFleets = () => (byEmail ? open(email, password) : open(phone, pin));
  /** The other way in: what the last one was refused for goes with it. */
  const goTo = (way: 'code' | 'phone' | 'email') => {
    setMode(way);
    setFleets(null);
    actions.clearCompany();
  };
  /** The email address and its password, right on this phone or browser now — confirmed, or just chosen: signed in with them. */
  const openByEmail = (e: string, p: string) => {
    setResetting(false);
    setClosedFor(error);
    setEmail(e);
    setPassword(p);
    attempt(() => open(e, p));
  };
  const attempt = (what: () => void) => {
    again.current = what;
    what();
  };
  /** A PIN was chosen in the sheet: it is typed in for them, and what they came to do is done with it. */
  const chosen = (p: string, n: string) => {
    setChoosing(false);
    setPhone(p);
    setPin(n);
    if (mode === 'phone') attempt(() => open(p, n));
    else if (company) attempt(() => void actions.signIn(p, n));
  };
  // 2026-11-02 — the PIN's own way round, under the PIN wherever the PIN is asked (it stood in the foot with four other links).
  const choosePin = (
    <Button variant="link" icon="key" full={false} class="field__aside" onClick={() => setChoosing(true)}>
      {t('account.choosePin.link')}
    </Button>
  );
  // Outside either form: Enter in one of their fields must not submit the sign-in behind it. And in BOTH ways in:
  // the sheet that confirms a new phone or browser was missing from "Forgot the code?", where a PIN typed on a new
  // device was answered with nothing at all.
  const sheets = (
    <>
      <EmailDeviceSheet open={confirming && byEmail} onClose={() => setClosedFor(error)} api={recovery} email={email} password={password} onConfirmed={(p) => openByEmail(email, p)} />
      <EmailPasswordSheet open={resetting} onClose={() => setResetting(false)} api={recovery} email={email} onChosen={openByEmail} />
      <NewDeviceSheet
        open={confirming && !byEmail}
        onClose={() => setClosedFor(error)}
        api={recovery}
        phone={phone}
        onConfirmed={() => {
          setClosedFor(error);
          again.current();
        }}
      />
      <ChoosePinSheet open={choosing} onClose={() => setChoosing(false)} api={recovery} phone={phone} onChosen={chosen} />
    </>
  );

  const submit = (e: JSX.TargetedEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (mode !== 'code') {
      attempt(findFleets);
      return;
    }
    if (!company) void actions.findCompany(code);
    else attempt(() => void actions.signIn(phone, pin));
  };

  const phoneFields = (
    <>
      <div class="field">
        <label class="field__label" for="mgr-phone">
          {t('fleet.signin.phoneLabel')}
        </label>
        <PhoneField
          id="mgr-phone"
          value={phone}
          onInput={(v) => setPhone(v)}
          autoComplete="username"
          inputClass="input input--mono"
          enterKeyHint="next"
        />
      </div>
      <UnlockFirst
        state={unlock}
        phone={phone}
        config={fleetConfig()}
        busy={busy}
        onTicket={(unlocked) => {
          setTicket(unlocked);
          if (mode === 'phone') attempt(() => open(phone, unlocked));
          else attempt(() => void actions.signIn(phone, unlocked));
        }}
      >
        <div class="field">
          <label class="field__label" for="mgr-pin">
            {t('fleet.signin.pinLabel')}
          </label>
          {/* The same digit boxes as every other app (2026-12-23 — the owner: "The your pin input field is incorrect"). */}
          <CodeBoxes
            id="mgr-pin"
            label={t('fleet.signin.pinLabel')}
            length={PIN_LENGTH}
            value={pin}
            onInput={(v) => {
              setPin(v);
              setTicket('');
            }}
            disabled={busy}
            mask
          />
          {choosePin}
        </div>
      </UnlockFirst>
    </>
  );

  const emailFields = (
    <>
      <div class="field">
        <label class="field__label" for="mgr-email">
          {t('account.safety.emailLabel')}
        </label>
        <input
          id="mgr-email"
          class="input"
          type="email"
          inputMode="email"
          autocomplete="username"
          autocapitalize="off"
          spellcheck={false}
          enterkeyhint="next"
          placeholder="name@example.com"
          value={email}
          onInput={(e) => setEmail(e.currentTarget.value)}
        />
      </div>
      <div class="field">
        <PasswordField id="mgr-password" label={t('account.byEmail.password')} value={password} onInput={setPassword} disabled={busy} />
        <Button variant="link" icon="key" full={false} class="field__aside" onClick={() => setResetting(true)}>
          {t('account.byEmail.forgot')}
        </Button>
      </div>
    </>
  );

  if (mode !== 'code') {
    return (
      <>
      <form class="scr" onSubmit={submit}>
        <h1 class="scr__title">{t('fleet.signin.title')}</h1>
        <p class="scr__lede">{t(byEmail ? 'fleet.signin.emailLede' : 'fleet.signin.phoneLede')}</p>
        {/* 2026-12-28 — whoever came here from a business's link that asks for a contract: whose it is, and that it waits behind this door. */}
        <InvitationNote kind="carrier" detail="account.invitation.carrierDoor" />
        {error && !confirming ? <ErrorNote error={error} /> : null}

        {fleets === null ? (
          <Card>
            {byEmail ? emailFields : phoneFields}
            <p class="card__note">{t(byEmail ? 'fleet.signin.emailNote' : 'fleet.signin.pinNote')}</p>
          </Card>
        ) : fleets.length === 0 ? (
          <Card>
            <p class="card__note">{t(byEmail ? 'fleet.signin.noFleetsEmail' : 'fleet.signin.noFleets')}</p>
          </Card>
        ) : (
          <Card title={t('fleet.signin.chooseFleet')}>
            <div class="rows">
              {/* A fleet that signed itself up is listed before it is active — said in words, and not a door yet. */}
              {fleets.map((f) => (
                <button key={f.did} type="button" class="row" disabled={busy || f.status !== 'ACTIVE'} onClick={() => attempt(() => void actions.signInToFleet(f.did, who, secret))}>
                  <span class="row__body">
                    <span class="row__t">{f.companyName}</span>
                    <span class="row__s">{t(standsKey(f))}</span>
                  </span>
                </button>
              ))}
            </div>
            {/* 2026-12-30 — its papers are its own to send, from the sign-up: the list said so and led nowhere. */}
            {unsent ? (
              <a class="btn btn--link" {...frontDoorLink()} href={`${frontDoorLink().href}?join=fleet${unsent.country ? `&country=${unsent.country}` : ''}${byEmail ? '&by=email' : ''}`} data-send-papers>
                <Icon name="camera" size={20} class="btn__ic" />
                <span>{t('fleet.signin.sendPapers')}</span>
              </a>
            ) : null}
          </Card>
        )}
        {waiting ? <WhileWaiting country={waiting.country} currency={waiting.currency} /> : null}

        {fleets === null && (byEmail || !unlock.offered) ? (
          <div class="scr__cta">
            <Button type="submit" disabled={byEmail ? !looksLikeEmail(email) || !password : !phone.trim() || !pinReady(pin)} busy={busy}>
              {t('fleet.signin.submit')}
            </Button>
          </div>
        ) : null}
        {/* The call for somebody with no account yet, with the form it stands beside. */}
        <div class="linkcol">
          <SignUpLink role="fleet" />
          {byEmail ? (
            <Button variant="link" icon="phone" onClick={() => goTo('phone')}>
              {t('fleet.signin.forgot')}
            </Button>
          ) : (
            <Button variant="link" icon="mail" onClick={() => goTo('email')}>
              {t('account.byEmail.link')}
            </Button>
          )}
          <Button variant="link" icon="keypad" onClick={() => goTo('code')}>
            {t('fleet.signin.backToCode')}
          </Button>
        </div>

        {fleets === null ? <ComputerSignIn config={fleetConfig()} app="fleet" onConnected={actions.computerConnected} /> : null}

        {fleets === null ? (
          <Card title={t('fleet.signin.canDoTitle')} tone="soft">
            <Checklist items={[t('fleet.signin.can1'), t('fleet.signin.can2'), t('fleet.signin.can3')]} />
          </Card>
        ) : null}

        {/* 2026-11-02 — pinned to the bottom until signed in (the owner: "that clutter would be better off in a sticky footer
            for as long as the page goes. It changes after the sign in"): Back from the list of fleets to the phone and
            PIN, Help — a lost number or a moved account is a manager's to mend here too — Read aloud, the other apps. */}
        <SignedOutBar onBack={fleets === null ? undefined : () => setFleets(null)} help={{ app: 'fleet', api: recovery }} aloud={() => t('fleet.signin.aloud')} />
      </form>
      {sheets}
      </>
    );
  }

  return (
    <>
    <form class="scr" onSubmit={submit}>
      <h1 class="scr__title">{t('fleet.signin.title')}</h1>
      <p class="scr__lede">{t('fleet.signin.lede')}</p>
      <InvitationNote kind="carrier" detail="account.invitation.carrierDoor" />

      {error && !confirming ? <ErrorNote error={error} /> : null}

      {!company ? (
        <Card>
          <div class="field">
            <label class="field__label" for="code">
              {t('fleet.signin.codeLabel')}
            </label>
            <input
              id="code"
              class="input input--mono"
              value={code}
              onInput={(e) => setCode(e.currentTarget.value)}
              placeholder="FM-A1B2C3"
              autocapitalize="characters"
              autocomplete="off"
              spellcheck={false}
              enterkeyhint="next"
            />
          </div>
          <p class="card__note">{t('fleet.signin.codeNote')}</p>
        </Card>
      ) : (
        <Card>
          {/* The company is named back, and is changeable without reloading — somebody who typed the
              wrong code should not have to kill the app to fix it. */}
          <p class="card__note">{t('fleet.signin.atCompany', { company: company.name })}</p>
          {phoneFields}
          <p class="card__note">{t('fleet.signin.pinNote')}</p>
        </Card>
      )}

      {company && unlock.offered ? null : (
        <div class="scr__cta">
          <Button type="submit" disabled={company ? !phone.trim() || !pinReady(pin) : !code.trim()} busy={busy}>
            {company ? t('fleet.signin.submit') : t('fleet.signin.next')}
          </Button>
        </div>
      )}
      {/* The call for somebody with no account yet, with the form it stands beside. */}
      <div class="linkcol">
        <SignUpLink role="fleet" />
        {company ? (
          <Button variant="link" icon="refresh" onClick={() => actions.clearCompany()}>
            {t('fleet.signin.otherCompany')}
          </Button>
        ) : (
          <Button variant="link" icon="phone" onClick={() => goTo('phone')}>
            {t('fleet.signin.forgot')}
          </Button>
        )}
      </div>

      {/* 2026-12-26 — on a computer: the code its owner's phone scans (shared/account/ComputerSignIn.tsx). */}
      <ComputerSignIn config={fleetConfig()} app="fleet" onConnected={actions.computerConnected} />

      <Card title={t('fleet.signin.canDoTitle')} tone="soft">
        <Checklist items={[t('fleet.signin.can1'), t('fleet.signin.can2'), t('fleet.signin.can3')]} />
      </Card>

      {/* 2026-11-02 — the same bar, pinned: Help, Read aloud, the other apps. The PIN's way round is under the PIN, once
          the fleet is named and the PIN asked; "Another company" stays with the company it changes. */}
      <SignedOutBar help={{ app: 'fleet', api: recovery }} aloud={() => t('fleet.signin.aloud')} />
    </form>
    {sheets}
    </>
  );
}
