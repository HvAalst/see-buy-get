import type { CodeWay } from '../../shared/account/CodeWays';
import { publicRequest, type Result, type SbgConfig } from '../../lib/sbg';
import type { Agreement } from '../../shared/documents/documents';
import { readDeviceKey, saveDeviceKey } from '../../shared/account/pin';
import { allShopDeviceKeys } from '../../shared/account/shopDevice';
import type { Screen } from './useAgentApp';

/*
 * THE PEOPLE AT THE COUNTER, signing in (backend shop-staff.types.ts; the user, 2026-10-18: "own phone + PIN"). A person
 * signs in on the shop's phone as themselves — their number and their PIN, the same as in any SeeBuyGet app — sees the
 * shops that added them, says yes, and opens a session at one: a sign-in that acts as the shop under their name. The
 * owner's doors (money, prices, hours, people, the shop's account) refuse it on the server; the screens here leave them
 * out, so nobody is shown a button that can only be refused.
 */

/** A person, signed in as themselves (`POST /identity/login` or `/identity/enroll`). */
export interface PersonSignIn {
  personId: string;
  token: { access_token: string; expires_in?: number };
}

/** A shop that added this person: still to say yes to, or theirs to work. */
export interface CounterPlace {
  memberId: string;
  shopDid: string;
  shopName: string;
  name: string;
  state: 'invited' | 'working';
  invitedAt: string;
  /** A hub's floor rather than a shop's counter (the ISO 28000 check: "a hub's own people by name"). */
  kind?: 'hub';
}

/** A session at one shop's counter, under this person's name. */
export interface StaffSession {
  shopDid: string;
  shopName: string;
  name: string;
  /** Their place at this counter: what their acts are kept under, and what taking them out ends. */
  memberId: string;
  /** 2026-12-08 — on a hub's floor: their role there (hub plan part 7). The server asks it again at every door. */
  role?: HubRole;
  token: { access_token: string; expires_in?: number };
}

/** 2026-12-08 — a hub person's role (hub plan part 7, D6): a supervisor beside the clerks; absent, a clerk. */
export type HubRole = 'supervisor' | 'clerk';

/** Who is at the counter on this phone, for as long as their session lasts (the tab's, like the token). */
export interface StaffAtCounter {
  shopDid: string;
  shopName: string;
  name: string;
  memberId: string;
  /** 2026-12-08 — on a hub's floor: their role when they signed in, for which screens they are shown. */
  role?: HubRole;
}

/** The doors before anybody is signed in: a PIN, or a first one chosen once the code to the phone is checked. */
export function staffDoors(config: SbgConfig) {
  return {
    login: (phone: string, pin: string): Promise<Result<PersonSignIn>> => publicRequest<PersonSignIn>(config, '/v1/sbg/identity/login', { body: { phone: phone.trim(), pin, device: readDeviceKey(phone) } }),
    codeTo: (phone: string, via?: CodeWay) => publicRequest<{ sent: boolean; code?: string; via?: CodeWay }>(config, '/v1/sbg/auth/phone/request', { body: { phone: phone.trim(), ...(via ? { via } : {}) } }),
    checkCode: (phone: string, code: string) => publicRequest<{ verified: boolean }>(config, '/v1/sbg/auth/phone/verify', { body: { phone: phone.trim(), code } }),
    /** A first PIN wants a recovery email behind it: the server asks, and the address and its code come on a second try. */
    choosePin: async (phone: string, pin: string, recovery?: { email: string; code: string }, agreement?: Agreement | null): Promise<Result<PersonSignIn>> => {
      const r = await publicRequest<PersonSignIn & { device?: string }>(config, '/v1/sbg/identity/enroll', {
        body: { phone: phone.trim(), pin, device: readDeviceKey(phone), ...(recovery ? { email: recovery.email.trim(), emailCode: recovery.code } : {}), ...(agreement ? { agreement } : {}) },
      });
      // The code was typed on this phone: it is handed the key the PIN is asked with from now on.
      saveDeviceKey(phone, (r.data as { device?: string } | null)?.device);
      return r;
    },
  };
}

/**
 * WITH THE PERSON'S OWN SIGN-IN: the shops that added them, their yes or no, and a session at one. Their own token is
 * needed for a minute. It is held here and nowhere else — not stored, and not a signed-in client, which would start the
 * page's outbox loop under it and send the counter's queued acts with a sign-in that is not the shop's — and it is let
 * go once a session at a counter is open, because the counter's phone is the shop's and not theirs.
 */
export function counterPlaces(config: SbgConfig, signIn: PersonSignIn) {
  let bearer: string | null = signIn.token.access_token;
  const call = <T>(path: string, method: 'GET' | 'POST'): Promise<Result<T>> =>
    bearer ? publicRequest<T>(config, path, { method, bearer, ...(method === 'POST' ? { body: {} } : {}) }) : Promise.resolve(signedOut<T>());
  const get = <T>(path: string) => call<T>(path, 'GET');
  const post = <T>(path: string) => call<T>(path, 'POST');
  return {
    list: () => get<CounterPlace[]>('/v1/sbg/shop-invitations'),
    accept: (memberId: string) => post<CounterPlace>(`/v1/sbg/shop-invitations/${encodeURIComponent(memberId)}/accept`),
    decline: (memberId: string) => post<{ declined: true }>(`/v1/sbg/shop-invitations/${encodeURIComponent(memberId)}/decline`),
    open: async (shopDid: string, kind?: 'hub'): Promise<Result<StaffSession>> => {
      /*
       * 2026-11-02 (the owner: "a 1 person shop could use fingerprint to unlock as you said") — WHICH PHONE THIS IS: the keys
       * this browser holds for the shops' and hubs' own sign-ins. Where one is this place's own phone, the server notes it
       * as a phone colleagues use, and the place's fingerprint-or-face unlock goes from it.
       */
      const path = `/v1/sbg/${kind === 'hub' ? 'hubs' : 'shops'}/${encodeURIComponent(shopDid)}/staff-session`;
      const r: Result<StaffSession> = bearer ? await publicRequest<StaffSession>(config, path, { method: 'POST', bearer, body: { devices: allShopDeviceKeys() } }) : signedOut<StaffSession>();
      if (!r.error) forget();
      return r;
    },
    forget,
  };
  function forget(): void {
    bearer = null;
  }
}

export type CounterPlacesApi = ReturnType<typeof counterPlaces>;

function signedOut<T>(): Result<T> {
  return { data: null, error: { code: 'UNAUTHORIZED', status: 401, title: 'Please sign in again', detail: 'Sign in with your number and PIN.', retryable: false }, status: 401 };
}

/** The places worth showing: shops to work first, then invitations, each by name. */
export function placesInOrder(places: CounterPlace[]): CounterPlace[] {
  return [...places].sort((a, b) => (a.state === b.state ? a.shopName.localeCompare(b.shopName) : a.state === 'working' ? -1 : 1));
}

/**
 * Only the places of this app's kind — a shop's phone opens counters, a hub's opens floors — and, switching person on a shared
 * phone (2026-12-08, hub plan part 7), only the one place this phone is signed in to.
 */
export function placesHere(all: CounterPlace[], place: 'shop' | 'hub', onlyPlace?: string): CounterPlace[] {
  return placesInOrder(all.filter((p) => (place === 'hub' ? p.kind === 'hub' : p.kind !== 'hub') && (!onlyPlace || p.shopDid === onlyPlace)));
}

/** 2026-12-08 — switching person: where the next person already works this place, it opens at once; an invitation never does. */
export function switchStraightTo(listed: CounterPlace[], onlyPlace?: string): CounterPlace | undefined {
  return onlyPlace ? listed.find((p) => p.shopDid === onlyPlace && p.state === 'working') : undefined;
}

/* ------------------------------------------------------------------ who is at the counter on this phone -- */

const STAFF_KEY = 'glos-agent-staff';

/** The person working this shop's counter on this phone, if the session here is theirs — never another shop's. */
export function readStaff(shopDid: string | null, key: string = STAFF_KEY): StaffAtCounter | null {
  if (!shopDid) return null;
  try {
    const raw = globalThis.sessionStorage?.getItem(key);
    const v = raw ? (JSON.parse(raw) as Partial<StaffAtCounter>) : null;
    return v && v.shopDid === shopDid && typeof v.name === 'string' && typeof v.memberId === 'string'
      ? { shopDid, shopName: String(v.shopName ?? ''), name: v.name, memberId: v.memberId, ...(v.role === 'supervisor' || v.role === 'clerk' ? { role: v.role } : {}) }
      : null;
  } catch {
    return null;
  }
}

export function saveStaff(who: StaffAtCounter, key: string = STAFF_KEY): void {
  try {
    globalThis.sessionStorage?.setItem(key, JSON.stringify(who));
  } catch {
    /* storage unavailable — the screens show the owner's rows, and the server refuses them by name */
  }
}

export function clearStaff(key: string = STAFF_KEY): void {
  try {
    globalThis.sessionStorage?.removeItem(key);
  } catch {
    /* nothing kept */
  }
}

/**
 * THE OWNER'S SCREENS — money, prices, freight posted for the shop, the shelf's layout, the shop's books and papers.
 * One of the shop's people at the counter is shown the counter instead (the server refuses them these doors by name).
 */
const OWNER_SCREENS: ReadonlySet<Screen> = new Set<Screen>(['records', 'rates', 'freight', 'shelf']);

export function ownerOnlyScreen(screen: Screen): boolean {
  return OWNER_SCREENS.has(screen);
}
