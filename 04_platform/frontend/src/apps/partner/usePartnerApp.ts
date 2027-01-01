import { pathDone } from '../../shared/steps';
import { useSignInAgain } from '../../shared/signInAgain';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { offerPasskeyAfterCode } from '../../shared/account/PasskeyOffer';
import { rememberWay, type CodeWay } from '../../shared/account/CodeWays';
import { carriedEntry, takeCarryFromAddress, type Carried } from '../../shared/account/carry';
import { isNewDevice, saveDeviceKey } from '../../shared/account/pin';
import { numberOf, type ComputerSignedIn } from '../../shared/account/computers';
import { isPinReset } from '../../shared/account/recovery';
import { mollieBackOf, withoutMollieBack, type MollieBack } from '../../shared/account/mollie';
import type { Agreement } from '../../shared/documents/documents';
import { isInstalledApp } from '../../shared/frontDoor';
import { openedForSomething } from '../../shared/launch';
import { LIVE_READ_GAP_MS, openLive, throttleReads, type LiveState } from '../../shared/live';
import type { SbgError } from '../../lib/sbg';
import { createNotificationsApi } from '../../lib/sbg/personas/notifications';
import { leaveDevice } from '../../shared/push';
import {
  clearPartnerSession,
  clearSessions,
  createPartnerClient,
  createPersonClient,
  enroll,
  forgetPerson,
  partnerConfig,
  pinLogin,
  readLast,
  readPhone,
  rememberLast,
  rememberPerson,
  requestOtp,
  signedOutHere,
  takeLook,
  verifyOtp,
  type Membership,
  type PartnerClient,
  type PartnerMe,
  type PartnerOwed,
  type PartnerMoney,
  type PartnerStatements,
  type PartnerMollie,
  type PayoutKey,
  type PartnerPayouts,
  type PersonAuth,
  type PersonClient,
} from './api';
import { isCarrier, type CarrierAccounts, type CarrierFee, type CarrierPermit, type CarrierPrices } from './carrier';
import type { PartnerBankPage } from './bank';
import type { PartnerMailPage } from './mail';
import { openOnArrival, type Section } from './logic';
import { leaveLook, looksHere, takeLookCode } from './look';

/**
 * `login` phone + PIN · `phone` → `code` → `pin` (→ `email` the first time a PIN is chosen): a new device, a new person, or a
 * forgotten PIN — the code to the phone is what proves it is theirs. The Business app's door, step for step.
 */
export type SignInStep = 'login' | 'phone' | 'code' | 'pin' | 'email';

export interface PartnerState {
  /** `visit` (2026-12-26): somebody nobody knows here yet reads what a partner is, and can ask to be one (screens/VisitScreen.tsx). */
  /** `lookEnded` (2026-12-29): one of our staff looked along, and the hour is over or they are no longer this partner's contact. */
  phase: 'boot' | 'visit' | 'signin' | 'choose' | 'ready' | 'lookEnded';
  step: SignInStep;
  phone: string;
  /** The number was remembered from last time, so only the PIN is asked for. */
  phoneKnown: boolean;
  pin: string;
  code: string;
  /** A sandbox echoes the phone code; shown so a demo can be run. Never set anywhere else. */
  devCode: string;
  codeSentAt?: number;
  codeVia?: CodeWay;
  email: string;
  emailCode: string;
  agreement: Agreement | null;
  emailReset: boolean;
  busy: boolean;
  error: SbgError | null;
  memberships: Membership[] | null;
  partner: PartnerMe | null;
  /** What the partner owes, as last read; null until the first read. */
  owed: PartnerOwed | null;
  /** 2026-11-20 — its payouts to its hands, as last read (4c). */
  payouts: PartnerPayouts | null;
  /** 2026-11-21 — its money: paid in, paid out, waiting (4e). */
  money: PartnerMoney | null;
  /** 2026-11-24 — what SeeBuyGet's companies owe it, week by week (route plan part 4). */
  statements: PartnerStatements | null;
  /** 2026-11-26 — its own Mollie account, for the money its counters take; and how a return from Mollie's sign-in ended. */
  mollie: PartnerMollie | null;
  mollieBack: MollieBack | null;
  /** 2027-01-01 — the key its shops and drivers are paid with: where it stands. */
  payoutKey: PayoutKey | null;
  mollieBusy: boolean;
  mollieError: SbgError | null;
  /**
   * 2026-12-26 — where SeeBuyGet only matches: this company's permission to sell trips itself, its prices, what it owes each hand week
   * by week, and what SeeBuyGet charges it. Null until read; the last three only for a company that may have the permission.
   */
  permit: CarrierPermit | null;
  prices: CarrierPrices | null;
  accounts: CarrierAccounts | null;
  fee: CarrierFee | null;
  /** 2026-12-29 — its own account for SeeBuyGet money, and what it shows. */
  bank: PartnerBankPage | null;
  /** 2026-12-29 — the email of its country, where it answers it. */
  mail: PartnerMailPage | null;
  /** The last read failed: the figures on screen are the ones before it, and it says so. */
  owedFailed: boolean;
  /** Whether the live view is open: the figures follow each step as it is done. */
  live: LiveState;
  section: Section;
}

const INITIAL: PartnerState = {
  phase: 'boot',
  step: 'login',
  phone: '',
  phoneKnown: false,
  pin: '',
  code: '',
  devCode: '',
  email: '',
  emailCode: '',
  agreement: null,
  emailReset: false,
  busy: false,
  error: null,
  memberships: null,
  partner: null,
  owed: null,
  payouts: null,
  money: null,
  statements: null,
  mollie: null,
  mollieBack: null,
  payoutKey: null,
  mollieBusy: false,
  mollieError: null,
  permit: null,
  prices: null,
  accounts: null,
  fee: null,
  bank: null,
  mail: null,
  owedFailed: false,
  live: 'off',
  section: 'home',
};

export interface PartnerActions {
  set: (patch: Partial<Pick<PartnerState, 'phone' | 'pin' | 'code' | 'email' | 'emailCode' | 'agreement'>>) => void;
  setStep: (step: SignInStep) => void;
  /** 2026-12-26 — from the landing page to the sign-in (or, signed in and in no partner yet, back to the list), and to the page again. */
  leavePage: () => void;
  showPage: () => void;
  forgetPhone: () => void;
  submitLogin: (unlock?: string) => Promise<void>;
  /** 2026-12-26 — connected from the phone (shared/account/ComputerSignIn.tsx): the same person, and the partner their phone had open. */
  computerConnected: (c: ComputerSignedIn) => Promise<void>;
  requestCode: (via?: CodeWay) => Promise<void>;
  truecallerConfirmed: () => void;
  submitCode: () => Promise<void>;
  submitPin: () => Promise<void>;
  loadMine: () => Promise<void>;
  open: (entityId: string) => Promise<void>;
  accept: (memberId: string) => Promise<void>;
  decline: (memberId: string) => Promise<void>;
  backToList: () => Promise<void>;
  go: (section: Section) => void;
  /** Read what the partner owes again. */
  refresh: () => Promise<void>;
  signOut: () => void;
  /** 2026-12-29 — our staff's look is over: the tab closes, or says so where a browser keeps it open. And the app's own sign-in, from there. */
  closeLook: () => void;
  signInInstead: () => void;
  /** The session reading for the partner, for the account's own screens. Null before one is open. */
  partnerClient: () => PartnerClient | null;
  /** 2026-11-26 — connect its own Mollie account (Mollie's sign-in opens), or disconnect it. */
  connectMollie: () => Promise<void>;
  disconnectMollie: () => Promise<void>;
}

export function usePartnerApp(): { state: PartnerState; actions: PartnerActions } {
  const [state, setState] = useState<PartnerState>(INITIAL);
  const stateRef = useRef(state);
  stateRef.current = state;
  // Built once and REPLACED on sign-out: a seeded client keeps its token in memory as well as in storage.
  const person = useRef<PersonClient>(createPersonClient());
  const partner = useRef<PartnerClient>(createPartnerClient());
  const [partnerOpen, setPartnerOpen] = useState(false);
  // 2026-12-26 — SOMEBODY NOBODY KNOWS HERE: no number remembered, not the installed app, no link of a notice, a computer or another app.
  // Read once, before anything takes what the page was opened for. Everybody else is let in as before.
  const [visitor] = useState(() => !openedForSomething() && !isInstalledApp());

  const patch = (p: Partial<PartnerState>) => setState((s) => ({ ...s, ...p }));

  // Opened from another app of theirs: what it carried (shared/account/carry.ts), once taken.
  const carriedRef = useRef<Carried | null>(null);
  const carrying = useRef(false);
  const fromCarried = (c: Carried): Partial<PartnerState> => {
    const entry = carriedEntry(c);
    return { phase: 'signin', step: entry.start === 'signin' ? 'login' : entry.start === 'choose' ? 'pin' : 'phone', phone: entry.phone, phoneKnown: entry.start === 'signin', ...(entry.email ? { email: entry.email } : {}), busy: false };
  };
  const toSignIn = () => {
    if (carriedRef.current) return patch(fromCarried(carriedRef.current));
    const remembered = readPhone();
    if (!remembered && visitor && !carrying.current) return patch({ phase: 'visit', busy: false });
    patch({ phase: 'signin', step: remembered ? 'login' : 'phone', phone: remembered ?? '', phoneKnown: Boolean(remembered), busy: false });
  };

  /** 2026-12-29 — our staff's look has ended: nothing of the partner stays on the screen, and nobody is asked to sign in. */
  const endLook = () => {
    clearPartnerSession();
    partner.current = createPartnerClient();
    setPartnerOpen(false);
    setState({ ...INITIAL, phase: 'lookEnded' });
  };

  /** Read what the partner owes. A failed read keeps the figures already on screen, and says so. */
  const refresh = useCallback(async () => {
    const at = partner.current;
    const [r, permit, weeks, bank, mail] = await Promise.all([at.owed(), at.permit(), at.statements(), at.bank(), at.mail()]);
    if (r.error?.status === 401 || r.error?.status === 403) return looksHere() ? endLook() : void (await backToListRef.current());
    if (r.error || !r.data) return patch({ owedFailed: true });
    // 2026-12-26 — a carrier pays its hands itself: its own weeks, prices and fee are read, not payouts by an account it does not have here.
    const mayPermit = permit.data ?? stateRef.current.permit;
    if (isCarrier(mayPermit)) {
      const [accounts, prices, fee] = await Promise.all([at.accounts(), at.prices(), at.fee()]);
      if (partner.current !== at) return;
      return patch({
        owed: r.data,
        owedFailed: Boolean(permit.error || accounts.error),
        permit: mayPermit,
        ...(weeks.data ? { statements: weeks.data } : {}),
        ...(accounts.data ? { accounts: accounts.data } : {}),
        ...(prices.data ? { prices: prices.data } : {}),
        ...(fee.data ? { fee: fee.data } : {}),
        ...(bank.data ? { bank: bank.data } : {}),
        ...(mail.data ? { mail: mail.data } : {}),
      });
    }
    const [paid, money, mollie, key] = await Promise.all([at.payouts(), at.money(), at.mollie(), at.payoutKey()]);
    if (partner.current !== at) return;
    patch({ owed: r.data, owedFailed: false, ...(permit.data ? { permit: permit.data } : {}), ...(paid.data ? { payouts: paid.data } : {}), ...(money.data ? { money: money.data } : {}), ...(weeks.data ? { statements: weeks.data } : {}), ...(mollie.data ? { mollie: mollie.data } : {}), ...(key.data ? { payoutKey: key.data } : {}), ...(bank.data ? { bank: bank.data } : {}), ...(mail.data ? { mail: mail.data } : {}) });
  }, []);

  // 2026-11-26 — BACK FROM MOLLIE'S SIGN-IN: the partner opens on Money, saying how it ended, once; the address loses those words.
  const mollieBackRef = useRef<MollieBack | null>(typeof location === 'undefined' ? null : mollieBackOf(location.search));
  const enterPartner = useCallback(
    (me: PartnerMe) => {
      // Which partner was open is kept for its own people; our staff looking along leave nothing on a computer.
      if (!me.looking) rememberLast(me.entityId);
      setPartnerOpen(true);
      const back = mollieBackRef.current;
      mollieBackRef.current = null;
      if (back) {
        try {
          history.replaceState(history.state, '', withoutMollieBack(location.href));
        } catch {
          /* an address that cannot be changed is only said twice */
        }
      }
      setState((s) => ({ ...s, phase: 'ready', partner: me, busy: false, error: null, section: back ? 'money' : s.partner?.entityId === me.entityId ? s.section : 'home', ...(back ? { mollieBack: back } : {}) }));
      void refresh();
    },
    [refresh],
  );

  /** 2026-11-26 — its own Mollie account: Mollie's sign-in opens (or, on test money, it is connected at once). */
  const connectMollie = useCallback(async () => {
    patch({ mollieBusy: true, mollieError: null, mollieBack: null });
    const r = await partner.current.connectMollie();
    if (r.error || !r.data) return patch({ mollieBusy: false, mollieError: r.error ?? null });
    if (r.data.url) return void location.assign(r.data.url);
    patch({ mollieBusy: false });
    await refresh();
  }, [refresh]);

  const disconnectMollie = useCallback(async () => {
    patch({ mollieBusy: true, mollieError: null, mollieBack: null });
    const r = await partner.current.disconnectMollie();
    patch({ mollieBusy: false, ...(r.data ? { mollie: r.data } : {}), mollieError: r.error ?? null });
  }, []);

  const open = useCallback(
    async (entityId: string) => {
      patch({ busy: true, error: null });
      const r = await person.current.open(entityId);
      if (r.error || !r.data) return patch({ busy: false, error: r.error });
      await partner.current.client.seed({ access_token: r.data.token.access_token, expires_in: r.data.token.expires_in ?? 3600 });
      enterPartner(r.data.partner);
    },
    [enterPartner],
  );

  const loadMine = useCallback(async () => {
    const r = await person.current.mine();
    if (r.error || !r.data) {
      if (r.error?.status === 401) return toSignIn();
      return patch({ phase: 'choose', memberships: [], error: r.error, busy: false });
    }
    const items = r.data.items;
    const pick = openOnArrival(items, readLast());
    if (pick) return open(pick);
    patch({ phase: 'choose', memberships: items, busy: false });
  }, [open]);

  const backToList = useCallback(async () => {
    // 2026-12-02 — this phone is taken off the company being left: its notices are for whoever has it open.
    void leaveDevice(createNotificationsApi(partner.current.client.sbg));
    clearPartnerSession();
    rememberLast(null);
    partner.current = createPartnerClient();
    setPartnerOpen(false);
    patch({ partner: null, owed: null, payouts: null, money: null, statements: null, mollie: null, mollieBack: null, payoutKey: null, permit: null, prices: null, accounts: null, fee: null, bank: null, mail: null, owedFailed: false, phase: 'boot', section: 'home' });
    await loadMine();
  }, [loadMine]);
  const backToListRef = useRef(backToList);
  backToListRef.current = backToList;

  /** A person's token came back: keep it, remember who signed in here, then find their partners. */
  const signedIn = useCallback(
    async (auth: PersonAuth, phone: string = stateRef.current.phone.trim()) => {
      pathDone('sign-in');
      await person.current.client.seed({ access_token: auth.token.access_token, expires_in: auth.token.expires_in ?? 3600 });
      rememberPerson(auth.personId, phone);
      patch({ pin: '', code: '', devCode: '', emailCode: '', error: null });
      await loadMine();
    },
    [loadMine],
  );

  // Coming back: an open partner first, then the person's list, then the door.
  useEffect(() => {
    // 2026-12-29 — opened from the console to look along: the code, or a reload of the tab it opened. Never the way to a sign-in.
    const code = takeLookCode();
    if (code || looksHere()) {
      void (async () => {
        if (code) {
          const r = await takeLook(code);
          if (r.error || !r.data) return endLook();
          await partner.current.client.seed({ access_token: r.data.token.access_token, expires_in: r.data.token.expires_in ?? 3600 });
          return enterPartner(r.data.partner);
        }
        const me = await partner.current.me();
        return me.data ? enterPartner(me.data) : endLook();
      })();
      return;
    }
    const carried = takeCarryFromAddress(partnerConfig());
    carrying.current = Boolean(carried);
    void carried?.then((r) => {
      if (!r.data) return;
      carriedRef.current = r.data;
      const c = r.data;
      setState((s) => (s.phase === 'signin' ? { ...s, ...fromCarried(c) } : s));
    });
    void (async () => {
      const me = await partner.current.me();
      if (!me.error && me.data) return enterPartner(me.data);
      const mine = await person.current.mine();
      if (!mine.error && mine.data) {
        const pick = openOnArrival(mine.data.items, readLast());
        if (pick) return open(pick);
        return patch({ phase: 'choose', memberships: mine.data.items });
      }
      toSignIn();
    })();
  }, []);

  // THE LIVE VIEW (the owner: "partner app with live view"): signed in for a partner, the app listens (shared/live.ts) and
  // reads what the partner owes again when a step is owed or taken back — at most once every LIVE_READ_GAP_MS.
  const reading = state.phase === 'ready' && partnerOpen;
  useEffect(() => {
    if (!reading) return;
    const config = partnerConfig();
    const reads = throttleReads(refresh, LIVE_READ_GAP_MS);
    const live = openLive({
      url: `${config.baseUrl.replace(/\/$/, '')}/v1/sbg/live`,
      clientId: config.clientId,
      token: () => partner.current.client.session.getToken(),
      onTopics: (topics) => {
        if (topics.includes('owed')) reads.tell();
      },
      onState: (live) => patch({ live }),
    });
    return () => {
      live.close();
      reads.stop();
      patch({ live: 'off' });
    };
  }, [reading, refresh]);

  const actions: PartnerActions = {
    set: (p) => patch({ ...p, error: null }),
    setStep: (step) => patch({ step, error: null, pin: '', code: '' }),
    leavePage: () => patch(stateRef.current.memberships ? { phase: 'choose', error: null } : { phase: 'signin', step: 'login', phone: readPhone() ?? '', phoneKnown: Boolean(readPhone()), error: null }),
    showPage: () => patch({ phase: 'visit', error: null, pin: '', code: '' }),
    forgetPhone: () => {
      forgetPerson();
      patch({ phone: '', phoneKnown: false, step: 'phone', pin: '', error: null });
    },

    submitLogin: async (unlock) => {
      const s = stateRef.current;
      patch({ busy: true, error: null });
      const r = await pinLogin(s.phone.trim(), unlock ?? s.pin);
      // A device that is new is not a wrong PIN: the PIN stays typed, for when the code has confirmed the device.
      if (r.error || !r.data) return patch({ busy: false, error: r.error, ...(isNewDevice(r.error) ? {} : { pin: '' }) });
      await signedIn(r.data);
    },

    computerConnected: async (c) => {
      if (c.who) saveDeviceKey(c.who, c.device);
      const phone = numberOf(c.who);
      patch({ busy: true, error: null, phone, phoneKnown: Boolean(phone) });
      if (c.openAt) rememberLast(c.openAt);
      await signedIn(c.signIn as unknown as PersonAuth, phone);
    },

    requestCode: async (via?: CodeWay) => {
      const s = stateRef.current;
      patch({ busy: true, error: null });
      const r = await requestOtp(s.phone.trim(), via);
      if (r.error) return patch({ busy: false, error: r.error });
      if (via) rememberWay(via);
      patch({ busy: false, step: 'code', code: '', devCode: r.data?.code ?? '', codeSentAt: Date.now(), codeVia: via ?? 'sms' });
    },

    truecallerConfirmed: () => patch({ busy: false, error: null, step: 'pin', pin: '', code: '' }),

    submitCode: async () => {
      const s = stateRef.current;
      patch({ busy: true, error: null });
      const r = await verifyOtp(s.phone.trim(), s.code);
      if (r.error) return patch({ busy: false, error: r.error, code: '' });
      patch({ busy: false, step: 'pin', pin: '' });
    },

    /** Choose the PIN — the first time with a recovery email behind it, the same rule as every other door. */
    submitPin: async () => {
      const s = stateRef.current;
      patch({ busy: true, error: null });
      const withEmail = s.step === 'email' ? { email: s.email.trim(), code: s.emailCode } : undefined;
      const r = await enroll(s.phone.trim(), s.pin, withEmail, s.agreement);
      if (r.error || !r.data) {
        const field = (r.error?.params as { field?: string } | undefined)?.field;
        if (s.step === 'pin' && field === 'email') return patch({ busy: false, step: 'email', error: null, emailReset: isPinReset(r.error) });
        return patch({ busy: false, error: r.error });
      }
      offerPasskeyAfterCode(s.pin);
      await signedIn(r.data);
    },

    loadMine,
    open,

    accept: async (memberId) => {
      patch({ busy: true, error: null });
      const r = await person.current.accept(memberId);
      if (r.error || !r.data) return patch({ busy: false, error: r.error });
      await open(r.data.entityId);
    },

    decline: async (memberId) => {
      patch({ busy: true, error: null });
      const r = await person.current.decline(memberId);
      if (r.error) return patch({ busy: false, error: r.error });
      await loadMine();
    },

    backToList,
    go: (section) => patch({ section, error: null }),
    refresh,

    signOut: () => {
      // 2026-12-02 — and at sign-out: on a desk an office shares, the next person does not hear the last one's.
      void leaveDevice(createNotificationsApi(partner.current.client.sbg));
      clearSessions();
      signedOutHere();
      person.current = createPersonClient();
      partner.current = createPartnerClient();
      setPartnerOpen(false);
      const remembered = readPhone();
      setState({ ...INITIAL, phase: 'signin', step: remembered ? 'login' : 'phone', phone: remembered ?? '', phoneKnown: Boolean(remembered) });
    },

    closeLook: () => {
      endLook();
      window.close();
    },
    signInInstead: () => {
      leaveLook();
      toSignIn();
    },

    partnerClient: () => (partnerOpen ? partner.current : null),
    connectMollie,
    disconnectMollie,
  };

  // 2026-12-31 — a box that says "Please sign in again." goes there with one tap (shared/signInAgain.ts). Our staff's look only ends.
  useSignInAgain(state.phase === 'ready' || state.phase === 'choose', () => void (looksHere() ? endLook() : partnerOpen ? backToListRef.current() : toSignIn()));

  return { state, actions };
}
