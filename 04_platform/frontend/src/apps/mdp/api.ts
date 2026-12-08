import {
  createMdpApi,
  createNotificationsApi,
  createSeededClient,
  makeConfig,
  purgeTokens,
  tokenKeyFor,
  type MdpApi,
  type NotificationsApi,
  type SbgConfig,
  type SeededAppClient,
} from '../../lib/sbg';

const APP_VERSION = '1.0.0';

/** sessionStorage namespace for hub bearer tokens — one key per DID (see lib/sbg/appclient). */
const TOKEN_PREFIX = 'sbg:mdp:';

export function mdpConfig(): SbgConfig {
  return makeConfig('mdp', APP_VERSION);
}

export interface MdpClient {
  api: MdpApi;
  client: SeededAppClient;
  /** 2026-11-02 — the hub's own bell: its notices (a colleague at the counter, a fingerprint turned off) had no screen. */
  notifications: NotificationsApi;
}

/**
 * The hub app authenticates with the real S2 login (role `mdp`) — the token binds to the
 * hub's own DID, and the app resolves WHICH hub from the /mdps list by that DID. When the
 * seeded token dies the shell gets `isSignInRequired` and returns to sign-in.
 */
export function createMdpClient(did: string): MdpClient {
  const client = createSeededClient(mdpConfig(), tokenKeyFor(TOKEN_PREFIX, did));
  return { api: createMdpApi(client.sbg), client, notifications: createNotificationsApi(client.sbg) };
}

export function purgeMdpTokens(keepDid: string | null): void {
  purgeTokens(TOKEN_PREFIX, keepDid);
}

/**
 * 2026-12-08 — the hub's sign-in this tab holds: there after a reload, gone once the browser was closed (hub plan part 2, D3,
 * where a sign-in kept on a confirmed phone opens by its fingerprint instead).
 */
export function tabSignIn(did: string): string | null {
  try {
    return globalThis.sessionStorage?.getItem(tokenKeyFor(TOKEN_PREFIX, did)) ?? null;
  } catch {
    return null;
  }
}

/* ---------------------------------------------------------------- identity -- */

const DID_KEY = 'glos-mdp-did';
const EMAIL_KEY = 'glos-mdp-email';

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

export const readDid = (): string | null => get(DID_KEY);
export const saveDid = (did: string): void => set(DID_KEY, did);
export const clearDid = (): void => drop(DID_KEY);
export const readEmail = (): string | null => get(EMAIL_KEY);
export const saveEmail = (email: string): void => set(EMAIL_KEY, email);
