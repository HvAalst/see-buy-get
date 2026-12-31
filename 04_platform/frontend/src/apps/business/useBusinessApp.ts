import { pathDone } from '../../shared/steps';
import { useSignInAgain } from '../../shared/signInAgain';
import { visitBegan, visitFinished } from '../../shared/visits';
import { offerPasskeyAfterCode } from '../../shared/account/PasskeyOffer';
import { captureInvite } from '../../shared/invite';
import { rememberWay, type CodeWay } from '../../shared/account/CodeWays';
import { carriedEntry, takeCarryFromAddress, type Carried } from '../../shared/account/carry';
import { businessConfig } from './api';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { Agreement, MyAgreement } from '../../shared/documents/documents';
import type { Result, SbgError } from '../../lib/sbg';
import { isNewDevice, saveDeviceKey } from '../../shared/account/pin';
import { numberOf, type ComputerSignedIn } from '../../shared/account/computers';
import { isPinReset } from '../../shared/account/recovery';
import {
  clearBusinessSession,
  clearSessions,
  createBusinessClient,
  createPersonClient,
  enroll,
  forgetPerson,
  pinLogin,
  readLast,
  readPhone,
  rememberLast,
  rememberPerson,
  signedOutHere,
  requestOtp,
  verifyOtp,
  type BusinessClient,
  type BusinessView,
  type Membership,
  type NewBusiness,
  type PersonAuth,
  type PersonClient,
} from './api';
import { openOnArrival, sectionsFor, type Section } from './logic';
import { forgetPhoneLoads } from './loadDraft';
import { forgetForms } from '../../shared/keptForm';
import { leaveDevice } from '../../shared/push';

/**
 * `login` phone + PIN · `phone` → `code` → `pin` (→ `email` the first time a PIN is chosen): a new device, a new
 * person, or a forgotten PIN — the code to the phone is what proves it is theirs.
 */
export type SignInStep = 'login' | 'phone' | 'code' | 'pin' | 'email';

export interface BusinessState {
  phase: 'boot' | 'signin' | 'choose' | 'ready';
  step: SignInStep;
  phone: string;
  /** The number was remembered from last time, so only the PIN is asked for. */
  phoneKnown: boolean;
  pin: string;
  code: string;
  /** A sandbox echoes the phone code; shown so a demo can be run. Never set anywhere else. */
  devCode: string;
  /** 2026-11-16 — when the code was sent and how: another way is offered a minute later (the plan's D2 to D4). */
  codeSentAt?: number;
  codeVia?: CodeWay;
  email: string;
  emailCode: string;
  /** The versions of the terms of use, the data notice and the cookie statement agreed to when the PIN is chosen (2026-10-25). */
  agreement: Agreement | null;
  /** The email step is "confirm it is you" (a PIN replaced on a new device), not "an email for getting back in" (a first PIN). */
  emailReset: boolean;
  busy: boolean;
  error: SbgError | null;
  memberships: Membership[] | null;
  business: BusinessView | null;
  /**
   * A business just signed up HERE, its sign-up still on screen (2026-11-02): it exists and works, and the wizard goes on
   * to its papers and the ask for the check before its start screen opens.
   */
  settingUp: boolean;
  section: Section;
  /** One line of good news after an act — "Selam is invited". Cleared on the next move. */
  note: string | null;
}

const INITIAL: BusinessState = {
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
  business: null,
  settingUp: false,
  section: 'home',
  note: null,
};

export interface BusinessActions {
  set: (patch: Partial<Pick<BusinessState, 'phone' | 'pin' | 'code' | 'email' | 'emailCode' | 'agreement'>>) => void;
  setStep: (step: SignInStep) => void;
  forgetPhone: () => void;
  /** `unlock` (2026-11-02): a ticket a fingerprint or face on this device was just checked for, sent in the PIN's place. */
  submitLogin: (unlock?: string) => Promise<void>;
  /** 2026-12-26 — connected from the phone (shared/account/ComputerSignIn.tsx): the same person, and the business their phone had open. */
  computerConnected: (c: ComputerSignedIn) => Promise<void>;
  requestCode: (via?: CodeWay) => Promise<void>;
  /** 2026-11-17 — the number confirmed by Truecaller instead of a code: on to the PIN. */
  truecallerConfirmed: () => void;
  submitCode: () => Promise<void>;
  submitPin: () => Promise<void>;
  loadMine: () => Promise<void>;
  open: (entityId: string) => Promise<void>;
  accept: (memberId: string) => Promise<void>;
  decline: (memberId: string) => Promise<void>;
  /** Sign up a business. It is open from then on, and its sign-up stays on screen (`settingUp`) for its papers and the ask. */
  create: (form: NewBusiness) => Promise<SbgError | null>;
  /** The sign-up is over: the business's start screen. */
  finishSetup: () => void;
  /** Where the person stands with what `country` asks them to agree to: read before a business is set up there. */
  readAgreement: (country: string) => Promise<Result<MyAgreement>>;
  backToList: () => Promise<void>;
  go: (section: Section) => void;
  /** Read the business again — after anything that changes what it says about itself or where its check stands. */
  reloadBusiness: () => Promise<void>;
  /** Put a changed business in place without another read (the server answered with it). */
  setBusiness: (business: BusinessView) => void;
  say: (note: string | null) => void;
  signOut: () => void;
  /** The session acting as the business, for screens that make their own reads. Null before one is open. */
  businessClient: () => BusinessClient | null;
}

export function useBusinessApp(): { state: BusinessState; actions: BusinessActions } {
  const [state, setState] = useState<BusinessState>(INITIAL);
  const stateRef = useRef(state);
  stateRef.current = state;
  // Built once and REPLACED on sign-out: a seeded client keeps its token in memory as well as in storage.
  const person = useRef<PersonClient>(createPersonClient());
  const biz = useRef<BusinessClient>(createBusinessClient());
  const [businessOpen, setBusinessOpen] = useState(false);

  const patch = (p: Partial<BusinessState>) => setState((s) => ({ ...s, ...p }));

  // 2026-11-04 — opened from another app of theirs: what it carried (shared/account/carry.ts), once taken.
  const carriedRef = useRef<Carried | null>(null);
  const fromCarried = (c: Carried): Partial<BusinessState> => {
    const entry = carriedEntry(c);
    // A number that opens with a PIN signs in with it; a checked one without chooses one; else the number is asked.
    return { phase: 'signin', step: entry.start === 'signin' ? 'login' : entry.start === 'choose' ? 'pin' : 'phone', phone: entry.phone, phoneKnown: entry.start === 'signin', ...(entry.email ? { email: entry.email } : {}), busy: false };
  };
  const toSignIn = () => {
    if (carriedRef.current) return patch(fromCarried(carriedRef.current));
    const remembered = readPhone();
    patch({ phase: 'signin', step: remembered ? 'login' : 'phone', phone: remembered ?? '', phoneKnown: Boolean(remembered), busy: false });
  };

  const enterBusiness = useCallback((business: BusinessView) => {
    rememberLast(business.entityId);
    setBusinessOpen(true);
    setState((s) => ({
      ...s,
      phase: 'ready',
      business,
      busy: false,
      error: null,
      // Keep the section across a reload of the same business; a different business starts at the top.
      section: s.business?.entityId === business.entityId && sectionsFor(business.activities, Boolean(business.clearsIn?.length), business.appointedOn ?? []).includes(s.section) ? s.section : 'home',
    }));
  }, []);

  const open = useCallback(
    async (entityId: string) => {
      patch({ busy: true, error: null, note: null });
      const r = await person.current.open(entityId);
      if (r.error || !r.data) return patch({ busy: false, error: r.error });
      await biz.current.client.seed({ access_token: r.data.token.access_token, expires_in: r.data.token.expires_in ?? 3600 });
      enterBusiness(r.data.business);
    },
    [enterBusiness],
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

  /** A person's token came back: keep it, remember who signed in here, then find their businesses. */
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

  // Coming back: an open business first, then the person's list, then the door.
  useEffect(() => {
    forgetPhoneLoads();
    // 2026-12-01 — an invitation that opens here (/business/?invite=…): its token is kept, as the front page keeps one.
    captureInvite();
    const carried = takeCarryFromAddress(businessConfig());
    void carried?.then((r) => {
      if (!r.data) return;
      carriedRef.current = r.data;
      const c = r.data;
      setState((s) => (s.phase === 'signin' ? { ...s, ...fromCarried(c) } : s));
    });
    void (async () => {
      const me = await biz.current.me();
      if (!me.error && me.data) return enterBusiness(me.data);
      const mine = await person.current.mine();
      if (!mine.error && mine.data) {
        const pick = openOnArrival(mine.data.items, readLast());
        if (pick) return open(pick);
        return patch({ phase: 'choose', memberships: mine.data.items });
      }
      toSignIn();
    })();
  }, []);

  const actions: BusinessActions = {
    set: (p) => patch({ ...p, error: null }),
    setStep: (step) => patch({ step, error: null, pin: '', code: '' }),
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
      visitBegan('business');
      patch({ busy: false, step: 'code', code: '', devCode: r.data?.code ?? '', codeSentAt: Date.now(), codeVia: via ?? 'sms' });
    },

    truecallerConfirmed: () => {
      visitBegan('business');
      patch({ busy: false, error: null, step: 'pin', pin: '', code: '' });
    },

    submitCode: async () => {
      const s = stateRef.current;
      patch({ busy: true, error: null });
      const r = await verifyOtp(s.phone.trim(), s.code);
      if (r.error) return patch({ busy: false, error: r.error, code: '' });
      patch({ busy: false, step: 'pin', pin: '' });
    },

    /**
     * Choose the PIN. The first time, the server says a recovery email has to stand behind it — the same rule as every
     * other door — and the email step asks for one, then this sends all three together.
     */
    submitPin: async () => {
      const s = stateRef.current;
      patch({ busy: true, error: null });
      const withEmail = s.step === 'email' ? { email: s.email.trim(), code: s.emailCode } : undefined;
      const r = await enroll(s.phone.trim(), s.pin, withEmail, s.agreement);
      if (r.error || !r.data) {
        const field = (r.error?.params as { field?: string } | undefined)?.field;
        // A first PIN wants a recovery address; a PIN replaced on a device it never worked on wants the one on the account.
        if (s.step === 'pin' && field === 'email') return patch({ busy: false, step: 'email', error: null, emailReset: isPinReset(r.error) });
        return patch({ busy: false, error: r.error });
      }
      // 2026-11-16 — a sign-in that took a code: the fingerprint may be offered once, with the PIN just chosen (the plan's D5).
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

    create: async (form) => {
      patch({ busy: true, error: null });
      const r = await person.current.create(form);
      if (r.error || !r.data) {
        patch({ busy: false });
        return r.error;
      }
      await biz.current.client.seed({ access_token: r.data.token.access_token, expires_in: r.data.token.expires_in ?? 3600 });
      pathDone('set-up-business');
      visitFinished('business');
      // Open, and its sign-up goes on: the papers and the ask come next, before the start screen (2026-11-02).
      patch({ settingUp: true });
      enterBusiness(r.data.business);
      return null;
    },

    finishSetup: () => patch({ settingUp: false, section: 'home', note: null, error: null }),

    readAgreement: (country) => person.current.myAgreement(country),

    backToList: async () => {
      // 2026-12-02 — this phone is taken off the business being left: its notices are for whoever has it open.
      if (businessOpen) void leaveDevice(biz.current.notifications);
      clearBusinessSession();
      rememberLast(null);
      biz.current = createBusinessClient();
      setBusinessOpen(false);
      patch({ business: null, settingUp: false, phase: 'boot', note: null, section: 'home' });
      await loadMine();
    },

    go: (section) => patch({ section, note: null, error: null }),

    reloadBusiness: async () => {
      const r = await biz.current.me();
      if (r.error?.status === 401 || r.error?.status === 403) {
        // Taken out of the business, or the session ended: back to the list, which says what is left.
        await actions.backToList();
        return;
      }
      if (r.data) enterBusiness(r.data);
    },

    setBusiness: (business) => setState((s) => ({ ...s, business })),
    say: (note) => patch({ note }),

    signOut: () => {
      // 2026-12-02 — and off it at sign-out: on a desk an office shares, the next person does not hear the last one's.
      if (businessOpen) void leaveDevice(biz.current.notifications);
      clearSessions();
      signedOutHere();
      forgetForms('business');
      person.current = createPersonClient();
      biz.current = createBusinessClient();
      setBusinessOpen(false);
      const remembered = readPhone();
      setState({ ...INITIAL, phase: 'signin', step: remembered ? 'login' : 'phone', phone: remembered ?? '', phoneKnown: Boolean(remembered) });
    },

    businessClient: () => (businessOpen ? biz.current : null),
  };

  // 2026-12-31 — a box that says "Please sign in again." goes there with one tap (shared/signInAgain.ts): into the business again where the
  // person's own sign-in still stands, and to their PIN where it does not.
  useSignInAgain(state.phase === 'ready' || state.phase === 'choose', () => void (businessOpen ? actions.backToList() : toSignIn()));

  return { state, actions };
}
