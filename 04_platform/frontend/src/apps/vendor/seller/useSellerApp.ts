import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { isSignInRequired, signInEnded, type SbgError, type SbgClient } from '../../../lib/sbg';
import { useSignInAgain } from '../../../shared/signInAgain';
import type { NotificationsApi } from '../../../lib/sbg/personas/notifications';
import { rememberWay, type CodeWay } from '../../../shared/account/CodeWays';
import { carriedEntry, takeCarryFromAddress } from '../../../shared/account/carry';
import { numberOf, type ComputerSignedIn } from '../../../shared/account/computers';
import { offerPasskeyAfterCode } from '../../../shared/account/PasskeyOffer';
import { isNewDevice, saveDeviceKey } from '../../../shared/account/pin';
import { isPinReset } from '../../../shared/account/recovery';
import { takeStoreSignIn } from '../../../shared/account/storeSignIn';
import type { Agreement } from '../../../shared/documents/documents';
import { forgetForms, formsHere, useKeptForm } from '../../../shared/keptForm';
import { onLaunch } from '../../../shared/launch';
import { downscaleImage } from '../../../shared/media';
import { leaveDevice } from '../../../shared/push';
import { pathDone } from '../../../shared/steps';
import { uploadFailureSentence } from '../../../shared/ui/ErrorNote';
import type { Uploaded } from '../../../shared/upload';
import { fetchPlace, vendorConfig } from '../api';
import type { NetworkPoint, PlaceFound } from '../types';
import {
  createSellerClient,
  enroll,
  forgetSeller,
  openStore,
  pinLogin,
  purgeSellerTokens,
  readSeller,
  readSellerPhone,
  rememberSeller,
  requestOtp,
  signedOutSeller,
  verifyOtp,
  type PersonAuth,
  type SaleLinkView,
  type SaleOrderView,
  type SellerClient,
  type SellerSales,
  type SellerView,
} from './api';
import { blankDraft, linkInput, type LinkDraft } from './logic';

export type SellerStep = 'login' | 'phone' | 'code' | 'pin' | 'email';
export type SellerScreen = 'orders' | 'sell' | 'store';

/** How often the orders are read again while the app is on the screen: more often while somebody stands at a counter. */
const EVERY_MS = 60_000;
const EVERY_AT_COUNTER_MS = 15_000;

export interface SellerState {
  phase: 'boot' | 'signin' | 'ready';
  step: SellerStep;
  phone: string;
  /** The number was remembered from last time: only the PIN is asked for. */
  phoneKnown: boolean;
  pin: string;
  code: string;
  /** A sandbox echoes the code; shown so a demo can be run. Never set anywhere else. */
  devCode: string;
  codeSentAt?: number;
  codeVia?: CodeWay;
  email: string;
  emailCode: string;
  emailReset: boolean;
  agreement: Agreement | null;
  /** The PIN was right, and this number has no store that sells in a chat: the way to sign up is offered. */
  noStore: boolean;
  /** What is being done now: `signin`, `link`, `pay`, `id`, or the order acted on. */
  busy: string | null;
  error: SbgError | null;
  me: SellerView | null;
  sales: SellerSales | null;
  points: NetworkPoint[];
  /** The last read failed: what is on the screen is from before it, and that is said. */
  stale: boolean;
  screen: SellerScreen;
  /** The order open in the slide-up. */
  order: string | null;
  /** What selling needs, open on "My store": where buyers pay, or the photo of their ID. */
  needs: 'pay' | 'id' | null;
  draft: LinkDraft;
  /** The link just made: shown in place of the form, ready to be sent. */
  made: SaleLinkView | null;
}

const INITIAL: SellerState = {
  phase: 'boot',
  step: 'login',
  phone: '',
  phoneKnown: false,
  pin: '',
  code: '',
  devCode: '',
  email: '',
  emailCode: '',
  emailReset: false,
  agreement: null,
  noStore: false,
  busy: null,
  error: null,
  me: null,
  sales: null,
  points: [],
  stale: false,
  screen: 'orders',
  order: null,
  needs: null,
  draft: blankDraft(),
  made: null,
};

export interface SellerActions {
  set: (patch: Partial<Pick<SellerState, 'phone' | 'pin' | 'code' | 'email' | 'emailCode' | 'agreement'>>) => void;
  setStep: (step: SellerStep) => void;
  forgetPhone: () => void;
  submitLogin: (unlock?: string) => Promise<void>;
  requestCode: (via?: CodeWay) => Promise<void>;
  truecallerConfirmed: () => void;
  submitCode: () => Promise<void>;
  submitPin: () => Promise<void>;
  /** 2026-12-31 — connected from their phone: this computer is in, and remembered where they said it is theirs. */
  computerConnected: (c: ComputerSignedIn) => Promise<void>;
  signOut: () => void;
  go: (screen: SellerScreen) => void;
  openOrder: (orderId: string | null) => void;
  /** Opens what selling needs where it is done, from any page, in one tap; null closes it. */
  openNeeds: (what: 'pay' | 'id' | null) => void;
  refresh: () => Promise<void>;
  clearError: () => void;
  draft: (patch: Partial<LinkDraft>) => void;
  makeLink: () => Promise<void>;
  anotherLink: () => void;
  closeLink: (linkId: string) => Promise<boolean>;
  linkOnPage: (linkId: string, onPage: boolean) => Promise<boolean>;
  money: (orderId: string, here: boolean) => Promise<boolean>;
  cancel: (orderId: string) => Promise<boolean>;
  back: (orderId: string, way: 'home' | 'here') => Promise<boolean>;
  setPayWay: (body: { payTo?: string; code?: string; pin?: string }) => Promise<boolean>;
  uploadGoods: (file: File) => Promise<Uploaded>;
  uploadId: (file: File) => Promise<Uploaded>;
  sendId: (photoRef: string, name?: string) => Promise<boolean>;
  findPlace: (q: string) => Promise<PlaceFound | null>;
  photo: (mediaId: string) => Promise<{ data: Blob | null; error: unknown }>;
}

/** 2026-12-30 — the Store app of somebody who sells in a chat: their sign-in, their links, their orders. */
export function useSellerApp(make: (did: string) => SellerClient = createSellerClient): { state: SellerState; actions: SellerActions; sbg: SbgClient | null; notifications: NotificationsApi | null; draftBack: boolean } {
  const [state, setState] = useState<SellerState>(INITIAL);
  const stateRef = useRef(state);
  stateRef.current = state;
  const [client, setClient] = useState<SellerClient | null>(null);
  const clientRef = useRef(client);
  clientRef.current = client;
  const patch = (p: Partial<SellerState>) => setState((s) => ({ ...s, ...p }));

  const toSignIn = (error: SbgError | null = null) => {
    const phone = readSellerPhone() ?? '';
    setClient(null);
    setState({ ...INITIAL, phase: 'signin', step: 'login', phone, phoneKnown: Boolean(phone), error });
  };
  // 2026-12-31 — a box that says "Please sign in again." goes there with one tap (shared/signInAgain.ts).
  useSignInAgain(state.phase === 'ready', () => toSignIn(signInEnded()));

  /** Everything a seller's screens read. A failed read keeps what is on the screen, and says so. */
  const read = async (at: SellerClient): Promise<'in' | 'out' | 'kept'> => {
    const [me, sales] = await Promise.all([at.api.me(), at.api.sales()]);
    const refused = me.error ?? sales.error;
    if (refused && (isSignInRequired(refused) || refused.status === 401)) return 'out';
    if (me.error || !me.data) {
      patch({ stale: true });
      return 'kept';
    }
    setState((s) => ({
      ...s,
      phase: 'ready',
      busy: s.busy === 'signin' ? null : s.busy,
      me: me.data,
      sales: sales.data ?? s.sales,
      stale: Boolean(sales.error),
      draft: s.draft.dropOffDid || !me.data!.dropOffDid ? s.draft : { ...s.draft, dropOffDid: me.data!.dropOffDid! },
    }));
    return 'in';
  };

  const refresh = useCallback(async () => {
    const at = clientRef.current;
    if (!at || stateRef.current.phase !== 'ready') return;
    const how = await read(at);
    if (how === 'out' && clientRef.current === at) toSignIn();
  }, []);

  const points = async (at: SellerClient) => {
    const r = await at.api.points();
    if (r.data) patch({ points: r.data });
  };

  // Coming back: a session still open in this tab first (one that has ended cannot be read with), then the sign-in, the number filled in.
  useEffect(() => {
    const carried = takeCarryFromAddress(vendorConfig());
    void carried?.then((r) => {
      if (!r.data || stateRef.current.phase !== 'signin') return;
      const entry = carriedEntry(r.data);
      patch({ phone: entry.phone, phoneKnown: entry.start === 'signin' });
    });
    void (async () => {
      const left = takeStoreSignIn('seller');
      if (left) {
        toSignIn();
        return computerConnected(left);
      }
      const did = readSeller();
      if (!did) return toSignIn();
      const at = make(did);
      setClient(at);
      clientRef.current = at;
      const how = await read(at);
      if (how === 'out') return toSignIn();
      // No signal as the app opens: the sign-in stays, and the reading goes on by itself.
      if (how === 'kept') patch({ phase: 'ready', stale: true });
      void points(at);
    })();
  }, []);

  /** A person's sign-in came back: their store is opened with it, or they are told there is none yet. */
  const enter = async (auth: PersonAuth, phone: string) => {
    const store = await openStore(auth.token.access_token);
    if (store.error || !store.data) {
      const none = store.error?.code === 'ROLE_NOT_HELD';
      return patch({ busy: null, pin: '', step: 'login', noStore: none, error: none ? null : store.error });
    }
    await openAs(store.data.entityDid, store.data.token, phone);
  };

  /** Their store's own sign-in, from their PIN or from their phone's yes on a computer. */
  const openAs = async (did: string, token: { access_token: string; expires_in?: number }, phone: string) => {
    purgeSellerTokens(did);
    const at = make(did);
    await at.client.seed({ access_token: token.access_token, expires_in: token.expires_in ?? 3600 });
    const me = await at.api.me();
    if (me.error || !me.data) return patch({ busy: null, pin: '', step: 'login', error: me.error });
    pathDone('sign-in');
    rememberSeller(did, phone, me.data.vendorId);
    setClient(at);
    clientRef.current = at;
    patch({ pin: '', code: '', devCode: '', emailCode: '', error: null, noStore: false });
    await read(at);
    void points(at);
  };

  const computerConnected = async (c: ComputerSignedIn) => {
    const { did, token } = c.signIn as { did?: string; token?: { access_token: string; expires_in?: number } };
    if (!did || !token) return;
    if (c.who) saveDeviceKey(c.who, c.device);
    patch({ busy: 'signin', error: null, noStore: false });
    // The number to fill in next time, only on a computer that is theirs.
    await openAs(did, token, c.device ? numberOf(c.who) : '');
  };

  /* -------------------------------------------------------------------- kept up to date -- */

  const atCounter = Boolean(state.sales?.orders.some((o) => o.state === 'said_paid' || o.state === 'not_seen' || (o.state === 'at_shop' && !o.uncollected)));
  useEffect(() => {
    if (state.phase !== 'ready' || typeof window === 'undefined') return;
    const look = () => {
      if (globalThis.document?.visibilityState === 'hidden') return;
      if (stateRef.current.busy) return;
      void refresh();
    };
    const timer = setInterval(look, atCounter ? EVERY_AT_COUNTER_MS : EVERY_MS);
    window.addEventListener('online', look);
    globalThis.document?.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', look);
      globalThis.document?.removeEventListener('visibilitychange', look);
    };
  }, [state.phase, atCounter, refresh]);

  // A notice about an order opens it in one tap (`/?go=orders&order=SO-…`), once somebody is signed in to read it.
  useEffect(() => {
    if (state.phase !== 'ready') return;
    return onLaunch('order', (order) => {
      patch({ screen: 'orders', order });
      void refresh();
    });
  }, [state.phase, refresh]);

  /* ------------------------------------------------------------------- the form kept -- */

  const owner = state.me?.vendorId;
  const forms = useMemo(() => formsHere('seller', owner), [owner]);
  const blank = useMemo(() => blankDraft(state.me?.dropOffDid), [state.me?.dropOffDid]);
  // The tick on forbidden goods is a word given at the moment it is sent, never one kept from yesterday.
  const keptDraft = useKeptForm<LinkDraft>({ store: forms, kind: 'link', form: state.draft, blank, put: (draft) => patch({ draft }), live: state.phase === 'ready', leave: ['nothingForbidden'] });

  /* ---------------------------------------------------------------------------- acts -- */

  /** One act on the server, its answer put in the lists at once; what it refuses is said where it was asked. */
  const act = async <T,>(name: string, call: (at: SellerClient) => Promise<{ data: T | null; error: SbgError | null }>, put: (s: SellerState, data: T) => Partial<SellerState>): Promise<boolean> => {
    const at = clientRef.current;
    if (!at || stateRef.current.busy) return false;
    patch({ busy: name, error: null });
    const r = await call(at);
    if (r.error || !r.data) {
      patch({ busy: null, error: r.error });
      if (r.error && (isSignInRequired(r.error) || r.error.status === 401)) toSignIn();
      // Something changed meanwhile (the buyer paid, the shop took it in): the order is read again as it stands.
      else if (r.error?.code === 'INVALID_STATE') void refresh();
      return false;
    }
    setState((s) => ({ ...s, busy: null, error: null, ...put(s, r.data as T) }));
    return true;
  };
  const withOrder = (s: SellerState, o: SaleOrderView): Partial<SellerState> => (s.sales ? { sales: { ...s.sales, orders: s.sales.orders.map((x) => (x.orderId === o.orderId ? o : x)) } } : {});

  const withLink = (s: SellerState, link: SaleLinkView): Partial<SellerState> => (s.sales ? { sales: { ...s.sales, links: s.sales.links.map((l) => (l.linkId === link.linkId ? link : l)) } } : {});

  const send = async (kind: 'goods' | 'kyc_id', file: File): Promise<Uploaded> => {
    const at = clientRef.current;
    try {
      const { dataUrl, thumbDataUrl } = await downscaleImage(file);
      const r = await at!.api.uploadMedia(kind, dataUrl, thumbDataUrl);
      if (r.error || !r.data?.mediaId) return { failed: uploadFailureSentence(r.error, 'photo') };
      return r.data.mediaId;
    } catch (e) {
      return { failed: uploadFailureSentence(e, 'photo') };
    }
  };

  const actions: SellerActions = {
    set: (p) => patch({ ...p, error: null, noStore: false }),
    setStep: (step) => patch({ step, error: null, noStore: false, pin: '', code: '' }),
    forgetPhone: () => {
      forgetSeller();
      patch({ phone: '', phoneKnown: false, pin: '', error: null, noStore: false });
    },

    submitLogin: async (unlock) => {
      const s = stateRef.current;
      const phone = s.phone.trim();
      patch({ busy: 'signin', error: null, noStore: false });
      const r = await pinLogin(phone, unlock ?? s.pin);
      // A device that is new is not a wrong PIN: the PIN stays typed, for when the code has confirmed the device.
      if (r.error || !r.data) return patch({ busy: null, error: r.error, ...(isNewDevice(r.error) ? {} : { pin: '' }) });
      await enter(r.data, phone);
    },
    requestCode: async (via) => {
      const s = stateRef.current;
      patch({ busy: 'signin', error: null });
      const r = await requestOtp(s.phone.trim(), via);
      if (r.error) return patch({ busy: null, error: r.error });
      if (via) rememberWay(via);
      patch({ busy: null, step: 'code', code: '', devCode: r.data?.code ?? '', codeSentAt: Date.now(), codeVia: via ?? 'sms' });
    },
    truecallerConfirmed: () => patch({ busy: null, error: null, step: 'pin', pin: '', code: '' }),
    submitCode: async () => {
      const s = stateRef.current;
      patch({ busy: 'signin', error: null });
      const r = await verifyOtp(s.phone.trim(), s.code);
      if (r.error) return patch({ busy: null, error: r.error, code: '' });
      patch({ busy: null, step: 'pin', pin: '' });
    },
    /** The PIN replaced — with the recovery email where the server asks for it, the same rule as every other door. */
    submitPin: async () => {
      const s = stateRef.current;
      const phone = s.phone.trim();
      patch({ busy: 'signin', error: null });
      const r = await enroll(phone, s.pin, s.step === 'email' ? { email: s.email.trim(), code: s.emailCode } : undefined, s.agreement);
      if (r.error || !r.data) {
        const field = (r.error?.params as { field?: string } | undefined)?.field;
        if (s.step === 'pin' && field === 'email') return patch({ busy: null, step: 'email', error: null, emailReset: isPinReset(r.error) });
        return patch({ busy: null, error: r.error });
      }
      offerPasskeyAfterCode(s.pin);
      await enter(r.data, phone);
    },

    computerConnected,
    signOut: () => {
      const at = clientRef.current;
      if (at) void leaveDevice(at.notifications);
      purgeSellerTokens(null);
      forgetForms('seller');
      signedOutSeller();
      clientRef.current = null;
      toSignIn();
    },

    go: (screen) => {
      // A notice names the page and the order on it, and the page may come last: going to the orders closes no order.
      patch({ screen, error: null, needs: null, ...(screen === 'orders' ? {} : { order: null }) });
      // The orders are read again on the way to them: what changed while a link was made is there at once.
      if (screen === 'orders') void refresh();
    },
    openOrder: (order) => patch({ order, error: null }),
    openNeeds: (needs) => patch({ needs, error: null, order: null, ...(needs ? { screen: 'store' as const } : {}) }),
    refresh,
    clearError: () => patch({ error: null }),

    draft: (p) => setState((s) => ({ ...s, error: null, draft: { ...s.draft, ...p } })),
    makeLink: async () => {
      const body = linkInput(stateRef.current.draft);
      const ok = await act('link', (at) => at.api.makeLink(body), (s, link) => ({ made: link, sales: { links: [link, ...(s.sales?.links ?? [])], orders: s.sales?.orders ?? [] }, me: s.me ? { ...s.me, dropOffDid: link.dropOffDid } : s.me, draft: blankDraft(link.dropOffDid) }));
      if (ok) keptDraft.done();
    },
    anotherLink: () => patch({ made: null, error: null }),
    closeLink: (linkId) => act(linkId, (at) => at.api.closeLink(linkId), withLink),
    linkOnPage: (linkId, onPage) => act(linkId, (at) => at.api.linkOnPage(linkId, onPage), withLink),
    money: (id, here) => act(id, (at) => at.api.money(id, here), withOrder),
    cancel: (id) => act(id, (at) => at.api.cancel(id), withOrder),
    back: (id, way) => act(id, (at) => at.api.back(id, way), withOrder),
    setPayWay: (body) => act('pay', (at) => at.api.setPayWay(body), (_s, me) => ({ me })),
    uploadGoods: (file) => send('goods', file),
    uploadId: (file) => send('kyc_id', file),
    sendId: (photoRef, name) => act('id', (at) => at.api.sendIdPhoto(photoRef, name), (_s, me) => ({ me })),
    findPlace: async (q) => {
      const country = stateRef.current.me?.country;
      const r = await fetchPlace(q, country ? [country] : []);
      return r.data ?? null;
    },
    photo: async (mediaId) => {
      const at = clientRef.current;
      if (!at) return { data: null, error: true };
      const r = await at.api.mediaBlob(mediaId);
      return { data: r.data, error: r.error };
    },
  };

  return { state, actions, sbg: client?.client.sbg ?? null, notifications: client?.notifications ?? null, draftBack: keptDraft.back };
}
