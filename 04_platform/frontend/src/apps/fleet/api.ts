import { isEmailAddress, readDeviceKey } from '../../shared/account/pin';
import { relayUnlock, secretBody } from '../../shared/account/unlock';
import {
  createConversationsApi,
  createFleetApi,
  createNotificationsApi,
  type ConversationsApi,
  type NotificationsApi,
  createSeededClient,
  makeConfig,
  publicRequest,
  purgeTokens,
  tokenKeyFor,
  type MintedToken,
  type FleetApi,
  type Result,
  type SbgConfig,
} from '../../lib/sbg';
import { t } from '../../shared/i18n';
import { begunAt, type BegunStore } from '../../shared/begunForms';
import { practiceRun } from '../../shared/learn/practice-boot';
import type { ManagerView } from './types';

const APP_VERSION = '1.0.0';

/** sessionStorage namespace for fleet-manager bearer tokens — one key per DID. */
const TOKEN_PREFIX = 'sbg:fleet:';

export function fleetConfig(): SbgConfig {
  return makeConfig('fleet', APP_VERSION);
}

/**
 * Step one — WHICH FLEET. The code names a company and hands back nothing else.
 *
 * It used to be the whole sign-in, and the app then minted its own fleet_manager token for that DID.
 * One shared secret per company is a poor fit for a company running twenty managers across as many
 * depots: no record of who did what, no way to cut off one leaver without re-issuing to everybody, and
 * a code that is permanent access to anyone who ever saw it.
 */
export function managerLookup(code: string): Promise<Result<{ did: string; companyName: string; status: string }>> {
  return publicRequest(fleetConfig(), '/v1/sbg/fleet/managers/login', { body: { code } });
}

/**
 * Step two — WHICH PERSON, and the only step that returns a token.
 *
 * Every call here that carries a PIN carries `device` too: the key this phone or browser was handed when a code to the
 * number was typed on it. Without it the server does not look at the PIN (DEVICE_NOT_KNOWN), and the sign-in screen
 * sends the code (NewDeviceSheet).
 *
 * The server mints it, against a PIN checked by the identity spine that already counts wrong attempts
 * and locks out. The app no longer mints its own: a client that can mint its own access is a client
 * whose sign-in screen is decoration.
 */
export function managerSession(code: string, who: string, secret: string): Promise<Result<ManagerView & { token: MintedToken }>> {
  return publicRequest(fleetConfig(), '/v1/sbg/fleet/managers/session', { body: { code, ...signInBody(who, secret) } });
}

/**
 * WHO IS SIGNING IN, AND WHAT PROVES IT — two ways through the same door: a phone number with its PIN (`secretBody`: or, 2026-11-02, a
 * fingerprint-or-face unlock ticket in its place), or, since 2026-12-23, an email address with its password. A password goes as it was
 * typed; a space at its end is part of it.
 */
function signInBody(who: string, secret: string): Record<string, unknown> {
  const device = readDeviceKey(who);
  return isEmailAddress(who) ? { email: who, password: secret, device } : { phone: who, ...secretBody(secret.trim()), device };
}

/** One of the fleets a person manages, as they read it before signing in to it. */
export interface FleetChoice {
  did: string;
  companyName: string;
  status: string;
  /** 2026-12-30 — while it waits: papers it sends itself, sent back or still to come; and what its examples are in. */
  papers?: 'sent_back' | 'to_come';
  country?: string;
  currency?: string;
}

/** Forgot the fleet code: phone + PIN, or email + password, name the fleets this person manages. Mints nothing. */
export async function managerChoices(who: string, pin: string): Promise<Result<{ fleets: FleetChoice[] }>> {
  const r = await publicRequest<{ fleets: FleetChoice[]; unlock?: string }>(fleetConfig(), '/v1/sbg/fleet/managers/mine', { body: signInBody(who, pin) });
  // Opened by a fingerprint or face, this door spent the ticket and minted nothing: the fresh one it hands back is what
  // the sign-in to the chosen fleet sends, while the screen goes on holding the first where it would hold the PIN.
  relayUnlock(pin, r.data?.unlock);
  return r;
}

/** Sign in to a fleet CHOSEN from that list — what proves who they are, and the manager role, are checked again. */
export function managerSessionByFleet(did: string, who: string, secret: string): Promise<Result<ManagerView & { token: MintedToken }>> {
  return publicRequest(fleetConfig(), '/v1/sbg/fleet/managers/session', { body: { did, ...signInBody(who, secret) } });
}

/** Change your own PIN, proven with the current one. Other sessions end. */
export function changeManagerPin(phone: string, pin: string, newPin: string): Promise<Result<{ token: MintedToken }>> {
  return publicRequest(fleetConfig(), '/v1/sbg/identity/pin/change', { body: { phone, pin, newPin, device: readDeviceKey(phone) } });
}

export interface FleetClient {
  api: FleetApi;
  /** Seeded rather than self-minting — the server hands the token over on a real sign-in. */
  client: ReturnType<typeof createSeededClient>;
  /** CV3 — the conversations this fleet's drivers chose to share. Read-only. */
  conversations: ConversationsApi;
  /**
   * The fleet office's own notifications — its space sold, a claim to answer, its papers read. The server
   * had been addressing these to the fleet's DID for a long time; this app simply never asked for them.
   */
  notifications: NotificationsApi;
  /** 2026-12-26 — a driver, a vehicle or a run begun and not sent, kept by our server for whoever typed it (shared/begunForms.ts). None in a practice round. */
  begun: BegunStore | null;
}

export function createFleetClient(managerDid: string): FleetClient {
  const client = createSeededClient(fleetConfig(), tokenKeyFor(TOKEN_PREFIX, managerDid));
  return { api: createFleetApi(client.sbg), client, conversations: createConversationsApi(client.sbg), notifications: createNotificationsApi(client.sbg), begun: practiceRun() ? null : begunAt(client.sbg, 'fleet') };
}

export function purgeFleetTokens(keepDid: string | null): void {
  purgeTokens(TOKEN_PREFIX, keepDid);
}

/* ---------------------------------------------------------------- identity -- */

const DID_KEY = 'glos-fleet-did';
const COMPANY_KEY = 'glos-fleet-company';
/** 2026-12-31 — who last signed in here, by the number or the address they used: signing in again is one PIN (as the Business app does). */
const PHONE_KEY = 'glos-fleet-phone';
const EMAIL_KEY = 'glos-fleet-email';
/** …and the fleet they had open, for a manager of several whose sign-in ended. Gone once they sign out themselves: then they choose. */
const LAST_KEY = 'glos-fleet-last';

function get(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}
function set(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    /* storage unavailable — the session will not survive a cold start */
  }
}
function drop(key: string): void {
  try {
    globalThis.localStorage?.removeItem(key);
  } catch {
    /* no-op */
  }
}

export const readManager = (): { did: string; company: string } | null => {
  const did = get(DID_KEY);
  if (!did) return null;
  return { did, company: get(COMPANY_KEY) ?? t('fleet.myFleetFallback') };
};
export const saveManager = (did: string, company: string): void => {
  set(DID_KEY, did);
  set(COMPANY_KEY, company);
  set(LAST_KEY, did);
};
export const readLastFleet = (): string | null => get(LAST_KEY);
export const forgetLastFleet = (): void => drop(LAST_KEY);
export const rememberWho = (who: string): void => {
  const byEmail = isEmailAddress(who);
  set(byEmail ? EMAIL_KEY : PHONE_KEY, who);
  drop(byEmail ? PHONE_KEY : EMAIL_KEY);
};
export const readWho = (): { phone: string; email: string } => ({ phone: get(PHONE_KEY) ?? '', email: get(EMAIL_KEY) ?? '' });
export const clearManager = (): void => {
  drop(DID_KEY);
  drop(COMPANY_KEY);
};
