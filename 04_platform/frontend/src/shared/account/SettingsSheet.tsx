import { OtherWays, rememberWay, rememberedWay, type CodeWay } from './CodeWays';
import { TruecallerOffer } from './Truecaller';
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Abbreviated, Button, CodeBoxes, ErrorNote, Icon, LanguageSwitcher, Note, RefusalNote, Sheet, PhoneField } from '../ui';
import type { IconName } from '../ui/Icon';
import { useT, readerLocale } from '../i18n';
import type { SbgError } from '../../lib/sbg';
import { ContractCompany } from './ContractCompany';
import { hasContract } from './contract';
import { CredentialAge } from './CredentialAge';
import { canForgetOthers, deviceLine, devicesLede, type PinDevices, type PinDevicesApi } from './devices';
import { PARTY_WORD } from './ConfirmDevice';
import { ConnectComputer } from './ConnectComputer';
import { CountHere, useCounted } from './CountHere';
import { Scanner } from '../ui/Scanner';
import { shownPairCode, typedPairCode } from './pairing';
import { EmailStep } from './EmailStep';
import { IdDisputeCase } from './IdDisputeCase';
import { settingsIdSays } from './idDispute';
import { PASSWORD_MIN, PasswordField } from './EmailSignIn';
import { pinChangeBlocker } from './password';
import { PIN_LENGTH } from './pin';
import { PinGuessHint } from './PinGuessHint';
import { PasskeyForm, passkeyRowSub, usePasskeyHere } from './PasskeySettings';
import { CarForm, useCarHere } from './CarSettings';
import { carRowSub, type CarApi } from './carMessages';
import { hasPayoutNumber, payoutNumberSub, payoutSavedSays, payoutTitleKey, type PayoutNumberSaved } from './payoutNumber';
import { MollieForm } from './MollieSettings';
import { mollieSub, showsMollie, type MollieBack } from './mollie';
import { oldNumberSays, recoveryEmailSays } from './recovery';
import type { AccountApi, ClosingStanding } from './useAccount';
import type { SettingsPage } from '../launch';
import { ShiftsDownload, type ShiftsDownloadApi } from './ShiftsDownload';

type View = 'list' | 'pin' | 'password' | 'email' | 'phone' | 'phone-done' | 'old-number' | 'id' | 'contract' | 'devices' | 'computer' | 'passkey' | 'car' | 'payout' | 'mollie' | 'mute' | 'count' | 'close' | 'closed';

export interface SettingsSheetProps {
  open: boolean;
  onClose: () => void;
  api: AccountApi;
  /** Sign out of THIS app. A PIN change and a number change both end every session, this one included. */
  onSignOut: () => void;
  /** An app whose sign-in is an email and a password puts its own change-password sheet behind a row here. */
  onChangePassword?: () => void;
  /**
   * An app that changes the PIN its own way and STAYS signed in (the Send app is handed a fresh sign-in by the
   * server). Everywhere else the change goes through the account and the person signs back in.
   */
  pin?: { change: (current: string, next: string) => Promise<boolean>; busy: boolean; error: SbgError | null };
  /**
   * THE PHONES THIS SIGN-IN WORKS ON, for an app whose sign-in is not a PIN: a shop's own phones (the user, 2026-10-18:
   * "who is at the counter"), forgotten with the password. Omitted, the PIN's list shows where there is a PIN.
   */
  devices?: PinDevicesApi;
  /**
   * 2026-11-02 — MESSAGES IN THE CAR (the owner: "we start with 2"): the Driver app passes it. Its row is shown only inside
   * the Play app, to a driver whose PIN works on this phone (CarSettings.tsx).
   */
  car?: CarApi;
  /** 2026-12-23 — an app that opens with an email address and a password too (the Fleet app): somebody who has none may choose one here. */
  emailPassword?: boolean;
  /** 2026-11-19 — back from Mollie's sign-in: the sheet opens on Mollie, saying how it ended (AccountMenu reads the address). */
  mollieBack?: MollieBack | null;
  /** 2026-11-26 — a page a link asked for (`?settings=payout|mollie`): opened there, where this account has that page. */
  startAt?: SettingsPage | null;
  /** 2026-12-26 — the code of a computer, where a link or the phone's own camera brought one (useComputerAsked.ts). */
  computerCode?: string | null;
  /** False: this app connects no computer (the Driver app: nobody drives at a desk). */
  computers?: boolean;
  /**
   * 2026-12-09 — what one app adds under the list, in the sheet's own look: the Partner app's office of the country, with a
   * button to call it (OfficeSettings). Shown on the list only.
   */
  children?: ComponentChildren;
  /** 2026-12-18 — "Download my shifts": the Driver app passes it (ShiftsDownload.tsx). */
  shifts?: ShiftsDownloadApi;
}

/** 2026-11-26 — the page Settings opens on: back from Mollie, a page a link asked for where this account has it, else the list. */
export function firstView(api: AccountApi, mollieBack: MollieBack | null | undefined, startAt: SettingsPage | null | undefined, computers = true): View {
  if (mollieBack) return 'mollie';
  if (startAt === 'payout' && hasPayoutNumber(api.payout)) return 'payout';
  if (startAt === 'mollie' && showsMollie(api.mollie)) return 'mollie';
  // 2026-12-07 — the ID case, where this account has one (a held driver's home screen asks for it).
  if (startAt === 'id' && api.account?.idDispute) return 'id';
  if (startAt === 'computer' && computers) return 'computer';
  // 2026-12-30 — a recovery email added later: a fleet's driver signs in the first time without one.
  if (startAt === 'email' && api.account) return 'email';
  return 'list';
}

/** True when there is anything to put in Settings for this person — the row that opens it is omitted otherwise. */
export function hasSettings(api: AccountApi, onChangePassword?: () => void, devices?: PinDevicesApi): boolean {
  return Boolean(api.account?.hasPin || api.account?.hasPassword || onChangePassword || devices || api.account?.idDispute || hasContract(api.contract) || hasPayoutNumber(api.payout) || showsMollie(api.mollie));
}

/**
 * SETTINGS — HOW YOU SIGN IN, AND HOW YOU GET BACK IN.
 *
 * The user, 2026-10-01: *"make sure that these sort of actions live in settings."* Changing a PIN, a password, the
 * recovery email or the phone number are not things a person does in passing; they are looked for, rarely, and
 * often in a hurry. So they are in one place with one name, the same in every app, rather than as loose rows
 * between a profile photo and a public page.
 *
 * One sheet whose face changes, not a sheet over a sheet: the list, then the thing chosen, with Back to the list.
 *
 * The recovery email and the phone number need a PIN — the PIN is what proves, a second time, that the person
 * holding a signed-in phone is its owner. Somebody who signs in with a shop's or a hub's password only has no PIN and is
 * not shown rows that could do nothing for them but refuse. 2026-12-23 — somebody whose OWN account was made with an
 * email address and a password has the same rows, and is asked for that password where the PIN would be.
 */
export function SettingsSheet({ open, onClose, api, onSignOut, onChangePassword, pin, devices, car, emailPassword, mollieBack, startAt, computerCode, computers = true, children, shifts }: SettingsSheetProps) {
  const t = useT();
  const [view, setView] = useState<View>('list');
  const [saved, setSaved] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [stopError, setStopError] = useState<SbgError | null>(null);
  const [blocked, setBlocked] = useState(false);
  // Kept from the moment it is opened: once it is settled the account stops saying it, and the sheet must not go blank under the reader.
  const [idRef, setIdRef] = useState<string | null>(null);
  const [payoutSaved, setPayoutSaved] = useState<PayoutNumberSaved | null>(null);
  /** 2026-12-23 — what was just added to the account, said once on the list: its first phone number, or a password for its address. */
  const [added, setAdded] = useState<'phone' | 'password' | null>(null);
  useEffect(() => {
    if (open) {
      const first = firstView(api, mollieBack, startAt, computers);
      // The case is kept from the moment it is opened, as the row's button keeps it.
      if (first === 'id' && api.account?.idDispute) setIdRef(api.account.idDispute.reference);
      setView(first);
      setSaved(false);
      setStopped(false);
      setStopError(null);
      setBlocked(false);
      setPayoutSaved(null);
      setAdded(null);
    }
    // A computer's code can arrive while Settings is open already.
  }, [open, computerCode]);
  const stopMove = async () => {
    setStopping(true);
    const r = await api.stopMove();
    setStopping(false);
    setStopError(r.error ?? null);
    if (!r.error) setStopped(true);
  };

  const counted = useCounted();
  const me = api.account;
  // What proves, a second time, that it is them: the PIN, or the password of an account that has none (2026-12-23).
  const proves = Boolean(me?.hasPin || me?.hasPassword);
  const byPassword = noPin(api);
  // 2026-11-02 — UNLOCK WITH FINGERPRINT OR FACE, in place of the sign-in this app has: a person's PIN, or — where its
  // phones are an account's own (a shop's, a hub's, a store's) — the account's password (`devices.passkey`). Only where
  // this phone can check a fingerprint or face itself. Asked when Settings opens.
  const passkeyApi = devices?.passkey ?? api.passkey;
  const passkey = usePasskeyHere(passkeyApi, open && (devices ? Boolean(devices.passkey) : Boolean(me?.hasPin) && !onChangePassword));
  const passkeySub = passkeyRowSub(passkey, t as never, passkeyApi);
  // 2026-11-02 — MESSAGES IN THE CAR: inside the Play app only, for a driver whose sign-in is a PIN. Asked when Settings opens.
  const carState = useCarHere(car, open && Boolean(car) && Boolean(me?.hasPin));
  const carSub = car ? carRowSub(carState, t as never) : null;
  // Once the number has moved the token is dead: every way out of the sheet is the sign-in screen.
  const close = view === 'phone-done' || view === 'closed' ? () => { onClose(); onSignOut(); } : onClose;
  const title = view === 'close' || view === 'closed' ? t('account.close.title') : view === 'mute' ? t('account.mute.title') : view === 'count' ? t('account.count.title') : view === 'payout' ? t(payoutTitleKey(api.payout)) : view === 'mollie' ? t('account.mollie.title') : view === 'devices' ? t('account.devices.title') : view === 'computer' ? t('computer.row') : view === 'passkey' ? t('account.passkey.title') : view === 'car' ? t('account.car.title') : view === 'contract' ? t('account.contract.title') : view === 'old-number' ? t('account.settings.oldNumber.title') : view === 'id' ? t('account.settings.id.viewTitle') : view === 'pin' ? t('account.menu.pin') : view === 'password' ? t(me?.hasPassword ? 'account.menu.password' : 'account.settings.passwordAdd') : view === 'email' ? t(byPassword ? 'account.password.email' : 'account.settings.email') : view === 'phone' && me?.noPhone ? t('account.settings.phoneAdd') : view === 'phone' || view === 'phone-done' ? t('account.settings.phone') : t('account.settings.title');
  const when = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });
  const old = oldNumberSays(me, t as never, when);

  return (
    <Sheet open={open} onClose={close} title={title}>
      {view === 'list' ? (
        <>
          <p class="t-body">{t('account.settings.lede')}</p>
          {/* A live fact about the account, said for as long as it is true: it rests, and nothing new reaches it. */}
          {me?.mutedAt ? <Note tone="info" icon="info" title={t('account.mute.mutedTitle')} detail={t('account.mute.mutedSince', { when: when(me.mutedAt) })} /> : null}
          {saved ? <Note tone="ok" icon="check" title={t('account.settings.emailSaved')} /> : null}
          {added ? <Note tone="ok" icon="check" title={t(added === 'phone' ? 'account.settings.phoneAdded' : 'account.settings.passwordSaved')} /> : null}
          {/* SOMEBODY ASKED STAFF TO MOVE THIS ACCOUNT. Its holder is the one person who knows whether that was them,
              and being signed in is the proof the asker said they could not give. One press ends it. */}
          {me?.moveAsked ? (
            <>
              <Note tone="warn" icon="warning" title={t('account.settings.moveAsked.title')} detail={t('account.settings.moveAsked.detail', { when: when(me.moveAsked.askedAt), ends: me.moveAsked.toEnds })} />
              <Button variant="outline" chevron={false} busy={stopping} onClick={() => void stopMove()}>
                {t('account.settings.moveAsked.stop')}
              </Button>
              <Refused error={stopError} />
            </>
          ) : null}
          {stopped ? <Note tone="ok" icon="check" title={t('account.settings.moveAsked.stoppedTitle')} detail={t('account.settings.moveAsked.stopped')} /> : null}
          {/* SOMEBODY SAYS THE NATIONAL ID ON THIS PERSON'S REGISTRATION IS THEIRS — or it went to them, and the
              registration is held. A live fact, said for as long as it is true, with the way to act on it. */}
          {me?.idDispute ? (
            <>
              <Note
                tone="warn"
                icon="warning"
                title={settingsIdSays(me.idDispute, t as never).title}
                detail={settingsIdSays(me.idDispute, t as never).detail}
              />
              <Button
                variant="outline"
                chevron={false}
                onClick={() => {
                  setIdRef(me.idDispute!.reference);
                  setView('id');
                }}
              >
                {settingsIdSays(me.idDispute, t as never).cta}
              </Button>
            </>
          ) : null}
          {/* A live fact about the account, said for as long as it is true — never something to dismiss. */}
          {proves && recoveryEmailSays(me, t as never).bounced ? <Note tone="warn" icon="warning" title={t('account.settings.emailBounced.title')} detail={t('account.settings.emailBounced.detail', { email: me?.email ?? '' })} /> : null}
          {/* 2026-11-03 — the app's language, in every app's Settings: English and the languages written in. */}
          <LanguageSwitcher />
          <div class="rows" role="list">
            {me?.hasPin ? (
              <Row icon="keypad" label={t('account.menu.pin')} sub={me.pinChangedAt ? undefined : t('account.menu.pinSub')} onClick={() => setView('pin')}>
                {me.pinChangedAt ? <CredentialAge iso={me.pinChangedAt} class="row__s" /> : null}
              </Row>
            ) : null}
            {onChangePassword ? <Row icon="lock" label={t('account.menu.password')} sub={t('account.menu.passwordSub')} onClick={() => { onClose(); onChangePassword(); }} /> : null}
            {/* 2026-12-23 — THEIR OWN PASSWORD, for signing in with the email address: changed here, or chosen, where the app opens with one. */}
            {proves && !onChangePassword && (me?.hasPassword || emailPassword) ? (
              <Row icon="lock" label={t(me?.hasPassword ? 'account.menu.password' : 'account.settings.passwordAdd')} sub={me?.hasPassword ? (me.passwordChangedAt ? undefined : t('account.menu.passwordSub')) : t('account.settings.passwordAddSub')} onClick={() => setView('password')}>
                {me?.passwordChangedAt ? <CredentialAge iso={me.passwordChangedAt} class="row__s" /> : null}
              </Row>
            ) : null}
            {proves ? <Row icon="mail" label={t(byPassword ? 'account.password.email' : 'account.settings.email')} sub={recoveryEmailSays(me, t as never).sub} onClick={() => setView('email')} /> : null}
            {proves ? <Row icon="phone" label={t(me?.noPhone ? 'account.settings.phoneAdd' : 'account.settings.phone')} sub={t(me?.noPhone ? 'account.settings.phoneAddSub' : 'account.settings.phoneSub')} onClick={() => setView('phone')} /> : null}
            {/* 2026-12-26 — A COMPUTER, CONNECTED FROM THIS PHONE (the owner: "like WhatsApp connect a device"), and the ones connected now. */}
            {computers && (devices || proves) ? <Row icon="tv" label={t('computer.row')} sub={t('computer.rowSub')} onClick={() => setView('computer')} /> : null}
            {/* WHERE THE PIN WORKS: every phone and browser a code to the number was typed on. Seen, and forgotten, here. */}
            {devices ? <Row icon="lock" label={t('account.devices.title')} sub={t('account.shopDevices.sub', { party: t(PARTY_WORD[devices.party ?? 'shop']) })} onClick={() => setView('devices')} /> : proves ? <Row icon="lock" label={t('account.devices.title')} sub={t('account.devices.sub')} onClick={() => setView('devices')} /> : null}
            {/* UNLOCK WITH FINGERPRINT OR FACE (the owner, 2026-11-02): which is on, here — and the way back to the PIN. */}
            {passkeySub ? <Row icon="key" label={t('account.passkey.title')} sub={passkeySub} onClick={() => setView('passkey')} /> : null}
            {/* MESSAGES IN THE CAR (the owner, 2026-11-02): read aloud and answered by voice — only inside the Play app. */}
            {carSub ? <Row icon="speaker" label={t('account.car.title')} sub={carSub} onClick={() => setView('car')} /> : null}
            {/* WHERE THEY ARE PAID, where their country pays to a number of their own (the user, 2026-10-18). */}
            {hasPayoutNumber(api.payout) && api.payout ? <Row icon="wallet" label={t(payoutTitleKey(api.payout))} sub={payoutNumberSub(api.payout, t as never, when)} onClick={() => setView('payout')} /> : null}
            {/* 2026-11-19 — A CARRIER'S OWN MOLLIE ACCOUNT (the payments plan, part 2): a shipper pays it at the handover. */}
            {showsMollie(api.mollie) ? <Row icon="wallet" label={t('account.mollie.title')} sub={mollieSub(api.mollie, t as never)} onClick={() => setView('mollie')} /> : null}
            {/* WHO THEY CONTRACT WITH, and the papers it trades on. Omitted where no company of ours contracts with them. */}
            {hasContract(api.contract) ? <Row icon="badge" label={t('account.contract.title')} sub={api.contract?.company?.name} onClick={() => setView('contract')} /> : null}
            {/* 2026-12-18 — A DRIVER'S OWN SHIFTS, AS A SPREADSHEET FILE (the owner: "1 to 4 it is"): one tap, in the Driver app. */}
            {shifts ? <ShiftsDownload download={shifts} /> : null}
            {/* TO REST IT (the user, 2026-10-22: "an account can be muted by the user") — and to wake it again. */}
            {me ? <Row icon="moon" label={t(me.mutedAt ? 'account.mute.unmuteTitle' : 'account.mute.title')} sub={me.mutedAt ? t('account.mute.since', { when: when(me.mutedAt) }) : t('account.mute.sub')} onClick={() => setView('mute')} /> : null}
            {/* ONLY ONCE ITS OWNER WAS TOLD: four years without a sign-in (the user, 2026-10-22). Never offered before. */}
            {/* 2026-12-27 — whether this phone is counted (shared/counting.ts): everybody's, and in the browser only. */}
            <Row icon="bars" label={t('account.count.title')} sub={t(counted ? 'account.count.onSub' : 'account.count.offSub')} onClick={() => setView('count')} />
            {me?.closableSince ? <Row icon="warning" label={t('account.close.title')} sub={t('account.close.sub')} onClick={() => setView('close')} /> : null}
          </div>
          {children}
          {me?.numberChange ? <Note tone="info" icon="info" title={t('account.settings.changed', { when: when(me.numberChange.at), until: when(me.numberChange.undoUntil) })} /> : null}
          {/* THE NUMBER THEY MOVED OFF IS STILL THEIRS FOR A WEEK — the user, 2026-10-08: "the user blocks their own old
              phone number in the account". Said for as long as it is true; the button comes when the move can no longer
              be undone, because until then the old number is where the account would go back to. */}
          {old ? (
            <>
              <Note tone="info" icon="info" title={old.title} detail={old.detail} />
              {old.canBlock ? (
                <Button variant="outline" chevron={false} onClick={() => setView('old-number')}>
                  {t('account.settings.oldNumber.block')}
                </Button>
              ) : null}
            </>
          ) : null}
          {blocked ? <Note tone="ok" icon="check" title={t('account.settings.oldNumber.blockedTitle')} detail={t('account.settings.oldNumber.blocked')} /> : null}
          {payoutSaved ? <Note tone="ok" icon="check" {...payoutSavedSays(payoutSaved, t as never, when)} /> : null}
        </>
      ) : null}

      {view === 'pin' ? (
        <PinForm
          api={api}
          own={pin}
          onDone={() => {
            // Changed through the account: this token is dead with every other, so the person signs back in.
            if (pin) return setView('list');
            onClose();
            onSignOut();
          }}
        />
      ) : null}
      {view === 'email' ? <EmailForm api={api} onDone={() => { setSaved(true); setView('list'); }} /> : null}
      {view === 'password' ? (
        <PasswordForm
          api={api}
          onEmail={() => setView('email')}
          onDone={(replaced) => {
            // Replaced: every session is over, this one too, and they sign back in with it. A first one signs nobody out.
            if (replaced) {
              onClose();
              onSignOut();
              return;
            }
            setAdded('password');
            setView('list');
          }}
        />
      ) : null}
      {view === 'phone' ? (
        <PhoneForm
          api={api}
          onDone={(first) => {
            if (!first) return setView('phone-done');
            setAdded('phone');
            setView('list');
            void api.reload();
          }}
        />
      ) : null}
      {view === 'contract' ? <ContractCompany api={api} /> : null}
      {view === 'payout' && api.payout?.paysTo === 'bank' ? <PayoutBankForm api={api} party={devices ? t(PARTY_WORD[devices.party ?? 'shop']) : null} onDone={(saved) => { setPayoutSaved(saved); setView('list'); }} /> : null}
      {view === 'payout' && api.payout?.paysTo !== 'bank' ? <PayoutForm api={api} onDone={(saved) => { setPayoutSaved(saved); setView('list'); }} /> : null}
      {view === 'mollie' ? <MollieForm api={api} back={mollieBack ?? null} /> : null}
      {view === 'devices' ? <DevicesForm devices={devices ?? api.devices} ownPassword={!devices && byPassword} onSignedOut={() => { onClose(); onSignOut(); }} /> : null}
      {view === 'computer' ? <ConnectComputer key={computerCode ?? ''} devices={devices ?? api.devices} byPassword={devices ? devices.secret === 'password' : byPassword} code={computerCode} onClose={onClose} /> : null}
      {view === 'passkey' ? <PasskeyForm api={passkeyApi} state={passkey} /> : null}
      {view === 'car' && car ? <CarForm api={car} state={carState} /> : null}
      {view === 'old-number' ? <OldNumberForm api={api} onDone={() => { setBlocked(true); setView('list'); }} /> : null}
      {view === 'mute' ? <MuteForm api={api} onDone={() => setView('list')} /> : null}
      {view === 'count' ? <CountHere /> : null}
      {view === 'close' ? <CloseForm api={api} onClosed={() => setView('closed')} /> : null}
      {view === 'closed' ? (
        <>
          <Note tone="ok" icon="check" title={t('account.close.doneTitle')} detail={t('account.close.doneBody')} />
          <Button chevron={false} onClick={close}>
            {t('account.close.ok')}
          </Button>
        </>
      ) : null}
      {view === 'id' && idRef ? <IdDisputeCase api={api.idDispute} reference={idRef} ownId={api.ownId} onChanged={() => void api.reload()} /> : null}
      {view === 'phone-done' ? (
        <>
          <Note tone="ok" icon="check" title={t('account.settings.phoneDoneTitle')} detail={t('account.settings.phoneDone')} />
          <Button chevron={false} onClick={close}>
            {t('account.settings.signInAgain')}
          </Button>
        </>
      ) : null}

      {/* 2026-11-29 — whose the apps are, and that they may not be taken apart (the owner): at the foot of every app's Settings. */}
      {view === 'list' ? <p class="hint">{t('account.settings.copyright', { year: new Date().getFullYear() })}</p> : null}
      {view === 'phone-done' || view === 'closed' ? null : (
        <Button variant="link" icon={view === 'list' ? 'close' : 'chevronLeft'} onClick={view === 'list' ? onClose : () => setView('list')}>
          {t(view === 'list' ? 'account.trouble.close' : 'common.back')}
        </Button>
      )}
    </Sheet>
  );
}

function Row({ icon, label, sub, onClick, children }: { icon: IconName; label: string; sub?: string; onClick: () => void; children?: ComponentChildren }) {
  return (
    <button type="button" class="row" role="listitem" onClick={onClick}>
      <span class="row__ic">
        <Icon name={icon} size={22} />
      </span>
      <span class="row__body">
        <span class="row__t">{label}</span>
        {sub ? <span class="row__s">{sub}</span> : null}
        {children}
      </span>
      <span class="row__end">
        <Icon name="chevronRight" size={20} />
      </span>
    </button>
  );
}

/** 2026-12-23 — an account made with an email address: a password, and no PIN. */
function noPin(api: AccountApi): boolean {
  return Boolean(api.account?.hasPassword && !api.account.hasPin);
}

/** Typed in full: five digits of a PIN, or any password — whether it is right is the server's to say. */
function secretTyped(byPassword: boolean, secret: string): boolean {
  return byPassword ? secret.length > 0 : secret.length === PIN_LENGTH;
}

/** WHAT PROVES, A SECOND TIME, THAT IT IS THEM: the PIN in its boxes — or the password, for an account that has no PIN (2026-12-23). */
function SecretField({ id, byPassword, label, value, onInput, disabled }: { id: string; byPassword: boolean; label?: string; value: string; onInput: (v: string) => void; disabled: boolean }) {
  const t = useT();
  const pin = label ?? t('account.settings.pinToConfirm');
  return (
    <div class="field">
      {byPassword ? (
        <PasswordField id={id} label={t('account.settings.passwordToConfirm')} value={value} onInput={onInput} disabled={disabled} />
      ) : (
        <>
          <span class="field__label">{pin}</span>
          <CodeBoxes id={id} label={pin} length={PIN_LENGTH} value={value} onInput={onInput} disabled={disabled} mask />
        </>
      )}
    </div>
  );
}

/**
 * 2026-12-23 — A PASSWORD FOR THE EMAIL ADDRESS (the owner: "we give both Sign up and Sign In options"): chosen by somebody who opens the Fleet
 * app with a phone number and a PIN, so that it opens with the address too — or changed by somebody who has one. The PIN again first,
 * or the password it replaces. An account with no address adds that first: it is what they would sign in with.
 */
function PasswordForm({ api, onDone, onEmail }: { api: AccountApi; onDone: (replaced: boolean) => void; onEmail: () => void }) {
  const t = useT();
  const has = Boolean(api.account?.hasPassword);
  const byPassword = noPin(api);
  const [secret, setSecret] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);

  if (!api.account?.email) {
    return (
      <>
        <p class="t-body">{t('account.settings.passwordNeedsEmail')}</p>
        <Button chevron={false} onClick={onEmail}>
          {t('account.settings.email')}
        </Button>
      </>
    );
  }

  const save = async () => {
    setBusy(true);
    setError(null);
    const r = await api.choosePassword(secret, next);
    setBusy(false);
    if (r.error || !r.data) return setError(r.error ?? null);
    onDone(r.data.signedOutEverywhere);
  };
  const short = next.length < PASSWORD_MIN;
  return (
    <>
      <p class="t-body">{has ? t('account.settings.passwordChangeBody') : t('account.settings.passwordAddBody', { email: api.account.email })}</p>
      <SecretField id="acct-password-secret" byPassword={byPassword} value={secret} onInput={(v) => { setSecret(v); setError(null); }} disabled={busy} />
      <div class="field">
        <PasswordField id="acct-password-new" label={t('account.password.new')} value={next} onInput={(v) => { setNext(v); setError(null); }} isNew disabled={busy} />
        {next && short ? <p class="hint">{t('account.password.tooShort')}</p> : null}
      </div>
      <div class="field">
        <PasswordField id="acct-password-again" label={t('account.password.again')} value={again} onInput={setAgain} isNew disabled={busy} />
        {again && again !== next ? <p class="hint">{t('account.password.mismatch')}</p> : null}
      </div>
      <Refused error={error} />
      <Button chevron={false} busy={busy} disabled={!secretTyped(byPassword, secret) || short || again !== next} onClick={() => void save()}>
        {t(has ? 'account.password.save' : 'account.settings.passwordFirstSave')}
      </Button>
    </>
  );
}

/** A wrong or locked PIN is said in the shared words; anything else is the server's own sentence about what was typed. */
function Refused({ error }: { error: SbgError | null }) {
  if (!error) return null;
  return error.code === 'PIN_WRONG' || error.code === 'PIN_LOCKED' ? <ErrorNote error={error} /> : <RefusalNote error={error} />;
}

/**
 * Changing the PIN ends every session it opened — including this one, necessarily, because the token
 * carries the person as its revocation key. So this says so BEFORE, and signs out AFTER. Pretending
 * otherwise would leave the app holding a dead token and failing at whatever the person did next.
 */
function PinForm({ api, own, onDone }: { api: AccountApi; own?: SettingsSheetProps['pin']; onDone: () => void }) {
  const t = useT();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const busy = own ? own.busy : api.busy;
  const error = own ? own.error : api.error;

  return (
    <>
      <p class="t-body">{t(own ? 'account.settings.pinStays' : 'account.menu.pinBody')}</p>
      <div class="field">
        <span class="field__label">{t('account.menu.currentPin')}</span>
        <CodeBoxes id="acct-pin-current" label={t('account.menu.currentPin')} length={PIN_LENGTH} value={current} onInput={setCurrent} disabled={busy} mask />
      </div>
      <div class="field">
        <span class="field__label">{t('account.menu.newPin')}</span>
        <CodeBoxes id="acct-pin-new" label={t('account.menu.newPin')} length={PIN_LENGTH} value={next} onInput={setNext} disabled={busy} />
        <PinGuessHint pin={next} />
      </div>
      {error ? <ErrorNote error={error} /> : null}
      <Button
        chevron={false}
        busy={busy}
        disabled={pinChangeBlocker({ current, next }) !== null}
        onClick={async () => {
          if (await (own ? own.change(current, next) : api.changePin(current, next))) onDone();
        }}
      >
        {t('account.menu.savePin')}
      </Button>
    </>
  );
}

/**
 * THE PHONES AND BROWSERS THE PIN WORKS ON. Read when it is opened — it is a live fact, and another phone may have
 * been confirmed a minute ago. Two things can be done, each said in full before it is done, because both end with
 * the person signed out: forget all the others (the PIN again — a phone left unlocked is not its owner), or sign out
 * of this one and forget it (no PIN: it only takes something away from whoever is holding it).
 */
function DevicesForm({ devices, ownPassword = false, onSignedOut }: { devices: PinDevicesApi; ownPassword?: boolean; onSignedOut: () => void }) {
  const t = useT();
  const byPassword = devices.secret === 'password';
  // Whose phones: the shop's, the hub's or the store's — said in every sentence about them.
  const party = t(PARTY_WORD[devices.party ?? 'shop']);
  const [seen, setSeen] = useState<PinDevices | null>(null);
  const [step, setStep] = useState<'list' | 'others' | 'this' | 'link'>('list');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  const [unread, setUnread] = useState(false);

  useEffect(() => {
    void (async () => {
      const r = await devices.read();
      if (r.error || !r.data) return setUnread(true);
      setSeen(r.data);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const day = (iso: string) => new Date(iso).toLocaleDateString(readerLocale(), { dateStyle: 'medium' });
  const done = async (doing: Promise<{ error?: SbgError | null }>) => {
    setBusy(true);
    setError(null);
    const r = await doing;
    setBusy(false);
    if (r.error) return setError(r.error);
    onSignedOut();
  };

  if (!seen) return unread ? <Note tone="warn" icon="warning" title={t('account.devices.unread')} /> : <p class="t-body">{t('common.loading')}</p>;

  if (step === 'others') {
    return (
      <>
        <p class="t-body">{t(byPassword ? 'account.shopDevices.forgetOthersBody' : 'account.devices.forgetOthersBody', { party })}</p>
        {byPassword ? (
          <div class="field">
            <label class="field__label" for="acct-devices-password">
              {t('account.shopDevices.passwordToConfirm', { party })}
            </label>
            <input id="acct-devices-password" class="input" type="password" autocomplete="current-password" value={pin} disabled={busy} onInput={(e) => { setPin(e.currentTarget.value); setError(null); }} />
          </div>
        ) : (
          <SecretField id="acct-devices-pin" byPassword={ownPassword} value={pin} onInput={(v) => { setPin(v); setError(null); }} disabled={busy} />
        )}
        <Refused error={error} />
        <Button chevron={false} busy={busy} disabled={!secretTyped(byPassword || ownPassword, pin)} onClick={() => void done(devices.forgetOthers(pin))}>
          {t('account.devices.forgetOthersSave')}
        </Button>
        <Button variant="link" icon="close" full={false} onClick={() => { setStep('list'); setPin(''); setError(null); }}>
          {t('common.cancel')}
        </Button>
      </>
    );
  }

  if (step === 'link' && devices.pair) {
    return (
      <LinkNewPhone
        party={party}
        pair={devices.pair}
        onDone={async () => {
          // The list again: the new phone is in it now.
          const r = await devices.read();
          if (r.data) setSeen(r.data);
        }}
        onBack={() => setStep('list')}
      />
    );
  }

  if (step === 'this') {
    return (
      <>
        <p class="t-body">{t(byPassword ? 'account.shopDevices.forgetThisBody' : 'account.devices.forgetThisBody', { party })}</p>
        <Refused error={error} />
        <Button chevron={false} busy={busy} onClick={() => void done(devices.forgetThis())}>
          {t('account.devices.forgetThisSave')}
        </Button>
        <Button variant="link" icon="close" full={false} onClick={() => { setStep('list'); setError(null); }}>
          {t('common.cancel')}
        </Button>
      </>
    );
  }

  return (
    <>
      <p class="t-body">{devicesLede(seen, t as never, byPassword ? (devices.party ?? 'shop') : 'pin')}</p>
      {seen.devices.length ? (
        <div class="rows" role="list">
          {seen.devices.map((d, i) => {
            const line = deviceLine(d, t as never, day);
            return (
              <div class="row row--static" role="listitem" key={i}>
                <span class="row__ic">
                  <Icon name={d.here ? 'check' : d.computer ? 'tv' : 'phone'} size={22} />
                </span>
                <span class="row__body">
                  <span class="row__t">{line.title}</span>
                  <span class="row__s">{line.sub}</span>
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
      {/* Signed in here by something other than a PIN on a confirmed device: said, so the list is not misread. */}
      {seen.count > 0 && !seen.here ? <Note tone="info" icon="info" title={t('account.devices.notHere')} /> : null}
      {canForgetOthers(seen) ? (
        <Button variant="outline" chevron={false} onClick={() => setStep('others')}>
          {t('account.devices.forgetOthers')}
        </Button>
      ) : null}
      {/* 2026-11-03 — a new phone linked from this one (pairing.ts): only from one of the account's own phones. */}
      {devices.pair && seen.here ? (
        <Button variant="outline" chevron={false} onClick={() => setStep('link')}>
          {t('account.pair.linkNew')}
        </Button>
      ) : null}
      {seen.here ? (
        <Button variant="outline" chevron={false} onClick={() => setStep('this')}>
          {t('account.devices.forgetThis')}
        </Button>
      ) : null}
    </>
  );
}

/**
 * 2026-11-03 — LINK A NEW PHONE FROM THIS ONE (the owner: "like the dutch digid with a qr and a couple code"). The new phone,
 * its password right, shows a code: scanned here with the camera, or typed. Linked, the new phone signs itself in.
 */
function LinkNewPhone({ party, pair, onDone, onBack }: { party: string; pair: NonNullable<PinDevicesApi['pair']>; onDone: () => void; onBack: () => void }) {
  const t = useT();
  const [typed, setTyped] = useState('');
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  const [linked, setLinked] = useState(false);
  const link = async (raw: string) => {
    const code = typedPairCode(raw);
    if (!code) return;
    setBusy(true);
    setError(null);
    const r = await pair(code);
    setBusy(false);
    if (r.error) return setError(r.error);
    setLinked(true);
    onDone();
  };
  if (linked) {
    return (
      <>
        <Note tone="ok" icon="check" title={t('account.pair.linked', { party })} />
        <Button variant="link" icon="chevronLeft" full={false} onClick={onBack}>
          {t('account.pair.backToPhones')}
        </Button>
      </>
    );
  }
  return (
    <>
      <p class="t-body">{t('account.pair.linkLede', { party })}</p>
      <Button chevron={false} busy={busy && !typed} onClick={() => setScanning(true)}>
        {t('account.pair.scan')}
      </Button>
      <div class="field">
        <label class="field__label" for="acct-pair-code">
          {t('account.pair.typeLabel')}
        </label>
        <input id="acct-pair-code" class="input mono-t" autocomplete="off" autocapitalize="characters" spellcheck={false} maxLength={9} placeholder="ABCD-2345" value={typed} disabled={busy} onInput={(e) => { setTyped(e.currentTarget.value); setError(null); }} />
      </div>
      <Refused error={error} />
      <Button variant="outline" chevron={false} busy={busy && Boolean(typed)} disabled={!typedPairCode(typed)} onClick={() => void link(typed)}>
        {t('account.pair.link')}
      </Button>
      <Button variant="link" icon="close" full={false} onClick={onBack}>
        {t('common.cancel')}
      </Button>
      <Scanner
        open={scanning}
        expect="pair"
        title={t('account.pair.scanTitle')}
        onResult={(value) => {
          setScanning(false);
          setTyped(shownPairCode(value));
          void link(value);
        }}
        onClose={() => setScanning(false)}
      />
    </>
  );
}

/** The recovery email: the new address, the code that proves somebody reads it, and the PIN again. */
function EmailForm({ api, onDone }: { api: AccountApi; onDone: () => void }) {
  const t = useT();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);

  const byPassword = noPin(api);
  const save = async () => {
    setBusy(true);
    const r = await api.setEmail(pin, email.trim(), code);
    setBusy(false);
    setError(r.error ?? null);
    if (!r.error) onDone();
  };

  return (
    <>
      <p class="t-body">{t(byPassword ? 'account.settings.emailSignInBody' : 'account.settings.emailBody')}</p>
      {api.account?.emailBounced ? <Note tone="warn" icon="warning" title={t('account.settings.emailBounced.title')} detail={t('account.settings.emailBounced.how')} /> : null}
      <EmailStep id="acct" email={email} code={code} onEmail={setEmail} onCode={setCode} send={api.sendEmailCode} disabled={busy} label={api.account?.email && !byPassword ? t('account.settings.emailNew') : undefined} />
      <SecretField id="acct-email-pin" byPassword={byPassword} value={pin} onInput={(v) => { setPin(v); setError(null); }} disabled={busy} />
      <Refused error={error} />
      <Button chevron={false} busy={busy} disabled={!email.trim() || code.length !== 6 || !secretTyped(byPassword, pin)} onClick={() => void save()}>
        {t(byPassword ? 'common.save' : 'account.settings.emailSave')}
      </Button>
    </>
  );
}

/**
 * Moving the account to a new number: a code to the NEW number proves the person holds it, the PIN proves they
 * are who is signed in. What it costs is said first — signed out everywhere — and so is the way back.
 */
/**
 * BLOCK MY OLD NUMBER. What it gives up is said before the PIN is asked: from that moment a parcel sent to the old
 * number is no longer theirs. The PIN, as for everything else here — a phone left unlocked is not its owner.
 */
function OldNumberForm({ api, onDone }: { api: AccountApi; onDone: () => void }) {
  const t = useT();
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);

  const block = async () => {
    setBusy(true);
    setError(null);
    const r = await api.blockOldNumber(pin);
    setBusy(false);
    if (r.error) return setError(r.error);
    onDone();
  };

  return (
    <>
      <p class="t-body">{t('account.settings.oldNumber.blockBody')}</p>
      <SecretField id="acct-old-pin" byPassword={noPin(api)} value={pin} onInput={(v) => { setPin(v); setError(null); }} disabled={busy} />
      <Refused error={error} />
      <Button chevron={false} busy={busy} disabled={!secretTyped(noPin(api), pin)} onClick={() => void block()}>
        {t('account.settings.oldNumber.blockSave')}
      </Button>
    </>
  );
}

/**
 * MUTE MY ACCOUNT — what it does said before it is done, in full, because it reaches every role the person owns: their
 * shop, their driving, their fleet, their store. Nothing is deleted and it is undone here, so it asks for no PIN.
 */
function MuteForm({ api, onDone }: { api: AccountApi; onDone: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  const muted = Boolean(api.account?.mutedAt);

  const go = async () => {
    setBusy(true);
    setError(null);
    const r = await api.setMuted(!muted);
    setBusy(false);
    if (r.error) return setError(r.error);
    onDone();
  };

  return (
    <>
      {muted ? (
        <p class="t-body">{t('account.mute.unmuteBody')}</p>
      ) : (
        <>
          <p class="t-body">{t('account.mute.lede')}</p>
          {/* Plain sentences, one per thing it does: the sheet's own reading style, no tick — none of it is a choice. */}
          {(['account.mute.what1', 'account.mute.what2', 'account.mute.what3', 'account.mute.what4'] as const).map((k) => (
            <p key={k} class="t-body">
              {t(k)}
            </p>
          ))}
        </>
      )}
      <Refused error={error} />
      <Button variant={muted ? 'primary' : 'outline'} chevron={false} busy={busy} onClick={() => void go()}>
        {t(muted ? 'account.mute.unmute' : 'account.mute.go')}
      </Button>
    </>
  );
}

/**
 * CLOSE MY ACCOUNT — what it removes and what stays, said first; then, if anything is still open, each thing in the
 * reader's words and no PIN asked; when nothing is, the PIN and the button. It cannot be undone, so it says so.
 */
function CloseForm({ api, onClosed }: { api: AccountApi; onClosed: () => void }) {
  const t = useT();
  const [standing, setStanding] = useState<ClosingStanding | null>(null);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);

  useEffect(() => {
    void api.closing().then((r) => {
      if (r.error) setError(r.error);
      else setStanding(r.data ?? { open: [] });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const go = async () => {
    setBusy(true);
    setError(null);
    const r = await api.closeAccount(pin);
    setBusy(false);
    if (r.error) return setError(r.error);
    onClosed();
  };

  const open = standing?.open ?? [];
  return (
    <>
      <p class="t-body">{t('account.close.lede')}</p>
      {!standing && !error ? <p class="hint">{t('account.close.reading')}</p> : null}
      {standing && open.length ? (
        <>
          <Note tone="warn" icon="warning" title={t('account.close.openTitle')} detail={t('account.close.openLede')} />
          {open.map((o) => (
            <p key={o.kind} class="t-body">
              {t(`account.close.open.${o.kind}` as never, { n: o.count ?? 1 })}
            </p>
          ))}
        </>
      ) : null}
      {standing && !open.length ? (
        <>
          <SecretField id="acct-close-pin" byPassword={noPin(api)} label={t('account.close.pin')} value={pin} onInput={(v) => { setPin(v); setError(null); }} disabled={busy} />
          <Refused error={error} />
          <Button chevron={false} busy={busy} disabled={!secretTyped(noPin(api), pin)} onClick={() => void go()}>
            {t('account.close.go')}
          </Button>
        </>
      ) : (
        <Refused error={error} />
      )}
    </>
  );
}

/**
 * 2026-11-25 (route plan part 4) — THE BANK ACCOUNT PAYOUTS GO TO, where the partner pays to one (the European Union): its IBAN,
 * the name on it as the bank has it, and a BIC where the bank gives one. Checked by the server; a change pauses payouts for a
 * day (said before it is made).
 *
 * 2026-11-26 — and the sign-in again before it is kept: the PIN in the Driver and Fleet apps, the shop's or hub's password in theirs
 * (`party`, from the account's own phones). An open app is not proof of who holds the phone.
 */
export function PayoutBankForm({ api, party, onDone }: { api: AccountApi; party: string | null; onDone: (saved: PayoutNumberSaved) => void }) {
  const t = useT();
  const [account, setAccount] = useState('');
  const [holder, setHolder] = useState('');
  const [bic, setBic] = useState('');
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  const proven = secretTyped(Boolean(party) || noPin(api), secret);
  const ready = account.replace(/\s/g, '').length >= 15 && holder.trim().length >= 2 && proven;
  const save = async () => {
    setBusy(true);
    const r = await api.savePayoutBank({ account, holder, bic, ...(party ? { password: secret } : { pin: secret }) });
    setBusy(false);
    if (r.error || !r.data) return setError(r.error ?? null);
    onDone(r.data);
  };
  return (
    <>
      <p class="t-body">{t('account.payout.bodyBank', { partner: api.payout?.paidBy ?? '' })}</p>
      {api.payout?.masked ? <p class="t-body">{t('account.payout.changeBank')}</p> : null}
      <div class="field">
        <label class="field__label" for="acct-payout-iban">{t('account.payout.ibanLabel')}</label>
        <input id="acct-payout-iban" class="input" type="text" inputMode="text" autocomplete="off" autocapitalize="characters" spellcheck={false} value={account} disabled={busy} onInput={(e) => { setAccount((e.target as HTMLInputElement).value); setError(null); }} />
        <p class="hint"><Abbreviated text={t('account.payout.ibanHint')} /></p>
      </div>
      <div class="field">
        <label class="field__label" for="acct-payout-holder">{t('account.payout.holderLabel')}</label>
        <input id="acct-payout-holder" class="input" type="text" autocomplete="name" value={holder} disabled={busy} onInput={(e) => { setHolder((e.target as HTMLInputElement).value); setError(null); }} />
      </div>
      <div class="field">
        <label class="field__label" for="acct-payout-bic">{t('account.payout.bicLabel')}</label>
        <input id="acct-payout-bic" class="input" type="text" autocomplete="off" autocapitalize="characters" spellcheck={false} value={bic} disabled={busy} onInput={(e) => { setBic((e.target as HTMLInputElement).value); setError(null); }} />
        <p class="hint"><Abbreviated text={t('account.payout.bicHint')} /></p>
      </div>
      {party ? (
        <div class="field">
          <label class="field__label" for="acct-payout-password">{t('account.shopDevices.passwordToConfirm', { party })}</label>
          <input id="acct-payout-password" class="input" type="password" autocomplete="current-password" value={secret} disabled={busy} onInput={(e) => { setSecret((e.target as HTMLInputElement).value); setError(null); }} />
        </div>
      ) : (
        <SecretField id="acct-payout-pin" byPassword={noPin(api)} value={secret} onInput={(v) => { setSecret(v); setError(null); }} disabled={busy} />
      )}
      <Refused error={error} />
      <Button chevron={false} busy={busy} disabled={!ready} onClick={() => void save()}>
        {t('account.payout.saveBank')}
      </Button>
    </>
  );
}

/** The number payouts go to: a code texted to it, then saved. A change pauses payouts for a day (said before it is made). */
function PayoutForm({ api, onDone }: { api: AccountApi; onDone: (saved: PayoutNumberSaved) => void }) {
  const t = useT();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [testCode, setTestCode] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);

  const send = async (via: CodeWay = rememberedWay()) => {
    setBusy(true);
    const r = await api.sendPayoutCode(phone.trim(), via);
    setBusy(false);
    setError(r.error ?? null);
    if (r.error) return;
    setSentTo(r.data?.masked ?? '');
    setCode('');
    setTestCode(r.data?.code ?? '');
    if (via !== 'sms') rememberWay(via);
    return r.data?.via ?? via;
  };
  const save = async () => {
    setBusy(true);
    const r = await api.savePayoutNumber(code);
    setBusy(false);
    if (r.error || !r.data) return setError(r.error ?? null);
    onDone(r.data);
  };

  return (
    <>
      <p class="t-body">{api.payout?.way === 'partner' ? t('account.payout.bodyPartner', { partner: api.payout.paidBy ?? '' }) : t('account.payout.body')}</p>
      {api.payout?.masked ? <p class="t-body">{t('account.payout.change')}</p> : null}
      <div class="field">
        <label class="field__label" for="acct-payout-phone">
          {t(api.payout?.way === 'partner' ? 'account.payout.numberLabelPartner' : 'account.payout.numberLabel')}
        </label>
        <PhoneField
          id="acct-payout-phone"
          value={phone}
          onInput={(v) => {
            setPhone(v);
            setSentTo('');
          }}
          disabled={busy}
        />
      </div>
      <Button variant="outline" chevron={false} disabled={busy || !phone.trim()} onClick={() => void send()}>
        {t(sentTo ? 'account.safety.sendAgain' : 'account.safety.sendPhoneCode')}
      </Button>
      {sentTo ? (
        <div class="field">
          <span class="field__label">{t('account.safety.phoneCodeLabel')}</span>
          <CodeBoxes id="acct-payout-code" label={t('account.safety.phoneCodeLabel')} length={6} value={code} onInput={(v) => { setCode(v); setError(null); }} disabled={busy} />
          {testCode ? <p class="hint">{t('account.safety.testCode', { code: testCode })}</p> : null}
          {/* 2026-11-16 — another way for the code, after a minute (the owner: "the same choice"). */}
          <OtherWays config={api.phoneWays} phone={phone} busy={busy} onSend={(w) => send(w)} />
        </div>
      ) : null}
      <Refused error={error} />
      <Button chevron={false} busy={busy} disabled={!sentTo || code.length !== 6} onClick={() => void save()}>
        {t('account.payout.save')}
      </Button>
    </>
  );
}

/**
 * A new number may be saved once it is proven — by a code sent and typed, or (2026-11-17) confirmed by Truecaller with no
 * code sent — and the PIN is typed.
 */
export function phoneMoveReady({ sent, verified, code, pin, byPassword = false }: { sent: boolean; verified: boolean; code: string; pin: string; byPassword?: boolean }): boolean {
  return (verified || (sent && code.length === 6)) && secretTyped(byPassword, pin);
}

/** `first` (2026-12-23): the first number of an account made with an email address — added, and nobody is signed out. */
function PhoneForm({ api, onDone }: { api: AccountApi; onDone: (first: boolean) => void }) {
  const t = useT();
  const byPassword = noPin(api);
  const first = Boolean(api.account?.noPhone);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [testCode, setTestCode] = useState('');
  const [sent, setSent] = useState(false);
  const [verified, setVerified] = useState(false);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);

  const send = async (via: CodeWay = rememberedWay()) => {
    setBusy(true);
    const r = await api.sendPhoneCode(phone.trim(), via);
    setBusy(false);
    setError(r.error ?? null);
    if (r.error) return;
    setSent(true);
    setVerified(false);
    setCode('');
    setTestCode(r.data?.code ?? '');
    if (via !== 'sms') rememberWay(via);
    return r.data?.via ?? via;
  };

  const move = async () => {
    setBusy(true);
    setError(null);
    // The code is spent when it is checked, so a wrong PIN afterwards must not ask for it a second time.
    if (!verified) {
      const v = await api.confirmPhoneCode(phone.trim(), code);
      if (v.error) {
        setBusy(false);
        return setError(v.error);
      }
      setVerified(true);
    }
    const r = await api.changeNumber(pin, phone.trim());
    setBusy(false);
    if (r.error) return setError(r.error);
    onDone(first);
  };

  return (
    <>
      {first ? (
        <p class="t-body">{t('account.settings.phoneAddBody')}</p>
      ) : (
        <>
          <p class="t-body">{t('account.settings.phoneBody')}</p>
          <p class="t-body">{t('account.settings.phoneParcels')}</p>
        </>
      )}
      <div class="field">
        <label class="field__label" for="acct-new-phone">
          {t(first ? 'account.settings.phone' : 'account.settings.phoneNew')}
        </label>
        <PhoneField
          id="acct-new-phone"
          value={phone}
          onInput={(v) => {
            setPhone(v);
            setSent(false);
            setVerified(false);
          }}
          disabled={busy}
        />
      </div>
      {verified && !sent ? (
        <p class="hint">{t('account.truecaller.confirmed')}</p>
      ) : (
        <Button variant="outline" chevron={false} disabled={busy || !phone.trim()} onClick={() => void send()}>
          {t(sent ? 'account.safety.sendAgain' : 'account.safety.sendPhoneCode')}
        </Button>
      )}
      {/* 2026-11-17 — or the new number confirmed by Truecaller, no code (the owner: "Ok fix that weakness"). */}
      {api.truecaller && !sent && !verified ? (
        <TruecallerOffer config={api.truecaller} phone={phone} disabled={busy || !phone.trim()} onConfirmed={() => setVerified(true)} onFallback={() => void send('sms')} />
      ) : null}
      {sent ? (
        <div class="field">
          <span class="field__label">{t('account.safety.phoneCodeLabel')}</span>
          <CodeBoxes id="acct-phone-code" label={t('account.safety.phoneCodeLabel')} length={6} value={code} onInput={setCode} disabled={busy || verified} />
          {testCode ? <p class="hint">{t('account.safety.testCode', { code: testCode })}</p> : null}
          {/* 2026-11-16 — another way for the code, after a minute (the owner: "the same choice"). */}
          <OtherWays config={api.phoneWays} phone={phone} busy={busy} onSend={(w) => send(w)} />
        </div>
      ) : null}
      <SecretField id="acct-phone-pin" byPassword={byPassword} value={pin} onInput={(v) => { setPin(v); setError(null); }} disabled={busy} />
      <Refused error={error} />
      <Button chevron={false} busy={busy} disabled={!phoneMoveReady({ sent, verified, code, pin, byPassword })} onClick={() => void move()}>
        {t(first ? 'account.settings.phoneAddSave' : 'account.settings.phoneSave')}
      </Button>
    </>
  );
}
