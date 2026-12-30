import { CodeWayChoice, OtherWays, rememberedWay, type CodeWay } from '../../../shared/account/CodeWays';
import { TruecallerOffer } from '../../../shared/account/Truecaller';
import { EnergyChoice } from '../../../shared/ui/EnergyChoice';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { IconName } from '../../../shared/ui/Icon';
import { Button, Card, Checklist, Choice, CodeBoxes, ErrorNote, Icon, Listing, Note, PhotoField, PlaceMap, PlaceWords, Sheet, ShopDetailSheet, PhoneField, StepList, refusalSentence } from '../../../shared/ui';
import { AddressFields } from '../../../shared/account/AddressFields';
import { addressFormatOf } from '../api';
import { EmailStep } from '../../../shared/account/EmailStep';
import { EmailPasswordSheet, PasswordField } from '../../../shared/account/EmailSignIn';
import { AgreementBlock, AgreementCheck } from '../../../shared/documents/Agreement';
import { countryOfNumber, HOME_COUNTRY } from '../../../shared/phone/dial';
import { canLocate, currentPosition } from '../../../shared/position';
import { fromPlaceWords } from '../../../shared/placewords';
import { formatDate, useT, type MessageKey } from '../../../shared/i18n';
import { canKeepLater, laterOffered } from '../joinMemory';
import { duplicateField, isIdentityDocument, type DuplicateField } from '../../../shared/duplicate';
import { IdDisputeOpen } from '../../../shared/account/IdDisputeOpen';
import { BsnCoverNote, IdNumberNote } from '../../../shared/ui/IdNumberNote';
import { bsnRefused } from '../../../shared/idNumbers';
import { criminalRecordAsked } from '../../../shared/criminalRecordAsked';
import { useFiscalAsked } from '../../../shared/fiscalAsked';
import { recoveryApi } from '../../../shared/account/recovery';
import { ChoosePinSheet } from '../../../shared/account/ChoosePinSheet';
import { NewDeviceSheet } from '../../../shared/account/NewDeviceSheet';
import { isNewDevice } from '../../../shared/account/pin';
import { geocode, homeConfig, myAgreement, zoneAt } from '../api';
import { AskToOpen, type AskKind } from '../../../shared/opening/AskToOpen';
import { TestingAsk } from '../../../shared/opening/TestingAsk';

/** 2026-11-13 — what somebody signing up would be, as the waiting list counts it. */
function askKindOf(role: string | null | undefined): AskKind {
  return role === 'pudo' ? 'shop' : role === 'mdp' ? 'hub' : role === 'vendor' ? 'store' : role === 'driver' || role === 'fleet' ? 'carrier' : 'other';
}
import { countryNameIn } from '../../../shared/documents/documents';
import { pageNameFor } from '../../../shared/handle';
import { SignedOutBar } from '../../../shared/ui/SignedOutBar';
import { InvitationNote } from '../../../shared/account/InvitationNote';
import { readInvitation } from '../../../shared/invitation';
import { JoinHelp } from './JoinHelp';
import { GetApp, useGetApp } from './GetApp';
import { WhileWaiting } from '../../../shared/learn/WhileWaiting';

import { addressCountry, fromAddressForNow, placedFromAddressMay, readyLine, stepName, driverSendsPapers, emailKnownHere, ANDROID_CHOICES, DRIVER_CLASSES, FLEET_PAPERS, fleetSignupWords, joinSpoken, joiningCountry, fixVerdict, joinPins, needsLicence, madeAtThePin, numberKnownHere, pickedClasses, pickedVehicle, roleMeta, SELLER_NAME_MOST, stepBlocker, stepsFor, vehicleClassFor, type FleetPaper, type SellsWay } from '../logic';
import { INTEREST_KINDS, MAX_INTEREST_MESSAGE, leaveInterest, type OperatingCountry } from '../api';
import type { HomeActions, HomeState } from '../useHomeApp';

export interface JoinScreenProps {
  state: HomeState;
  actions: HomeActions;
}

/**
 * The join wizard — one decision per screen, the only place in the product where an
 * account is BORN. Every role signs itself up from a checked phone number: a shop, a hub and
 * a store choose an email and a password at the end; a driver, a fleet office and (2026-12-30) somebody who sells in chats a PIN. A fleet office has a second way
 * (2026-12-23, the owner: "we give both Sign up and Sign In options"): its person's email address and a password.
 */
export function JoinScreen({ state, actions }: JoinScreenProps) {
  const t = useT();
  const [helping, setHelping] = useState(false);
  // Asked once, after the first paint: a private window may keep nothing between visits, and then "Finish later" is not offered.
  const [canLater, setCanLater] = useState(false);
  useEffect(() => setCanLater(canKeepLater()), []);
  // 2026-12-25 — each step begins at its top: "Continue" is at the bottom of one, and the next opened wherever that had been.
  const shownStep = useRef(state.step);
  useEffect(() => {
    if (shownStep.current === state.step) return;
    shownStep.current = state.step;
    globalThis.scrollTo?.(0, 0);
  }, [state.step]);
  const role = state.role;
  if (!role) return null;

  const steps = stepsFor(role.kind, driverSendsPapers(role.kind, state.form), role.id === 'pudo');
  const fleet = role.kind === 'fleet';
  const byEmail = fleet && state.form.byEmail;
  // Somebody coming back to a fleet they signed up is shown it, not an empty form for a second one.
  const showSignups = fleet && state.step === 'about' && Boolean(state.fleetSignups?.length) && !state.fleetAnother;
  const at = steps.indexOf(state.step) + 1;
  const blocker = stepBlocker(role, state.step, state.form, t, notJoinable(state));

  return (
    <div class="scr">
      {/* Every step by name — done, now, still to come (the owner, 2026-11-01: "you don't read what is gonna come next"). */}
      {/* 2026-12-30 — not over "How do you sell?": which steps there are is what its answer decides. */}
      {state.step !== 'done' && state.step !== 'how' ? (
        <StepList title={t('home.join.signingUpAs', { role: roleMeta(role, t).labelLower })} steps={steps.slice(0, -1).map((s) => stepName(role, s, t, byEmail))} at={at - 1} pinned />
      ) : null}

      {/* 2026-12-25 — put back after the phone closed the page (joinMemory.ts): why the PIN is asked again, and that nothing is lost. */}
      {state.resume && !state.error && state.step !== 'done' ? <Note tone="info" icon="clock" title={t('home.join.kept.title')} detail={t('home.join.kept.detail')} /> : null}

      {/* 2026-12-28 — a carrier that came from a business's invitation: whose it is, for as long as it signs up, and the way on without it. */}
      {fleet && state.step !== 'done' && !showSignups && !state.resendFor ? <InvitationNote kind="carrier" detail="home.fleet.invited" /> : null}

      {/* A phone or browser the PIN never worked on is a step to take, not an error: the PIN step's own sheet asks the code. */}
      {state.error && !(state.step === 'pin' && isNewDevice(state.error)) ? duplicateField(state.error) ? <AlreadyRegistered state={state} actions={actions} /> : <ErrorNote error={state.error} /> : null}
      {/* 2026-12-05 — refused as a Dutch BSN on a later step: whether it is a card from another country is asked here too. */}
      {state.step !== 'about' && bsnRefused(state.error) ? <IdNumberNote plain error={state.error} foreign={state.form.foreignDocument} onForeign={(yes) => actions.setForm({ foreignDocument: yes })} /> : null}
      <TestingAsk error={state.error} kind={askKindOf(role?.id)} config={homeConfig()} />

      {state.step === 'how' ? <HowStep actions={actions} /> : null}
      {state.step === 'phone' ? byEmail ? <EmailFirstStep state={state} actions={actions} /> : <PhoneStep state={state} actions={actions} /> : null}
      {state.step === 'code' ? <CodeStep state={state} actions={actions} /> : null}
      {state.step === 'pin' ? byEmail ? <PasswordStep state={state} actions={actions} /> : <PinStep state={state} actions={actions} /> : null}
      {state.step === 'about' ? showSignups ? <FleetSignups state={state} actions={actions} /> : fleet ? <FleetAboutStep state={state} actions={actions} /> : role.kind === 'seller' ? <SellerNameStep state={state} actions={actions} /> : <AboutStep state={state} actions={actions} /> : null}
      {state.step === 'where' ? <WhereStep state={state} actions={actions} /> : null}
      {state.step === 'papers' ? fleet ? <PapersStep state={state} actions={actions} /> : role.id === 'pudo' ? <ShopPapersStep state={state} actions={actions} /> : <DriverPapersStep state={state} actions={actions} /> : null}
      {state.step === 'login' ? <LoginStep state={state} actions={actions} /> : null}
      {state.step === 'done' ? fleet ? <FleetDone state={state} actions={actions} /> : <DoneStep state={state} actions={actions} /> : null}

      {/* 2026-11-02 — Back, Help and Read aloud, pinned to the bottom for as long as the sign-up takes (the owner: "that
          clutter would be better off in a sticky footer for as long as the page goes"). No Back once the account is made:
          the steps behind it are spent. No All apps: this is where it leads. */}
      <SignedOutBar
        onBack={state.step !== 'done' ? actions.back : undefined}
        backKey={state.step}
        help={{ open: () => setHelping(true) }}
        aloud={() => `${joinSpoken(role, state.step, t, byEmail)} ${blocker ?? ''}`}
        allApps={false}
        // 2026-12-25 — the fourth thing in the bar: keep what was typed on this phone or computer for a week, and go.
        later={canLater && laterOffered({ roleId: role.id, step: state.step, shopPapers: role.id === 'pudo' && state.step === 'papers', list: showSignups }) ? actions.finishLater : undefined}
      />
      <JoinHelp open={helping} onClose={() => setHelping(false)} roleId={role.id} role={roleMeta(role, t).labelLower} />
    </div>
  );
}

/* -------------------------------------------------------- already registered -- */

/** What the heading says, per detail that matched. */
const DUP_TITLE: Record<DuplicateField, MessageKey> = {
  phone: 'home.dup.title.phone',
  nationalId: 'home.dup.title.nationalId',
  licence: 'home.dup.title.licence',
  device: 'home.dup.title.device',
  email: 'home.dup.title.email',
};

/** What is expected next — which depends on who is joining and which of their details matched. */
function dupDetail(role: string, field: DuplicateField): MessageKey {
  if (field === 'email') return 'home.dup.email';
  if (role === 'driver') return field === 'phone' ? 'home.dup.driver.phone' : 'home.dup.driver.identity';
  if (role === 'pudo') return field === 'phone' ? 'home.dup.shop.phone' : field === 'device' ? 'home.dup.shop.device' : 'home.dup.shop.identity';
  return 'home.dup.other';
}

/**
 * ALREADY REGISTERED — and what we expect next, which is never "try again". The same details are refused again,
 * and other details would make a second identity. So: sign in with the account that exists; put right a number
 * that was mistyped; or, where neither is possible, be told honestly that the app cannot fix it yet.
 */
const recovery = recoveryApi(homeConfig());

function AlreadyRegistered({ state, actions }: JoinScreenProps) {
  const t = useT();
  const role = state.role!;
  const field = duplicateField(state.error)!;
  // The ID is theirs and somebody else holds it: the dispute is opened here, where they were refused, with what they typed.
  const [disputing, setDisputing] = useState(false);
  const disputable = field === 'nationalId' && (role.id === 'driver' || role.id === 'pudo');
  return (
    <div>
      {/* 2026-12-30 — a number that is a web shop's already: whose it is and how it signs in is the server's own sentence. */}
      <Note tone="warn" icon="lock" title={t(DUP_TITLE[field])} detail={role.kind === 'seller' ? refusalSentence(state.error!) : t(dupDetail(role.id, field))} />
      <div class="btnrow" style="margin-top:10px">
        {/* Every role has an app to open: "sign in with that account" with no way there was a dead end for a hub and a store. */}
        <Button full={false} chevron={false} onClick={() => window.location.assign(role.app)}>
          {t('home.join.done.openApp', { name: roleMeta(role, t).appNoun })}
        </Button>
        {isIdentityDocument(field) || field === 'email' ? (
          <Button variant="link" icon="check" full={false} onClick={() => actions.revisit(field !== 'email' ? 'about' : role.kind === 'driver' || role.kind === 'fleet' ? 'pin' : 'login')}>
            {t('home.dup.checkTyped')}
          </Button>
        ) : null}
        {disputable ? (
          <Button variant="link" icon="warning" full={false} onClick={() => setDisputing(true)}>
            {t('home.dup.dispute')}
          </Button>
        ) : null}
      </div>
      {disputable ? (
        <Sheet open={disputing} onClose={() => setDisputing(false)} title={t('home.dup.disputeTitle')}>
          {disputing ? <IdDisputeOpen api={recovery} preset={{ register: role.id === 'driver' ? 'driver' : 'shop', nationalId: state.form.nationalId, foreignDocument: state.form.foreignDocument, phone: state.form.phone }} /> : null}
        </Sheet>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------ a store: how it sells -- */

/** The two ways to sell, each with what it gives. Two big tap cards, as "What are you?" has: a tap is the answer. */
const SELLS: ReadonlyArray<{ way: SellsWay; icon: IconName; title: MessageKey; detail: MessageKey }> = [
  { way: 'chat', icon: 'chat', title: 'home.join.how.chat', detail: 'home.join.how.chatSub' },
  { way: 'web', icon: 'globe', title: 'home.join.how.web', detail: 'home.join.how.webSub' },
];

/**
 * 2026-12-30 — "HOW DO YOU SELL?" (the owner: "make it accessible for social sellers"), asked as soon as somebody chose Store. In chats
 * they have no web shop and often no more than a phone: a number, a PIN and a name. In a web shop it goes as it did.
 */
function HowStep({ actions }: Pick<JoinScreenProps, 'actions'>) {
  const t = useT();
  return (
    <>
      <h1 class="scr__title">{t('home.join.how.title')}</h1>
      <div class="rows" role="list">
        {SELLS.map((s) => (
          <button key={s.way} type="button" class="row role" data-sells={s.way} onClick={() => actions.sellIn(s.way)}>
            <span class="row__ic">
              <Icon name={s.icon} size={24} />
            </span>
            <span class="row__body">
              <span class="row__t">{t(s.title)}</span>
              <span class="row__s">{t(s.detail)}</span>
            </span>
            <span class="row__end">
              <Icon name="chevronRight" size={22} />
            </span>
          </button>
        ))}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ phone -- */

function PhoneStep({ state, actions }: JoinScreenProps) {
  const t = useT();
  const role = state.role!;
  // 2026-11-16 — how the code comes: by text, or an app offered for this number (the plan's D2 and D3).
  const [way, setWay] = useState<CodeWay>(rememberedWay());
  const blocker = stepBlocker(role, 'phone', state.form, t, notJoinable(state));
  const known = numberKnownHere(role, state.form.phone);
  // The country, from the number typed, where none is chosen yet — offered, never forced: the list stays open to change.
  useEffect(() => {
    if (state.form.country) return;
    const cc = countryOfNumber(state.form.phone);
    if (cc && state.countries.some((c) => c.country === cc)) actions.setForm({ country: cc, zone: '' });
  }, [state.form.phone, state.countries.length]);
  return (
    <>
      <h1 class="scr__title">{t('home.join.joinAs', { role: roleMeta(role, t).labelLower })}</h1>
      <p class="scr__lede">
        {role.kind === 'vendor'
          ? t('home.join.phone.ledeStore')
          : role.kind === 'seller'
            ? t('home.join.phone.ledeSeller')
          : role.kind === 'fleet'
            ? t('home.join.phone.ledeFleet')
            : role.kind === 'driver'
              ? t('home.join.phone.lede')
              : // A shop's and a hub's app signs in with an email and a password: the number only confirms new phones (2026-11-01).
                t('home.join.phone.ledePlace', { place: roleMeta(role, t).appNoun })}
      </p>
      {state.emailHeld ? <Note tone="info" icon="phone" title={t('home.join.email.heldTitle')} detail={t('home.join.email.held')} /> : null}
      <Note tone="info" icon="info" title={t('home.join.ready.title')} detail={readyLine(role, t)} />

      <Card>
        {/* Where they will work, first: it decides whether they can sign up at all, and where their map opens. */}
        <CountryField id="join-country" state={state} actions={actions} />
        <div class="field" style="margin-top:12px">
          <label class="field__label" for="phone">
            {t('home.join.phone.label')}
          </label>
          <PhoneField id="phone" value={state.form.phone} onInput={(v) => actions.setForm({ phone: v })} enterKeyHint="send" />
        </div>
        {/* 2026-12-23 — a number this phone already signs in with: no code to send, only their PIN next. */}
        {known ? (
          <p class="hint" data-number-known style="margin-top:8px">
            {t('home.join.phone.known')}
          </p>
        ) : (
          <>
            <CodeWayChoice config={homeConfig()} phone={state.form.phone} value={way} onChange={setWay} />
            <TruecallerOffer config={homeConfig()} phone={state.form.phone} disabled={Boolean(blocker) || state.busy === 'code'} onConfirmed={actions.phoneConfirmed} onFallback={() => actions.sendCode('sms')} />
          </>
        )}
      </Card>

      <div class="scr__cta">
        <Button onClick={() => void actions.sendCode(way)} disabled={Boolean(blocker)} busy={state.busy === 'code'}>
          {t(known ? 'home.join.pin.cta' : 'home.join.phone.cta')}
        </Button>
        {blocker ? <p class="hint" style="margin-top:8px">{blocker}</p> : null}
      </div>
      {role.kind === 'fleet' ? (
        <Button variant="link" icon="mail" full={false} onClick={() => actions.signUpBy('email')}>
          {t('home.join.phone.byEmail')}
        </Button>
      ) : null}
    </>
  );
}

/* ----------------------------------------------------- fleet: by email address -- */

/**
 * 2026-12-23 — A FLEET, SIGNED UP WITH AN EMAIL ADDRESS: the same first step with an inbox where the number was. An office often has a shared
 * computer and no phone of its own. The number is one tap away, and what was typed there is kept.
 */
function EmailFirstStep({ state, actions }: JoinScreenProps) {
  const t = useT();
  const role = state.role!;
  const blocker = stepBlocker(role, 'phone', state.form, t, notJoinable(state));
  const known = emailKnownHere(role, state.form.email);
  return (
    <>
      <h1 class="scr__title">{t('home.join.joinAs', { role: roleMeta(role, t).labelLower })}</h1>
      <p class="scr__lede">{t('home.join.email.lede')}</p>
      <Note tone="info" icon="info" title={t('home.join.ready.title')} detail={readyLine(role, t, true)} />

      <Card>
        <CountryField id="join-country" state={state} actions={actions} />
        <div class="field" style="margin-top:12px">
          <label class="field__label" for="join-email">
            {t('account.safety.emailLabel')}
          </label>
          <input
            id="join-email"
            class="input"
            type="email"
            inputMode="email"
            autocomplete="email"
            autocapitalize="off"
            spellcheck={false}
            enterkeyhint="send"
            placeholder="name@example.com"
            value={state.form.email}
            onInput={(e) => actions.setForm({ email: e.currentTarget.value })}
          />
        </div>
        {known ? (
          <p class="hint" data-email-known style="margin-top:8px">
            {t('home.join.email.known')}
          </p>
        ) : null}
      </Card>

      <div class="scr__cta">
        <Button onClick={() => void actions.sendCode()} disabled={Boolean(blocker)} busy={state.busy === 'code'}>
          {t(known ? 'home.join.pin.cta' : 'home.join.phone.cta')}
        </Button>
        {blocker ? <p class="hint" style="margin-top:8px">{blocker}</p> : null}
      </div>
      <Button variant="link" icon="phone" full={false} onClick={() => actions.signUpBy('phone')}>
        {t('home.join.email.byPhone')}
      </Button>
    </>
  );
}

/**
 * …AND ITS PASSWORD, WHERE THE PIN WAS: a new one, or the one their account has. Forgotten, a new one is chosen here with a code to the inbox.
 * The country's own documents are agreed to for the country they chose: there is no number to read one off.
 */
function PasswordStep({ state, actions }: JoinScreenProps) {
  const t = useT();
  const role = state.role!;
  const f = state.form;
  const same = state.samePin;
  const busy = state.busy === 'pin';
  const [forgot, setForgot] = useState(false);
  const blocker = stepBlocker(role, 'pin', f, t, undefined, same);
  return (
    <>
      <h1 class="scr__title">{t(same ? 'home.join.password.titleSame' : 'home.join.password.title')}</h1>
      <p class="scr__lede">{t(same ? 'account.byEmail.same' : 'home.join.password.lede')}</p>

      <Card>
        <div class="field">
          <PasswordField id="fleet-password" label={t('account.byEmail.password')} value={f.password} onInput={(password) => actions.setForm({ password })} isNew={!same} disabled={busy} />
          {same ? (
            <Button variant="link" icon="key" full={false} class="field__aside" onClick={() => setForgot(true)}>
              {t('account.byEmail.forgot')}
            </Button>
          ) : (
            <p class="hint">{t('home.join.login.passwordPh')}</p>
          )}
        </div>
        {same ? null : <AgreementBlock agreed={f.agreement} onChange={(agreement) => actions.setForm({ agreement })} countries={[f.country]} />}
      </Card>

      <div class="scr__cta">
        <Button onClick={() => void actions.choosePin()} disabled={Boolean(blocker)} busy={busy}>
          {t('home.join.pin.cta')}
        </Button>
        {blocker ? <p class="hint" style="margin-top:8px">{blocker}</p> : null}
      </div>
      <EmailPasswordSheet
        open={forgot}
        onClose={() => setForgot(false)}
        api={recovery}
        email={f.email}
        onChosen={(email, password) => {
          setForgot(false);
          void actions.choosePin({ email, password });
        }}
      />
    </>
  );
}

/* ------------------------------------------------------------------- code -- */

function CodeStep({ state, actions }: JoinScreenProps) {
  const t = useT();
  const role = state.role!;
  const blocker = stepBlocker(role, 'code', state.form, t);
  const byEmail = role.kind === 'fleet' && state.form.byEmail;
  return (
    <>
      <h1 class="scr__title">{t('home.join.code.title')}</h1>
      <p class="scr__lede">{t('home.join.code.lede', { phone: byEmail ? state.form.email.trim() : state.form.phone })}</p>

      <Card>
        <div class="field">
          <span class="field__label">{t('home.join.code.label')}</span>
          <CodeBoxes
            id="otp"
            label={t(byEmail ? 'account.safety.emailCodeLabel' : 'home.join.code.boxLabel')}
            // Six, as every code to a phone is (2026-10-30: four boxes, widening only past four digits, let nobody type one).
            length={6}
            value={state.form.code}
            onInput={(code) => actions.setForm({ code })}
          />
        </div>
        {state.issuedCode ? <p class="hint" style="margin-top:10px">{t('home.join.code.sandbox', { code: state.issuedCode })}</p> : null}
        {byEmail ? (
          <>
            <p class="hint" style="margin-top:10px">{t('home.join.code.emailHint')}</p>
            <Button variant="link" icon="refresh" full={false} disabled={Boolean(state.busy)} onClick={() => void actions.sendCode()}>
              {t('account.device.again')}
            </Button>
          </>
        ) : (
          <OtherWays config={homeConfig()} phone={state.form.phone} sentAt={state.codeSentAt ?? 0} sentVia={state.codeVia ?? 'sms'} busy={state.busy === 'code'} onSend={(w) => void actions.sendCode(w)} />
        )}
      </Card>

      <div class="scr__cta">
        <Button onClick={() => void actions.confirmCode()} disabled={Boolean(blocker)} busy={state.busy === 'verify'}>
          {t('home.join.code.cta')}
        </Button>
      </div>
    </>
  );
}

/* ------------------------------------------------------------- the area -- */

/**
 * The areas already on the network, as chips under the area field: those that match what is typed, up to eight, one tap
 * to use. Typing a new one stays open to anybody opening in an area nobody has named yet.
 */
function ZoneSuggestions({ zones, typed, onPick }: { zones: string[]; typed: string; onPick: (zone: string) => void }) {
  const t = useT();
  const q = typed.trim().toLowerCase();
  const shown = zones.filter((z) => z !== typed && (!q || z.toLowerCase().includes(q))).slice(0, 8);
  if (!shown.length) return null;
  return (
    <>
      <p class="card__note" id="join-zones-label">
        {t('home.join.where.zoneSuggest')}
      </p>
      <div class="chips" role="group" aria-labelledby="join-zones-label">
        {shown.map((z) => (
          <button key={z} type="button" class="chip chip--tap" onClick={() => onPick(z)}>
            {z}
          </button>
        ))}
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- country -- */

/**
 * Which country somebody is joining in — and nothing to choose when there is only one.
 *
 * A pick list rather than a free-text code, because this decides which company contracts them and the
 * backend refuses a country with no company behind it. Typing "TZ" and being told at the end of a wizard
 * that nobody there can invoice you is the worst possible moment to find out; the list only ever offers
 * countries the network can actually take somebody on in.
 *
 * With one country the control is not rendered at all — a select with a single option is a decision nobody
 * is making. The hook has already put that country on the form, so the sign-up still names it.
 */
/** The countries nobody may register in — read off the same presence the server enforces. */
function notJoinable(state: HomeState): string[] {
  return state.countries.filter((c) => c.joinable === false).map((c) => c.country);
}

function CountryField({ id, state, actions }: JoinScreenProps & { id: string }) {
  const t = useT();
  const { countries, countriesState, form } = state;
  // 2026-12-25 — and one tap asks again: the note alone left no way on (the hook has already asked three times by itself).
  if (countriesState === 'error')
    return (
      <div data-countries-failed>
        <Note tone="warn" icon="warning" title={t('home.join.country.unavailable')} />
        <div class="linkcol" style="margin-top:8px">
          <Button variant="link" icon="refresh" full={false} onClick={() => void actions.loadCountries()}>
            {t('common.retry')}
          </Button>
        </div>
      </div>
    );
  if (countries.length < 2) return null;
  const chosenCountry = countries.find((c) => c.country === form.country);
  // 2026-12-30 — whoever sells is not paid by us: their buyers pay them. What the country decides for them is the money their prices are in.
  const payNote = state.role?.kind === 'seller' || state.role?.kind === 'vendor' ? 'home.join.country.storeNote' : 'home.join.country.activeNote';
  return (
    <div class="field" style="margin-top:12px">
      {/* 2026-12-09 — the app's own sheet, never the phone's list (the owner: "the dropdown selector should open in a slide down sheet"). */}
      <Choice
        id={id}
        as="sheet"
        label={t('home.join.country.label')}
        placeholder={t('home.join.country.choose')}
        value={form.country}
        onChange={(country) => actions.setForm({ country, zone: '' })}
        options={countries.map((c) => {
          const tag = c.joinable === false ? t('home.join.country.notHere') : c.testing ? t('home.join.country.testingTag') : c.coming ? t('home.join.country.comingTag') : c.settles === false ? t('home.join.country.noMoney') : '';
          return { value: c.country, label: c.name, detail: tag ? `${c.country} · ${tag}` : c.country };
        })}
      />
      {/*
       * A COUNTRY WE MATCH IN BUT DO NOT STAND IN.
       *
       * The list said "· not active yet" after the name and the note underneath promised "the company you
       * will be paid by" — which for a matched country is a company that does not exist. Money and
       * responsibility are the whole difference between the two rungs, so where there is no company the
       * page says so in full, before anybody joins, rather than leaving it to be discovered on the first
       * load delivered. Chosen deliberately as a Note and not a parenthesis: it is the most consequential
       * sentence on this screen for anybody outside the two countries with a company behind them.
       */}
      {/*
       * THREE STATES, because there are three, and collapsing them is what sent a driver away believing
       * the product was broken. A country with a company behind it; one we match in but do not stand in,
       * where the money is theirs to settle and ours to stay out of; and the rest of the world, which we
       * have not reached and should say so rather than quietly omit.
       */}
      {!chosenCountry ? (
        <p class="card__note">{t(payNote)}</p>
      ) : chosenCountry.joinable === false ? (
        <>
          <Note
            tone="warn"
            icon="info"
            title={t('home.join.country.notHereTitle', { name: chosenCountry.name })}
            detail={t('home.join.country.notHereBody', { name: chosenCountry.name })}
          />
          <InterestForm country={chosenCountry} />
        </>
      ) : chosenCountry.testing ? (
        // 2026-11-13 — TEST MODE: only invited numbers join here for now; everybody else leaves an email and is told the day it opens.
        <>
          <Note tone="info" icon="clock" title={t('home.join.country.testingTitle', { name: chosenCountry.name })} detail={t('home.join.country.testingBody', { name: chosenCountry.name })} />
          <AskToOpen country={chosenCountry.country} kind="other" config={homeConfig()} waiting />
        </>
      ) : chosenCountry.coming ? (
        <Note tone="info" icon="clock" title={t('home.join.country.comingTitle', { name: chosenCountry.name })} detail={t('home.join.country.comingBody')} />
      ) : chosenCountry.settles === false ? (
        <Note
          tone="warn"
          icon="info"
          title={t('home.join.country.notActiveTitle', { name: chosenCountry.name })}
          detail={t('home.join.country.notActiveBody', { name: chosenCountry.name })}
        />
      ) : (
        <p class="card__note">{t(payNote)}</p>
      )}
    </div>
  );
}

/**
 * ASKING TO BE TOLD WHEN THE NETWORK REACHES YOU — the way out of the only dead end on this form.
 *
 * Every country is on the list now, and most of them answer "we do not reach here yet". That is honest
 * and it is still a dead end, and the dead end is the part worth fixing: somebody who would carry freight
 * in a country we have never been to is EVIDENCE, and switching a country on is a decision that had none.
 *
 * WHAT IT ASKS FOR IS THE SHORTEST THING THAT IS ACTUALLY USEFUL. An address to write to, what they would
 * be, and WHY — the reason is the half a count cannot give, and the half a decision is made on. No name,
 * no phone, no identity: this is somebody with no account in a country we do not operate in.
 *
 * WHAT IT PROMISES IS ONLY WHAT THE SYSTEM CAN KEEP. Not "we will get back to you" — the first country
 * with three interested people and no plan is where that breaks, leaving a broken promise where an honest
 * "not yet" used to be. It promises the switch-on itself, which is sent by the approval and by nothing
 * else, and it says which of the two the country became.
 */
function InterestForm({ country }: { country: OperatingCountry }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<string>('carrier');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  // Asking again about the same country replaces the earlier note rather than adding one, so there is no
  // harm in a second go — but the thank-you stands until they change country, because it is the answer.
  if (sent) return <Note tone="ok" icon="check" title={t('home.join.interest.thanksTitle')} detail={t('home.join.interest.thanksBody', { name: country.name })} />;

  if (!open) {
    return (
      <Button variant="outline" full={false} onClick={() => setOpen(true)}>
        {t('home.join.interest.open')}
      </Button>
    );
  }

  const ready = email.includes('@') && message.trim().length > 0 && !busy;
  const send = async () => {
    setBusy(true);
    setFailed(null);
    const r = await leaveInterest(country.country, { kind, email: email.trim(), message: message.trim() });
    setBusy(false);
    if (r.error) return setFailed(refusalSentence(r.error));
    setSent(true);
  };

  return (
    <Card title={t('home.join.interest.title', { name: country.name })}>
      <p class="card__note">{t('home.join.interest.lede')}</p>
      <div class="chips">
        {INTEREST_KINDS.map((k) => (
          <button key={k} type="button" class={`chip chip--tap${kind === k ? ' chip--on' : ''}`} aria-pressed={kind === k} onClick={() => setKind(k)}>
            {t(`home.join.interest.kind.${k}` as 'home.join.interest.kind.carrier')}
          </button>
        ))}
      </div>
      <div class="field" style="margin-top:12px">
        <label class="field__label" for="int-email">
          {t('home.join.interest.email')}
        </label>
        <input id="int-email" class="input" type="email" inputMode="email" autocomplete="email" value={email} onInput={(e) => setEmail(e.currentTarget.value)} />
      </div>
      <div class="field" style="margin-top:12px">
        <label class="field__label" for="int-msg">
          {t('home.join.interest.message')}
        </label>
        <textarea id="int-msg" class="input" rows={4} maxLength={MAX_INTEREST_MESSAGE} value={message} onInput={(e) => setMessage(e.currentTarget.value)} />
        <p class="card__note">{t('home.join.interest.messageHint')}</p>
      </div>
      {failed ? <p class="hint">{failed}</p> : null}
      <Button chevron={false} disabled={!ready} busy={busy} onClick={() => void send()}>
        {t('home.join.interest.send')}
      </Button>
      <Button variant="link" icon="chevronLeft" full={false} onClick={() => setOpen(false)}>
        {t('home.goBack')}
      </Button>
    </Card>
  );
}

/* -------------------------------------------------------------- fleet: PIN -- */

/**
 * A FLEET'S PERSON CHOOSES THEIR PIN — the one the Fleet app opens with, the same PIN in every SeeBuyGet app. Asked here,
 * straight after the code, because the papers are uploaded as this person; and the first time a PIN is chosen, the
 * server asks for a recovery email behind it, confirmed by its own code, as every other door does.
 */
function PinStep({ state, actions }: JoinScreenProps) {
  const t = useT();
  const role = state.role!;
  const f = state.form;
  // 2026-12-30 — a seller in chats signs in here as a driver does: on the last step, which makes the account and is agreed on.
  const last = madeAtThePin(role);
  // 2026-12-23 — the PIN they have: typed, with its own way round, on a phone or browser that may first need a code.
  const same = state.samePin;
  const [forgot, setForgot] = useState(false);
  const [closedFor, setClosedFor] = useState<unknown>(null);
  const newDevice = same && isNewDevice(state.error) && closedFor !== state.error;
  const blocker = stepBlocker(role, 'pin', f, t, undefined, same) ?? (state.pinEmail && (!f.recoveryEmail.includes('@') || !/^\d{6}$/.test(f.recoveryCode)) ? t('home.block.recoveryEmail') : null);
  return (
    <>
      <h1 class="scr__title">{t(state.pinEmail === 'reset' ? 'account.safety.resetTitle' : state.pinEmail ? 'home.join.pin.emailTitle' : same ? 'home.join.pin.titleSame' : last ? 'home.join.pin.titleDriver' : 'home.join.pin.title')}</h1>
      <p class="scr__lede">{state.pinEmail === 'reset' ? t('account.safety.resetLede') : state.pinEmail ? t('home.join.pin.emailLede') : same ? t('account.carry.samePin') : t('home.join.pin.lede', { app: roleMeta(role, t).appNoun })}</p>

      <Card>
        <div class="field">
          <span class="field__label">{t('home.join.pin.label')}</span>
          <CodeBoxes id="fleet-pin" label={t('home.join.pin.label')} length={5} value={f.pin} onInput={(pin) => actions.setForm({ pin })} mask disabled={Boolean(state.pinEmail)} />
          {same ? (
            <Button variant="link" icon="key" full={false} class="field__aside" onClick={() => setForgot(true)}>
              {t('account.choosePin.link')}
            </Button>
          ) : null}
        </div>
        {!state.pinEmail && !same ? <p class="card__note">{t('home.join.pin.note')}</p> : null}
        {state.pinEmail ? (
          <div class="field" style="margin-top:12px">
            <EmailStep
              id="fleet-recovery"
              email={f.recoveryEmail}
              code={f.recoveryCode}
              onEmail={(recoveryEmail) => actions.setForm({ recoveryEmail, ...(f.contactEmail ? {} : { contactEmail: recoveryEmail }) })}
              onCode={(recoveryCode) => actions.setForm({ recoveryCode })}
              send={recovery.emailCode}
              disabled={state.busy === 'pin'}
            />
          </div>
        ) : null}
        {/* Where the person's account is made: everybody signing up agrees here (2026-10-25) — to the general documents,
            their phone's country's own, and (a driver or a seller, who chose it already) the own of the country they work in. A fleet's
            person who signs in with the PIN they have agreed then; anything newer is asked on the papers step. */}
        {same && !last ? null : <AgreementBlock agreed={f.agreement} onChange={(agreement) => actions.setForm({ agreement })} countries={[countryOfNumber(f.phone), last ? f.country : undefined]} />}
      </Card>

      <div class="scr__cta">
        <Button onClick={() => void actions.choosePin()} disabled={Boolean(blocker)} busy={state.busy === 'pin'}>
          {/* A driver's last step makes the driver, and a seller's the seller; a fleet's person goes on to the company. */}
          {last ? t('home.join.joinAs', { role: roleMeta(role, t).labelLower }) : t('home.join.pin.cta')}
        </Button>
        {blocker ? <p class="hint" style="margin-top:8px">{blocker}</p> : null}
      </div>
      <NewDeviceSheet
        open={newDevice}
        onClose={() => setClosedFor(state.error)}
        api={recovery}
        phone={f.phone}
        onConfirmed={() => {
          setClosedFor(state.error);
          void actions.choosePin();
        }}
      />
      <ChoosePinSheet
        open={forgot}
        onClose={() => setForgot(false)}
        api={recovery}
        phone={f.phone}
        onChosen={(phone, pin) => {
          setForgot(false);
          void actions.choosePin({ phone, pin });
        }}
      />
    </>
  );
}

/* ------------------------------------------------- fleet: what was signed up -- */

/**
 * SOMEBODY COMING BACK: the fleets this person signed up, where each stands, and — papers sent back — the reason and the
 * way to send them again. Without it, a refused fleet could not be put right: the same company cannot sign up twice.
 */
function FleetSignups({ state, actions }: JoinScreenProps) {
  const t = useT();
  const items = state.fleetSignups ?? [];
  const waiting = items.find((s) => s.status === 'DRAFT' || s.status === 'KYC_PENDING' || s.status === 'APPROVED');
  return (
    <>
      <h1 class="scr__title">{t('home.fleet.mine.title')}</h1>
      <p class="scr__lede">{t('home.fleet.mine.lede')}</p>
      <Listing rows={items} words={(s) => [s.companyName, s.status]}>
        {(shown) => (
          <>
      {shown.map((s) => (
        <Card key={s.did} title={s.companyName}>
          <p class="card__note">{t(fleetSignupWords(s.status, Boolean(s.refused)))}</p>
          {s.refused ? <Note tone="warn" icon="warning" title={t('home.fleet.mine.whyTitle')} detail={s.refused.reason} /> : null}
          {/* 2026-12-25 — papers still to come: the day this sign-up is removed unless they do, said beside it from the first day. */}
          {s.status === 'DRAFT' && s.papersBy ? (
            <p class="card__note" data-papers-by={s.did}>
              {t('home.fleet.papersBy', { date: formatDate(s.papersBy) })}
            </p>
          ) : null}
          {s.status === 'DRAFT' ? (
            <div class="btnrow" style="margin-top:10px">
              <Button full={false} onClick={() => actions.resendPapers(s.did)}>
                {t(s.refused ? 'home.fleet.mine.sendAgain' : 'home.fleet.mine.send')}
              </Button>
            </div>
          ) : s.status === 'ACTIVE' ? (
            <div class="btnrow" style="margin-top:10px">
              <a class="btn btn--primary" href="/fleet/">
                {t('home.fleet.mine.open')}
              </a>
            </div>
          ) : null}
        </Card>
      ))}
          </>
        )}
      </Listing>
      {/* 2026-12-30 — one of them waits: the Fleet app on examples meanwhile, once under the list. */}
      {waiting ? <WhileWaiting country={waiting.country} currency={waiting.currency} /> : null}
      <Button variant="link" icon="plus" onClick={actions.signUpAnother}>
        {t('home.fleet.mine.another')}
      </Button>
    </>
  );
}

/* ------------------------------------------------------------ fleet: about -- */

/** What a member of staff would type into the console for a fleet they register — asked of the fleet itself. */
function FleetAboutStep({ state, actions }: JoinScreenProps) {
  const t = useT();
  const role = state.role!;
  const f = state.form;
  const blocker = stepBlocker(role, 'about', f, t);
  const field = (id: string, label: string, key: 'displayName' | 'tradingName' | 'fullName' | 'nationalId' | 'businessRegistrationNo' | 'operatorLicence' | 'taxId' | 'contactEmail', more: Record<string, unknown> = {}) => (
    <div class="field" style="margin-top:12px">
      <label class="field__label" for={id}>
        {label}
      </label>
      <input id={id} class="input" value={f[key]} onInput={(e) => actions.setForm({ [key]: e.currentTarget.value } as Partial<typeof f>)} {...more} />
    </div>
  );
  return (
    <>
      <h1 class="scr__title">{t('home.fleet.about.title')}</h1>
      <p class="scr__lede">{t('home.fleet.about.lede')}</p>

      <Card title={t('home.fleet.about.company')}>
        {field('fleet-name', t('home.fleet.about.companyName'), 'displayName', { placeholder: t('home.fleet.about.companyNamePh') })}
        <PagePreview name={f.displayName} country={joiningCountry(f)} />
        {field('fleet-trading', t('home.fleet.about.tradingName'), 'tradingName')}
        {field('fleet-email', t('home.fleet.about.contactEmail'), 'contactEmail', { type: 'email', autocomplete: 'email', autocapitalize: 'none', spellcheck: false, placeholder: 'office@example.com' })}
        <p class="card__note">{t('home.fleet.about.contactEmailNote')}</p>
        {/* Signed up with an email address: nobody has given us a number to call yet (2026-12-23). */}
        {f.byEmail ? (
          <div class="field" style="margin-top:12px">
            <label class="field__label" for="fleet-phone">
              {t('home.fleet.about.phone')}
            </label>
            <PhoneField id="fleet-phone" value={f.phone} onInput={(phone) => actions.setForm({ phone })} />
            <p class="card__note">{t('home.fleet.about.phoneNote')}</p>
          </div>
        ) : null}
      </Card>

      <Card title={t('home.fleet.about.numbers')}>
        {field('fleet-reg', t('home.fleet.about.businessRegistrationNo'), 'businessRegistrationNo', { spellcheck: false })}
        {field('fleet-licence', t('home.fleet.about.operatorLicence'), 'operatorLicence', { spellcheck: false })}
        {field('fleet-tax', t('home.fleet.about.taxId'), 'taxId', { spellcheck: false })}
        <p class="card__note">{t('home.fleet.about.numbersNote')}</p>
      </Card>

      <Card title={t('home.fleet.about.owner')}>
        {field('fleet-owner', t('home.join.about.fullName'), 'fullName', { placeholder: t('home.join.about.fullNamePh') })}
        {field('fleet-owner-id', t('home.join.about.idNumber'), 'nationalId', { spellcheck: false })}
        <IdNumberNote plain country={f.country} typed={f.nationalId} error={state.error} foreign={f.foreignDocument} onForeign={(yes) => actions.setForm({ foreignDocument: yes })} />
        <p class="card__note">{t('home.join.about.privacyNote')}</p>
      </Card>

      <div class="scr__cta">
        <Button onClick={actions.advance} disabled={Boolean(blocker)}>
          {t('home.continue')}
        </Button>
        {blocker ? <p class="hint" style="margin-top:8px">{blocker}</p> : null}
      </div>
    </>
  );
}

/* ----------------------------------------------------------- fleet: papers -- */

const PAPER_LABEL: Record<FleetPaper, MessageKey> = {
  businessRegCertRef: 'home.fleet.papers.registration',
  operatorLicenceRef: 'home.fleet.papers.licence',
  ownerIdRef: 'home.fleet.papers.ownerId',
  proofOfAddressRef: 'home.fleet.papers.address',
};

/** The four papers, each a photograph taken now or, since 2026-12-25, a photo or PDF chosen from the phone or computer. What SeeBuyGet staff look at before the fleet is approved. */
function PapersStep({ state, actions }: JoinScreenProps) {
  const t = useT();
  const role = state.role!;
  const f = state.form;
  // A new fleet waits for what its country asks to be settled (AgreementCheck below); papers sent again carry none.
  const blocker = stepBlocker(role, 'papers', f, t) ?? (!state.resendFor && !f.agreementHere ? t('agreement.needed') : null);
  // Papers asked for again after staff sent them back — or sent for the first time, for a fleet signed up without them.
  const kept = state.resendFor ? state.fleetSignups?.find((s) => s.did === state.resendFor) : undefined;
  const again = kept?.refused ? kept : undefined;
  return (
    <>
      <h1 class="scr__title">{t(again ? 'home.fleet.papers.againTitle' : 'home.fleet.papers.title')}</h1>
      <p class="scr__lede">{again ? t('home.fleet.papers.againLede', { name: again.companyName }) : t('home.fleet.papers.lede')}</p>
      {again?.refused ? <Note tone="warn" icon="warning" title={t('home.fleet.mine.whyTitle')} detail={again.refused.reason} /> : null}

      {FLEET_PAPERS.map(([key, kind], i) => (
        <Card key={key} label={t(PAPER_LABEL[key])}>
          <p class="t-label">{t(PAPER_LABEL[key])}</p>
          {key === 'ownerIdRef' ? <BsnCoverNote plain country={f.country} /> : null}
          <PhotoField
            id={`paper-${key}`}
            document
            hint={i === 0}
            value={f.papers[key]}
            label={t('home.fleet.papers.take')}
            upload={(file) => actions.uploadFleetPaper(kind, file)}
            onCapture={(mediaId) => actions.setForm({ papers: { ...state.form.papers, [key]: mediaId } })}
          />
        </Card>
      ))}

      {/* The person agreed at their PIN, for their phone's country: the fleet's may ask more (2026-10-25). */}
      {!state.resendFor && state.person ? (
        <AgreementCheck read={(country) => myAgreement(state.person!, country)} country={f.country} value={f.agreementHere} onChange={(agreementHere) => actions.setForm({ agreementHere })} />
      ) : null}

      <div class="scr__cta">
        <Button onClick={() => void actions.submitFleet()} disabled={Boolean(blocker)} busy={state.busy === 'submit'}>
          {t(again ? 'home.fleet.papers.sendAgain' : kept ? 'home.fleet.mine.send' : 'home.fleet.papers.send')}
        </Button>
        {blocker ? <p class="hint" style="margin-top:8px">{blocker}</p> : null}
        {/* 2026-12-25 — the papers are not at hand: the fleet is signed up without them and waits (a shop and a business do the
            same), and the way back is here too, where somebody stuck looks for it. */}
        <div class="linkcol" style="margin-top:14px" data-papers-ways>
          {!state.resendFor ? (
            <>
              <Button variant="link" icon="clock" full={false} disabled={!f.agreementHere || Boolean(state.busy)} onClick={() => void actions.submitFleetLater()}>
                {t('home.fleet.papers.later')}
              </Button>
              {/* Said once: with all four papers in, the button above already says the agreement is missing. */}
              {f.agreementHere ? <p class="hint">{t('home.fleet.papers.laterHint')}</p> : blocker === t('agreement.needed') ? null : <p class="hint">{t('agreement.needed')}</p>}
            </>
          ) : null}
          <Button variant="link" icon="arrowLeft" full={false} onClick={actions.back}>
            {t('home.goBack')}
          </Button>
        </div>
      </div>
    </>
  );
}

/* ---------------------------------------------------------- driver: papers -- */

/**
 * A DRIVER ON A MOTORCYCLE OR LARGER PHOTOGRAPHS THEIR ID AND LICENCE, signed in by now, and the sign-up goes with them
 * (the owner, 2026-10-30: "I didn't see the picture upload of a drivers licence during sign up, now we can't confirm").
 * One member of staff looks at them before the first load; the photos are deleted once they have decided.
 */
function DriverPapersStep({ state, actions }: JoinScreenProps) {
  const t = useT();
  const role = state.role!;
  const f = state.form;
  const blocker = stepBlocker(role, 'papers', f, t);
  const set = (key: 'idCopyRef' | 'licenceCopyRef', mediaId: string) => actions.setForm({ driverPapers: { ...state.form.driverPapers, [key]: mediaId } });
  const wayBack = (
    <div class="linkcol" style="margin-top:14px" data-papers-ways>
      <Button variant="link" icon="arrowLeft" full={false} onClick={actions.back}>
        {t('home.goBack')}
      </Button>
    </div>
  );
  return (
    <>
      <h1 class="scr__title">{t('home.join.driverPapers.title')}</h1>
      <p class="scr__lede">{t('home.join.driverPapers.lede')}</p>
      <Card label={t('home.join.driverPapers.id')}>
        <p class="t-label">{t('home.join.driverPapers.id')}</p>
        <BsnCoverNote plain country={f.country} />
        <PhotoField id="driver-id" value={f.driverPapers.idCopyRef} label={t('home.fleet.papers.take')} upload={(file) => actions.uploadDriverPaper('kyc_id', file)} onCapture={(mediaId) => set('idCopyRef', mediaId)} />
      </Card>
      <Card label={t('home.join.driverPapers.licence')}>
        <p class="t-label">{t('home.join.driverPapers.licence')}</p>
        <PhotoField id="driver-licence" value={f.driverPapers.licenceCopyRef} label={t('home.fleet.papers.take')} upload={(file) => actions.uploadDriverPaper('driving_licence', file)} onCapture={(mediaId) => set('licenceCopyRef', mediaId)} />
      </Card>
      <div class="scr__cta">
        <Button onClick={() => void actions.sendDriverPapers()} disabled={Boolean(blocker)} busy={state.busy === 'submit'}>
          {t('home.join.driverPapers.send')}
        </Button>
        {blocker ? <p class="hint" style="margin-top:8px">{blocker}</p> : null}
        {wayBack}
      </div>
    </>
  );
}

/**
 * 2026-11-03 — A SHOP'S PAPERS, THE MOMENT ITS ACCOUNT IS MADE (the owner: "the shop sign up is asking for id number, but not
 * yet the upload. same for trading license … we should take the same measures as business, skip, but pending. photo or pdf
 * for both docs"). Its owner's ID and its trading licence, each a photo or a PDF, and a photo of its front; sent to staff,
 * or skipped — the shop then waits, pending, and sends them from the Shop app.
 */
function ShopPapersStep({ state, actions }: JoinScreenProps) {
  const t = useT();
  const role = state.role!;
  const f = state.form;
  const blocker = stepBlocker(role, 'papers', f, t);
  const set = (key: 'idCopyRef' | 'tradingLicenceRef' | 'shopPhotoRef', mediaId: string) => actions.setForm({ shopPapers: { ...state.form.shopPapers, [key]: mediaId } });
  return (
    <>
      <h1 class="scr__title">{t('home.join.shopPapers.title')}</h1>
      <p class="scr__lede">{t('home.join.shopPapers.lede')}</p>
      {state.error ? <ErrorNote error={state.error} /> : null}
      <Card label={t('home.join.shopPapers.id')}>
        <p class="t-label">{t('home.join.shopPapers.id')}</p>
        <BsnCoverNote plain country={f.country} />
        <PhotoField id="shop-id" document value={f.shopPapers.idCopyRef} label={t('home.fleet.papers.take')} upload={(file) => actions.uploadShopPaper('kyc_id', file)} onCapture={(mediaId) => set('idCopyRef', mediaId)} />
      </Card>
      <Card label={t('home.join.shopPapers.licence')}>
        <p class="t-label">{t('home.join.shopPapers.licence')}</p>
        <PhotoField id="shop-licence-paper" document hint={false} value={f.shopPapers.tradingLicenceRef} label={t('home.fleet.papers.take')} upload={(file) => actions.uploadShopPaper('kyc_licence', file)} onCapture={(mediaId) => set('tradingLicenceRef', mediaId)} />
      </Card>
      <Card label={t('home.join.shopPapers.front')}>
        <p class="t-label">{t('home.join.shopPapers.front')}</p>
        {/* 2026-11-04 — taken, or chosen from the phone, or a PDF (the owner: the camera alone failed on a phone low on memory). */}
        <PhotoField id="shop-front" document hint={false} value={f.shopPapers.shopPhotoRef} label={t('home.fleet.papers.take')} upload={(file) => actions.uploadShopPaper('shop', file)} onCapture={(mediaId) => set('shopPhotoRef', mediaId)} />
      </Card>
      <div class="scr__cta">
        <Button onClick={() => void actions.sendShopPapers()} disabled={Boolean(blocker)} busy={state.busy === 'submit'}>
          {t('home.join.shopPapers.send')}
        </Button>
        {blocker ? <p class="hint" style="margin-top:8px">{blocker}</p> : null}
        <Button variant="link" icon="clock" onClick={() => void actions.sendShopPapers(true)}>
          {t('home.join.shopPapers.skip')}
        </Button>
        <p class="card__note">{t('home.join.shopPapers.skipNote')}</p>
        <p class="card__note">{t('home.join.shopPapers.keptNote')}</p>
      </div>
    </>
  );
}

/* ------------------------------------------------------------- fleet: done -- */

/** 2026-12-28 — signed up from a business's invitation: what that business reads now, and what waits for the fleet once it may work. */
function InvitedBy({ code, later }: { code: string; later: boolean }) {
  const t = useT();
  const [from, setFrom] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    // Said only where the server counted it: an invitation that was over by then brought nobody.
    void readInvitation(code).then((r) => {
      if (live && 'view' in r && r.view.state === 'used') setFrom(r.view.from);
    });
    return () => {
      live = false;
    };
  }, [code]);
  return from ? <Note tone="info" icon="send" title={t('home.fleet.done.invited', { from })} detail={t(later ? 'home.fleet.done.invitedLater' : 'home.fleet.done.invitedNext', { from })} /> : null;
}

function FleetDone({ state, actions }: JoinScreenProps) {
  const t = useT();
  const done = state.fleetSignup;
  const way = useGetApp(state.role!);
  const name = done?.companyName ?? state.form.displayName;
  // 2026-12-25 — signed up without its papers: kept, and waiting for them. Said as what it is, never as "being checked".
  const later = done?.status === 'DRAFT';
  // Papers sent AGAIN are papers staff sent back; a fleet's first papers, sent later, are simply its sign-up finished.
  const again = Boolean(state.resendFor && state.fleetSignups?.find((s) => s.did === state.resendFor)?.refused);
  return (
    <>
      <h1 class="scr__title" data-fleet-done={later ? 'later' : again ? 'again' : 'sent'}>{t(later ? 'home.fleet.done.laterTitle' : again ? 'home.fleet.done.againTitle' : 'home.fleet.done.title')}</h1>
      <p class="scr__lede">{t(later ? 'home.fleet.done.laterLede' : 'home.fleet.done.lede', { name })}</p>
      <Card title={t('home.join.done.whatNext')} tone="soft">
        <Checklist
          items={
            later
              ? [t('home.fleet.done.laterNext1'), t('home.fleet.done.laterNext2'), t('home.fleet.done.laterNext3')]
              : [
                  state.form.contactEmail ? t('home.fleet.done.next1', { email: state.form.contactEmail }) : t('home.fleet.done.next1Plain'),
                  t('home.fleet.done.next2'),
                  t(state.form.byEmail ? 'home.fleet.done.next3Email' : 'home.fleet.done.next3'),
                ]
          }
        />
      </Card>
      {state.fleetInvitation ? <InvitedBy code={state.fleetInvitation} later={later} /> : null}
      {later && done?.papersBy ? (
        <p class="card__note" data-papers-by={done.did}>
          {t('home.fleet.papersBy', { date: formatDate(done.papersBy) })}
        </p>
      ) : null}
      {/* 2026-12-30 — the app itself, and something to do in it while the papers are checked (GetApp.tsx, WhileWaiting.tsx). */}
      <GetApp role={state.role!} way={way} />
      <WhileWaiting country={done?.country ?? state.form.country} currency={done?.currency} />
      <p class="card__note">{t(state.form.byEmail ? 'home.fleet.done.comeBackEmail' : 'home.fleet.done.comeBack')}</p>
      <Button variant="link" icon="chevronLeft" onClick={actions.restart}>
        {t('home.join.done.restart')}
      </Button>
    </>
  );
}

/* ------------------------------------------------------------------ about -- */

function AboutStep({ state, actions }: JoinScreenProps) {
  const t = useT();
  // 2026-12-15 — whose criminal record the law of each country asks (E5), read from the server before the ticks are drawn.
  useFiscalAsked();
  const role = state.role!;
  const f = state.form;
  const blocker = stepBlocker(role, 'about', f, t);
  // Derived once, so the card and the blocker can never disagree about which vehicle is chosen.
  const chosen = vehicleClassFor(f);
  const nameLabel =
    role.id === 'pudo' ? t('home.join.about.nameShop') : role.id === 'mdp' ? t('home.join.about.nameHub') : role.id === 'vendor' ? t('home.join.about.nameStore') : t('home.join.about.nameDriver');

  return (
    <>
      <h1 class="scr__title">{role.id === 'driver' ? t('home.join.about.titleDriver') : t('home.join.about.titlePlace')}</h1>
      <p class="scr__lede">{roleMeta(role, t).promise}</p>

      <Card>
        <div class="field">
          <label class="field__label" for="dname">
            {nameLabel}
          </label>
          <input
            id="dname"
            class="input"
            value={f.displayName}
            onInput={(e) => actions.setForm({ displayName: e.currentTarget.value })}
            placeholder={role.id === 'pudo' ? t('home.join.about.phShop') : role.id === 'driver' ? t('home.join.about.phDriver') : role.id === 'mdp' ? t('home.join.about.phHub') : t('home.join.about.phStore')}
          />
        </div>
        {/* A shop and a hub are given a page; a store is not, and a driver only when not driving for a fleet. */}
        {role.id === 'pudo' || role.id === 'mdp' ? <PagePreview name={f.displayName} country={joiningCountry(f)} /> : null}

        {role.id === 'vendor' ? (
          // 2026-12-24 — in the parts its country writes an address in, and never left out: an invoice and a consignment note must carry it.
          <div style="display:grid;gap:12px;margin-top:16px" role="group" aria-labelledby="store-address-title">
            <div>
              <p class="field__label" id="store-address-title">{t('home.join.about.storeAddress')}</p>
              <p class="card__note">{t('home.join.about.storeAddressHint')}</p>
            </div>
            <AddressFields
              id="store-address"
              value={{ ...f.address, country: f.country }}
              onChange={(address) => actions.setForm({ address })}
              loadFormat={(country) => addressFormatOf(country)}
              loadCountries={async () => ({ data: [{ country: f.country, name: state.countries.find((c) => c.country === f.country)?.name ?? f.country }], error: null, status: 200 })}
              onFormat={(addressFormat) => actions.setForm({ addressFormat })}
            />
          </div>
        ) : null}

        {role.id !== 'mdp' && role.id !== 'vendor' ? (
          <>
            <div class="field" style="margin-top:12px">
              <label class="field__label" for="fname">
                {t('home.join.about.fullName')}
              </label>
              <input id="fname" class="input" value={f.fullName} onInput={(e) => actions.setForm({ fullName: e.currentTarget.value })} placeholder={t('home.join.about.fullNamePh')} />
            </div>
            <div class="field" style="margin-top:12px">
              <label class="field__label" for="nid">
                {t('home.join.about.idNumber')}
              </label>
              <input id="nid" class="input" value={f.nationalId} onInput={(e) => actions.setForm({ nationalId: e.currentTarget.value })} spellcheck={false} />
              <IdNumberNote plain country={f.country} typed={f.nationalId} error={state.error} foreign={f.foreignDocument} onForeign={(yes) => actions.setForm({ foreignDocument: yes })} />
            </div>
            <p class="card__note">{t('home.join.about.privacyNote')}</p>
          </>
        ) : null}
      </Card>

      {/* A SHOP'S ANSWERS to the franchise requirements: the applicant's own, never filled in for them. */}
      {role.id === 'pudo' ? (
        <Card title={t('home.join.shop.title')}>
          <p class="card__note">{t('home.join.shop.lede')}</p>
          <div class="field" style="margin-top:12px">
            <Choice
              id="shop-android"
              as="sheet"
              label={t('home.join.shop.android')}
              placeholder={t('home.join.shop.androidChoose')}
              value={f.androidVersion}
              onChange={(androidVersion) => actions.setForm({ androidVersion })}
              options={ANDROID_CHOICES.map((v) => ({ value: v, label: v === 'older' ? t('home.join.shop.androidOlder') : v === 'none' ? t('home.join.shop.androidNone') : t('home.join.shop.androidVersion', { version: v }) }))}
            />
            <p class="card__note">{t('home.join.shop.androidHint')}</p>
          </div>
          <div class="field" style="margin-top:12px">
            <span class="field__label" id="shop-power-label">
              {t('home.join.shop.power')}
            </span>
            <div class="chips" role="group" aria-labelledby="shop-power-label">
              {(['yes', 'no'] as const).map((v) => (
                <button key={v} type="button" id={`shop-power-${v}`} class={`chip chip--tap${f.reliablePower === v ? ' chip--on' : ''}`} aria-pressed={f.reliablePower === v} onClick={() => actions.setForm({ reliablePower: v })}>
                  {t(v === 'yes' ? 'home.join.shop.powerYes' : 'home.join.shop.powerNo')}
                </button>
              ))}
            </div>
          </div>
          <div class="field" style="margin-top:12px">
            <label class="field__label" for="shop-licence">
              {t('home.join.shop.licence')}
            </label>
            <input id="shop-licence" class="input" value={f.tradingLicence} onInput={(e) => actions.setForm({ tradingLicence: e.currentTarget.value })} spellcheck={false} />
            <p class="card__note">{t('home.join.shop.licenceHint')}</p>
          </div>
          <div class="field" style="margin-top:12px">
            <span class="field__label">{t('home.join.shop.hours')}</span>
            <div style="display:flex;gap:12px">
              <div class="field" style="flex:1">
                <label class="field__label" for="shop-opens">
                  {t('home.join.shop.opens')}
                </label>
                <input id="shop-opens" class="input" type="time" value={f.openFrom} onInput={(e) => actions.setForm({ openFrom: e.currentTarget.value })} />
              </div>
              <div class="field" style="flex:1">
                <label class="field__label" for="shop-closes">
                  {t('home.join.shop.closes')}
                </label>
                <input id="shop-closes" class="input" type="time" value={f.openTo} onInput={(e) => actions.setForm({ openTo: e.currentTarget.value })} />
              </div>
            </div>
            <p class="card__note">{t('home.join.shop.hoursHint')}</p>
          </div>
          {/* 2026-12-15 — only where the law of the shop's country asks it (E5): elsewhere a shop owner is never asked. */}
          {criminalRecordAsked(f.country, 'shop') ? (
            <label class="checkline" style="margin-top:12px">
              <input id="shop-record" type="checkbox" checked={f.recordClear} onChange={(e) => actions.setForm({ recordClear: e.currentTarget.checked })} />
              <span>{t('home.join.shop.record')}</span>
            </label>
          ) : null}
        </Card>
      ) : null}

      {/* 2026-11-02 — A HUB'S SPACE (the owner: "shouldn't a hub also declare its space?"): two numbers, each said plainly,
          started at an ordinary hub's; changed in the Hub app any day after. */}
      {role.id === 'mdp' ? (
        <Card title={t('home.join.hub.spaceTitle')}>
          <p class="card__note">{t('home.join.hub.spaceLede')}</p>
          <div class="field" style="margin-top:12px">
            <label class="field__label" for="hub-places">
              {t('home.join.hub.places')}
            </label>
            <input id="hub-places" class="input" type="number" inputMode="numeric" min="1" step="1" value={f.bagPlaces} onInput={(e) => actions.setForm({ bagPlaces: e.currentTarget.value })} />
            <p class="card__note">{t('home.join.hub.placesHint')}</p>
          </div>
          <div class="field" style="margin-top:12px">
            <label class="field__label" for="hub-per-day">
              {t('home.join.hub.perDay')}
            </label>
            <input id="hub-per-day" class="input" type="number" inputMode="numeric" min="1" step="1" value={f.sortPerDay} onInput={(e) => actions.setForm({ sortPerDay: e.currentTarget.value })} />
            <p class="card__note">{t('home.join.hub.perDayHint')}</p>
          </div>
          {/* 2026-12-15 — a hub owner's clean record, declared where the law of the hub's country asks it (E5). */}
          {criminalRecordAsked(f.country, 'hub') ? (
            <label class="checkline" style="margin-top:12px">
              <input id="hub-record" type="checkbox" checked={f.recordClear} onChange={(e) => actions.setForm({ recordClear: e.currentTarget.checked })} />
              <span>{t('home.join.shop.record')}</span>
            </label>
          ) : null}
        </Card>
      ) : null}

      {/* `title`, not `label`: "What do you drive?" was the section's aria-label and rendered nothing, so
          the form showed a row of bare chips and never asked the question out loud. */}
      {role.id === 'driver' ? (
        <Card title={t('home.join.about.driveTitle')}>
          <div class="chips">
            {DRIVER_CLASSES.map((c) => {
              const on = f.licenceClasses.includes(c);
              return (
                <button
                  key={c}
                  type="button"
                  class={`chip chip--tap${on ? ' chip--on' : ''}`}
                  aria-pressed={on}
                  onClick={() => actions.setForm(pickedClasses(f, c))}
                >
                  {c}
                </button>
              );
            })}
          </div>
          <p class="card__note">{t('home.join.about.driveNote')}</p>

          {/* THE LICENCE, asked for only where the network actually requires one. Without these two
              fields anything above a motorcycle was refused outright, which is why joining independently
              looked impossible. Shown the moment a heavy class is picked, so the reason is visible. */}
          {needsLicence(f.licenceClasses) ? (
            <>
              <div class="field" style="margin-top:12px">
                <label class="field__label" for="licno">
                  {t('home.join.about.licenceNumber')}
                </label>
                <input id="licno" class="input" value={f.licenceNumber} onInput={(e) => actions.setForm({ licenceNumber: e.currentTarget.value })} spellcheck={false} />
              </div>
              <div class="field" style="margin-top:12px">
                <label class="field__label" for="licexp">
                  {t('home.join.about.licenceExpiry')}
                </label>
                <input id="licexp" class="input" type="date" value={f.licenceExpiresAt} onInput={(e) => actions.setForm({ licenceExpiresAt: e.currentTarget.value })} />
              </div>
              <p class="card__note">{t('home.join.about.licenceNote')}</p>
            </>
          ) : null}
        </Card>
      ) : null}

      {/* THE VEHICLE THEY ARRIVE WITH.
          This door makes self-employed couriers — there is no fleet code on it — and one without a
          vehicle is an account that cannot take a load: the driver app opens on "scan the sticker on the
          dashboard", and the only stickers in the network belong to vehicles a fleet registered. So it is
          asked here, and the class offered is only what they have just said they can drive. */}
      {role.id === 'driver' ? (
        <Card title={t('home.join.about.vehicleTitle')}>
          {/* THE WHOLE CATALOGUE, not the classes ticked above. Offering only those read as "these are
              the only vehicles you may have" — a driver with a truck saw a bike and a van and reasonably
              concluded the network did not carry trucks. Saying you own one also clears you to drive it. */}
          <div class="chips">
            {DRIVER_CLASSES.map((c) => (
              <button
                key={c}
                type="button"
                class={`chip chip--tap${chosen === c ? ' chip--on' : ''}`}
                aria-pressed={chosen === c}
                onClick={() => actions.setForm(pickedVehicle(f, c))}
              >
                {c}
              </button>
            ))}
          </div>
          <div class="field" style="margin-top:12px">
            <label class="field__label" for="plate">
              {t('home.join.about.vehiclePlate')}
            </label>
            <input id="plate" class="input" value={f.vehiclePlate} onInput={(e) => actions.setForm({ vehiclePlate: e.currentTarget.value })} spellcheck={false} />
          </div>
          {/* 2026-11-03 — what it runs on, for the class chosen: asked, never assumed. */}
          {chosen ? (
            <div style="margin-top:12px">
              <EnergyChoice id="join-energy" vehicleClass={chosen} value={f.vehicleEnergy} onChange={(vehicleEnergy) => actions.setForm({ vehicleEnergy })} />
            </div>
          ) : null}
          {chosen === 'truck' ? (
            <div class="field" style="margin-top:12px">
              <span class="field__label">{t('home.join.about.truckSubtype')}</span>
              {/* Read from the network, never restated here: the catalogue runs to twenty-odd bodies and
                  combinations, and a hand-typed list in a client is wrong the day after it is written. */}
              {state.truckSubtypes.length === 0 ? (
                <p class="card__note">{t('home.join.about.truckSubtypeLoading')}</p>
              ) : (
                <div class="chips">
                  {state.truckSubtypes.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      class={`chip chip--tap${f.truckSubtype === sub.id ? ' chip--on' : ''}`}
                      aria-pressed={f.truckSubtype === sub.id}
                      onClick={() => actions.setForm({ truckSubtype: sub.id })}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : null}
          <p class="card__note">{t('home.join.about.vehicleNote')}</p>
        </Card>
      ) : null}

      <div class="scr__cta">
        <Button
          onClick={() => actions.advance()}
          disabled={Boolean(blocker)}
        >
          {t('home.continue')}
        </Button>
        {blocker ? <p class="hint" style="margin-top:8px">{blocker}</p> : null}
      </div>
    </>
  );
}

/* ------------------------------------------------- a seller in chats: the name -- */

/** 2026-12-30 — the one thing a driver's path does not have: the name their buyers know. The country was chosen beside the number. */
function SellerNameStep({ state, actions }: JoinScreenProps) {
  const t = useT();
  const f = state.form;
  const blocker = stepBlocker(state.role!, 'about', f, t);
  return (
    <>
      <h1 class="scr__title">{t('home.join.steps.sellerName')}</h1>
      <p class="scr__lede">{t('home.join.seller.lede')}</p>
      <Card>
        <div class="field">
          <label class="field__label" for="seller-name">
            {t('home.join.seller.name')}
          </label>
          <input
            id="seller-name"
            class="input"
            value={f.displayName}
            maxLength={SELLER_NAME_MOST}
            autocomplete="off"
            enterkeyhint="next"
            onInput={(e) => actions.setForm({ displayName: e.currentTarget.value })}
          />
        </div>
        {f.country ? <p class="card__note">{t('home.join.where.inCountry', { country: state.countries.find((c) => c.country === f.country)?.name ?? f.country })}</p> : null}
      </Card>
      <div class="scr__cta">
        <Button onClick={() => actions.advance()} disabled={Boolean(blocker)}>
          {t('home.continue')}
        </Button>
        {blocker ? <p class="hint" style="margin-top:8px">{blocker}</p> : null}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ where -- */

/** The whole world, where nothing better is known — never one country's city for everybody. */
const WORLD = { point: { lat: 15, lng: 15 }, zoom: 2 };

/** Where the join map starts: the country's middle, looked up by its name once it is known; the world until then. */
function useCountryStart(country: string): { point: { lat: number; lng: number }; zoom: number } {
  const [start, setStart] = useState(WORLD);
  useEffect(() => {
    if (!country) return setStart(WORLD);
    let live = true;
    void geocode(countryNameIn(country, 'en'), [country]).then((r) => {
      if (live) setStart(r.data?.location ? { point: r.data.location, zoom: 6 } : WORLD);
    });
    return () => {
      live = false;
    };
  }, [country]);
  return start;
}

/**
 * THE PAGE THE NAME WILL GIVE, under the name as it is typed (the owner, 2026-10-30: "how is the public name chosen?").
 * Nobody chooses it: it is made from the name, once staff have approved them, with the country's code added where the
 * name is already taken. Nothing while the name gives nothing.
 */
function PagePreview({ name, country }: { name: string; country: string }) {
  const t = useT();
  const page = pageNameFor(name, country);
  if (!page) return null;
  const host = typeof location !== 'undefined' && location.host ? location.host : 'seebuyget.com';
  return <p class="card__note">{t('home.join.about.page', { page: `${host}/@${page}` })}</p>;
}

/**
 * 2026-11-12 — THE MAP STARTS WHERE THE PHONE IS (the owner: "it should be geo aware and take my current location or ask me
 * to turn on locations"). Asked once as the step opens, unless a pin is down already: there, the pin is dropped where the
 * phone is (a courier's zone filled in from it where empty); in another country's zones, nothing is dropped and it says so;
 * refused or not to be had, it says how to turn location on, with a button to ask again. A pin dropped by hand meanwhile wins.
 */
type Fix = 'asking' | 'here' | 'elsewhere' | 'off' | 'set';
function useWhereYouAre(form: HomeState['form'], country: string, courier: boolean, setForm: HomeActions['setForm']): { fix: Fix; ask: () => void } {
  const [fix, setFix] = useState<Fix>(form.location ? 'set' : 'asking');
  const latest = useRef(form);
  latest.current = form;
  const ask = useCallback(() => {
    if (!canLocate()) return setFix('off');
    setFix('asking');
    void currentPosition(10_000).then(async (point) => {
      if (!point) return setFix('off');
      if (latest.current.location) return setFix('set');
      const r = await zoneAt(point.lat, point.lng);
      const answer = r.error ? null : (r.data ?? null);
      if (fixVerdict(answer, country) === 'elsewhere') return setFix('elsewhere');
      if (latest.current.location) return setFix('set');
      setForm({ location: point, ...(courier && answer?.zone && !latest.current.zone.trim() ? { zone: answer.zone.name } : {}) });
      setFix('here');
    });
  }, [country, courier, setForm]);
  useEffect(() => {
    if (!latest.current.location) ask();
  }, []);
  return { fix, ask };
}

function WhereStep({ state, actions }: JoinScreenProps) {
  const t = useT();
  const role = state.role!;
  const f = state.form;
  const blocker = stepBlocker(role, 'where', f, t, notJoinable(state));
  // Suggest the areas of the country being joined, not every area on the network — a Kenyan zone code is
  // no help to somebody opening in Addis, and offering it invites picking one.
  const zones = [...new Set(state.points.filter((p) => !f.country || !p.country || p.country === f.country).map((p) => p.zone).filter(Boolean))].sort();
  // The map opens on the country being joined — the one chosen, else the phone's — and shows that country's shops only.
  const country = joiningCountry(f);
  const start = useCountryStart(country);
  const here = useWhereYouAre(f, country, role.kind === 'driver', actions.setForm);
  const countryName = state.countries.find((c) => c.country === country)?.name ?? country;
  const [openShop, setOpenShop] = useState<string | null>(null);
  const preview = openShop ? state.points.find((p) => p.did === openShop) ?? null : null;
  // 2026-12-09 (w6-hub) — THIN DATA: the map cannot be shown here, or the phone gave no position. A shop may then go on from its
  // typed address (fromAddressForNow); a shop that sees the map and its position still drops its pin.
  const [noMap, setNoMap] = useState(false);
  const noPinHere = placedFromAddressMay(role) && (noMap || here.fix === 'off');
  // 2026-12-21 — A SEARCH OVER THE MAP, as on every map a place is put on (the owner: "Check for all places that need similar
  // update"): a street, a place or three words; the pin goes where it is found, in the country being joined.
  const [query, setQuery] = useState('');
  const [finding, setFinding] = useState(false);
  const [found, setFound] = useState<{ kind: 'notFound' } | { kind: 'near'; where: string } | null>(null);
  const search = async () => {
    const q = query.trim();
    if (!q) return;
    const byWords = fromPlaceWords(q);
    if (byWords) {
      actions.setForm({ location: byWords });
      setFound(null);
      return;
    }
    setFinding(true);
    const r = await geocode(q, country ? [country] : []);
    setFinding(false);
    const g = r.error ? null : r.data;
    if (!g || g.confidence === 'fallback') return setFound({ kind: 'notFound' });
    actions.setForm({ location: g.location });
    setFound({ kind: 'near', where: g.matched ?? q });
  };
  useEffect(() => {
    if (f.noPinHere !== noPinHere) actions.setForm({ noPinHere });
  }, [noPinHere, f.noPinHere]);

  return (
    <>
      <h1 class="scr__title">{role.id === 'driver' ? t('home.join.where.titleDriver') : t('home.join.where.title')}</h1>
      <p class="scr__lede">{t(role.kind === 'fleet' ? 'home.join.where.ledeFleet' : role.kind === 'driver' ? 'home.join.where.ledeDriver' : 'home.join.where.lede')}</p>

      <form
        class="placesearch placesearch--inline"
        role="search"
        data-join-search
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <label class="placesearch__field" for="join-where-search">
          <input
            id="join-where-search"
            class="placesearch__input"
            type="search"
            enterkeyhint="search"
            value={query}
            placeholder={t('place.pin.searchPh')}
            aria-label={t('place.pin.searchPh')}
            autocomplete="off"
            onInput={(e) => {
              setQuery(e.currentTarget.value);
              setFound(null);
            }}
          />
        </label>
        <button type="submit" class="placesearch__icon" aria-label={t('place.sheet.search')} disabled={finding || !query.trim()} aria-busy={finding}>
          <Icon name="search" size={22} />
        </button>
      </form>
      {found?.kind === 'notFound' ? <p class="card__note" data-join-found="none">{t('place.pin.notFound')}</p> : null}
      {found?.kind === 'near' && f.location ? <p class="card__note" data-join-found="near">{t('place.pin.near', { where: found.where })}</p> : null}
      <PlaceMap
        label={t('home.join.where.mapLabel')}
        pins={joinPins(state.points, country, HOME_COUNTRY).map((p) => ({ id: p.did, label: p.shopName, point: p.location! }))}
        selectedId={openShop}
        onPick={setOpenShop}
        onDrop={(location) => actions.setForm({ location })}
        dropped={f.location}
        start={start}
        findHere={false}
        nearest={8}
        onCannotShow={setNoMap}
      />
      {/* 2026-11-12 — where the phone is: found, abroad, or location to turn on (the owner: "or ask me to turn on locations"). */}
      {here.fix === 'asking' && !f.location ? <Note tone="info" icon="pin" title={t('home.join.where.locating')} /> : null}
      {here.fix === 'here' && f.location ? <p class="card__note">{t(role.kind === 'driver' ? 'home.join.where.here' : 'home.join.where.herePlace')}</p> : null}
      {here.fix === 'elsewhere' && !f.location ? <Note tone="warn" icon="pin" title={t('home.join.where.elsewhere', { country: countryName })} /> : null}
      {here.fix === 'off' && !f.location ? (
        <div>
          <Note tone="info" icon="pin" title={t('home.join.where.locOff')} />
          <Button variant="link" icon="pin" full={false} onClick={here.ask}>
            {t('home.join.where.locUse')}
          </Button>
        </div>
      ) : null}

      {/* The words the pin just set — the map is on screen above them to set it with, so here they follow the pin rather
          than the map-or-words rule the screens that only SHOW a place follow (PlaceView, 2026-11-02). */}
      {f.location ? (
        <Card label={t('home.join.where.wordsTitle')}>
          <PlaceWords
            point={f.location}
            note={t('home.join.where.wordsNote')}
            aloud={(words) => t('home.join.where.wordsAloud', { words })}
            aloudLabel={t('home.join.where.wordsAloudLabel')}
          />
        </Card>
      ) : fromAddressForNow(role, f) ? (
        <Note tone="info" icon="pin" title={t(role.id === 'mdp' ? 'home.join.where.fromAddressHub' : 'home.join.where.fromAddress')} />
      ) : (
        <Note tone="info" icon="pin" title={t('home.join.where.noPin')} />
      )}

      <Card label={t(role.kind === 'driver' ? 'home.join.where.zoneTitleDriver' : 'home.join.where.areaTitle')}>
        {/* The country was chosen on the first step: said here, where the map opened on it. */}
        {f.country ? <p class="card__note">{t('home.join.where.inCountry', { country: state.countries.find((c) => c.country === f.country)?.name ?? f.country })}</p> : null}
        {/* A fleet's depot: the pin above, and the address its letters go to. No delivery area — that is a shop's. */}
        {role.kind === 'fleet' ? (
          <div class="field" style="margin-top:12px">
            <label class="field__label" for="depot">
              {t('home.fleet.where.depotLabel')}
            </label>
            <input id="depot" class="input" value={f.landmark} onInput={(e) => actions.setForm({ landmark: e.currentTarget.value })} placeholder={t('home.fleet.where.depotPh')} />
            {/* 2026-12-25 — the address the search above just found is offered here, one tap, instead of typed a second time (the
                owner's screenshots: found on the map, then typed again). Offered, never written by itself: the pin may have been
                moved since, and the letters may go elsewhere. */}
            {found?.kind === 'near' && found.where.trim() && found.where.trim() !== f.landmark.trim() ? (
              <div class="linkcol" style="margin-top:8px" data-depot-offer>
                <Button variant="link" icon="pin" full={false} onClick={() => actions.setForm({ landmark: found.where.trim() })}>
                  {t('home.fleet.where.useFound', { where: found.where.trim() })}
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
        {/* Type-or-pick: existing network zones are SUGGESTIONS, but a shop opening in a brand-new
            area must be able to type it — a plain dropdown of existing zones would trap them (they cannot add
            an area that isn't already on the map). 2026-12-09 — the suggestions are chips under the field, tapped
            where they stand, never the phone's own popup list (the owner: no dropdown on the front door). */}
        {role.kind !== 'fleet' ? (
        <div class="field" style="margin-top:12px">
          <label class="field__label" for="join-zone">
            {t(role.kind === 'driver' ? 'home.join.where.zoneLabelDriver' : 'home.join.where.areaLabel')}
          </label>
          <input
            id="join-zone"
            class="input"
            value={f.zone}
            onInput={(e) => actions.setForm({ zone: e.currentTarget.value })}
            placeholder={role.kind === 'driver' ? t('home.join.where.zonePhDriver') : 'Z-A'}
            autocapitalize="characters"
          />
        </div>
        ) : null}
        {role.kind !== 'fleet' ? <ZoneSuggestions zones={zones} typed={f.zone} onPick={(zone) => actions.setForm({ zone })} /> : null}
        {role.kind !== 'fleet' ? <p class="card__note">{t(role.kind === 'driver' ? 'home.join.where.zoneHintDriver' : addressCountry(f.addressFormat) && (role.id === 'pudo' || role.id === 'mdp') ? 'home.join.where.areaOptional' : 'home.join.where.areaHint')}</p> : null}
        {/* 2026-11-03 — the owner: "A country like the Netherlands should be checked at first step … It would trigger the address
            field besides the map": the address in the country's own parts, asked where the country writes them with a postcode. */}
        {(role.id === 'pudo' || role.id === 'mdp') && f.country ? (
          <div style="display:grid;gap:12px;margin-top:12px">
            <AddressFields
              id="join-address"
              value={{ ...f.address, country: f.country }}
              onChange={(address) => actions.setForm({ address })}
              loadFormat={(country) => addressFormatOf(country)}
              loadCountries={async () => ({ data: [{ country: f.country, name: state.countries.find((c) => c.country === f.country)?.name ?? f.country }], error: null, status: 200 })}
              onFormat={(addressFormat) => actions.setForm({ addressFormat })}
            />
          </div>
        ) : null}
        {role.id !== 'driver' && role.kind !== 'fleet' ? (
          <div class="field" style="margin-top:12px">
            <label class="field__label" for="landmark">
              {t('home.join.where.landmarkLabel')}
            </label>
            <input id="landmark" class="input" value={f.landmark} onInput={(e) => actions.setForm({ landmark: e.currentTarget.value })} placeholder={t('home.join.where.landmarkPh')} />
          </div>
        ) : null}
      </Card>

      <div class="scr__cta">
        <Button onClick={actions.advance} disabled={Boolean(blocker)}>
          {t('home.continue')}
        </Button>
        {blocker ? <p class="hint" style="margin-top:8px">{blocker}</p> : null}
      </div>

      {/* G4b — the bearings pins are tappable: an info-only preview, so no pin is a dead tap. */}
      <ShopDetailSheet
        open={!!preview}
        title={preview?.shopName ?? t('home.join.where.shopFallback')}
        subtitle={preview ? t('home.zone', { zone: preview.zone }) : undefined}
        lines={preview ? [preview.openState === 'open' ? t('home.openNow') : t('home.closedNow')] : []}
        location={preview?.location ?? null}
        onClose={() => setOpenShop(null)}
      />
    </>
  );
}

/* ------------------------------------------------------------------ login -- */

function LoginStep({ state, actions }: JoinScreenProps) {
  const t = useT();
  const role = state.role!;
  const f = state.form;
  const blocker = stepBlocker(role, 'login', f, t);
  return (
    <>
      <h1 class="scr__title">{t('home.join.login.title')}</h1>
      <p class="scr__lede">{t('home.join.login.lede')}</p>

      <Card>
        <div class="field">
          <label class="field__label" for="email">
            {t('home.join.login.email')}
          </label>
          <input
            id="email"
            class="input"
            type="email"
            value={f.email}
            onInput={(e) => actions.setForm({ email: e.currentTarget.value })}
            placeholder="you@example.com"
            autocomplete="username"
            autocapitalize="none"
            spellcheck={false}
          />
        </div>
        <div class="field" style="margin-top:12px">
          <label class="field__label" for="pass">
            {t('home.join.login.password')}
          </label>
          <input
            id="pass"
            class="input"
            type="password"
            value={f.password}
            onInput={(e) => actions.setForm({ password: e.currentTarget.value })}
            autocomplete="new-password"
            placeholder={t('home.join.login.passwordPh')}
          />
        </div>
        {/* Where the account is made: everybody signing up agrees here (2026-10-25) — with its country's own documents. */}
        <AgreementBlock agreed={f.agreement} onChange={(agreement) => actions.setForm({ agreement })} countries={[f.country]} />
      </Card>

      <div class="scr__cta">
        <Button onClick={() => void actions.submit()} disabled={Boolean(blocker)} busy={state.busy === 'submit'}>
          {role.kind === 'vendor' ? t('home.join.about.ctaVendor') : t('home.join.joinAs', { role: roleMeta(role, t).labelLower })}
        </Button>
        {blocker ? <p class="hint" style="margin-top:8px">{blocker}</p> : null}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------- done -- */

function DoneStep({ state, actions }: JoinScreenProps) {
  const t = useT();
  const role = state.role!;
  const acc = state.account;
  const store = state.store;
  const way = useGetApp(role);

  return (
    <>
      <h1 class="scr__title">{t('home.join.done.title')}</h1>
      <p class="scr__lede">{role.kind === 'vendor' ? t('home.join.done.ledeVendor', { email: store?.email ?? state.form.email }) : t('home.join.done.ledeWelcome', { name: state.form.displayName.trim() })}</p>
      {/* 2026-11-03 — the address signs in to another kind of account already: it signs in here once its owner said yes. */}
      {acc?.linkPending || store?.linkPending ? (
        <Note tone="info" icon="mail" title={t('home.join.done.linkTitle')} detail={t('home.join.done.linkSays', { email: acc?.email ?? store?.email ?? state.form.email, app: roleMeta(role, t).appNoun })} />
      ) : null}

      {/* 2026-11-15 — NO KEY HERE (the owner: "the key should be shown once the owner is ready for it"): the store is ready to
          ship by hand today; connecting its own shop system comes later, on its own page in the Store app, when asked. */}
      {store ? (
        <Card title={t('home.join.done.whatNext')} tone="soft">
          <Checklist items={[t('home.join.done.store1'), t('home.join.done.store2'), t('home.join.done.store3')]} />
          <p class="hint" style="margin-top:8px">
            <a href={`${role.app}?go=connect`}>{t('home.join.done.storeConnect')}</a>
          </p>
        </Card>
      ) : null}

      {/* 2026-12-30 — sells in chats: the three things the Store app asks before the first order, in the order it asks them. */}
      {role.kind === 'seller' ? (
        <Card title={t('home.join.done.whatNext')} tone="soft">
          <Checklist items={[t('home.join.done.seller1'), t('home.join.done.seller2'), t('home.join.done.seller3'), t('home.join.done.seller4')]} />
        </Card>
      ) : null}

      {acc ? (
        <Card title={t('home.join.done.whatNext')} tone="soft">
          <Checklist
            items={
              acc.entityStatus === 'ACTIVE'
                ? [t('home.join.done.active1'), t(role.kind === 'driver' ? 'home.join.done.active2Pin' : 'home.join.done.active2'), t('home.join.done.active3')]
                : role.id === 'mdp'
                  ? // A hub sends its papers from the Hub app first: nobody checks what has not been sent. And how it signs in.
                    [t('home.join.done.signInPlace', { app: roleMeta(role, t).appNoun }), t('home.join.done.hubPapers'), t('home.join.done.pending1'), t('home.join.done.pending3')]
                  : role.id === 'pudo'
                    ? // …and so does a shop, from the Shop app: this list said "we check your details" and never what to send.
                      [t('home.join.done.signInPlace', { app: roleMeta(role, t).appNoun }), t(state.shopPapersSent ? 'home.join.done.shopPapersSent' : 'home.join.done.shopPapers'), t('home.join.done.pending1'), t('home.join.done.pending3')]
                    : [t('home.join.done.pending1'), t('home.join.done.pending2'), t('home.join.done.pending3')]
            }
          />
        </Card>
      ) : null}

      {/* 2026-12-30 — the app on the phone first: from then on it opens from there, and tells them (GetApp.tsx). */}
      <GetApp role={role} way={way} />

      <div class="scr__cta">
        <a class={`btn ${way === 'here' ? 'btn--outline' : 'btn--primary'} btn--full`} href={role.kind === 'seller' ? `${role.app}?go=store` : role.app}>
          {t('home.join.done.openApp', { name: roleMeta(role, t).appNoun })}
          <Icon name="chevronRight" size={20} class="btn__chev" />
        </a>
      </div>

      <Button variant="link" icon="chevronLeft" onClick={actions.restart}>
        {t('home.join.done.restart')}
      </Button>
    </>
  );
}
