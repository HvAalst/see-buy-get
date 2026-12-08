/*
 * 2026-12-08 — THE HUB'S SIGN-IN KEPT ON A CONFIRMED PHONE (hub plan part 2; the owner, D3: "Yes, confirmed device": "the
 * sign-in survives a closed browser on a confirmed device, unlocked by fingerprint or PIN").
 *
 * A sign-in lives in the browser tab, and ends with it: a hub's phone closed in a dead spot opened again at the sign-in screen,
 * which needs signal, and the floor stopped. On a phone confirmed for the hub, where its fingerprint or face is on for the hub's
 * account, the sign-in is also kept on the phone — until its own hours end, never longer — and the app opens on a lock that
 * only the phone's own fingerprint, face or PIN opens. That check is the phone's, made without signal; the server still checks
 * the sign-in itself the next time it is asked, and a sign-in it has ended (a password changed, every session signed out) is
 * refused there as ever. Signing out forgets it.
 */

export interface KeptSignIn {
  /** The hub's sign-in, as the server gave it. */
  token: string;
  /** When it ends, by its own hours (ms since 1970): never kept past it. */
  until: number;
  /** The hub's account, whose fingerprint or face opens the lock. Only the hub's own sign-in is kept, never one of its people's. */
  email: string;
}

const key = (did: string) => `sbg.hub.signin.v1:${did}`;

export function keepSignIn(did: string, kept: KeptSignIn): void {
  try {
    globalThis.localStorage?.setItem(key(did), JSON.stringify(kept));
  } catch {
    /* private mode, or full: the sign-in ends with the tab, as before */
  }
}

/** The sign-in kept for this hub, while its hours last; one past them is forgotten. */
export function keptSignIn(did: string, now: number = Date.now()): KeptSignIn | null {
  try {
    const raw = globalThis.localStorage?.getItem(key(did));
    const kept = raw ? (JSON.parse(raw) as Partial<KeptSignIn>) : null;
    if (!kept || typeof kept.token !== 'string' || typeof kept.until !== 'number' || typeof kept.email !== 'string') return null;
    if (kept.until <= now) {
      forgetSignIn(did);
      return null;
    }
    return kept as KeptSignIn;
  } catch {
    return null;
  }
}

export function forgetSignIn(did: string | null | undefined): void {
  if (!did) return;
  try {
    globalThis.localStorage?.removeItem(key(did));
  } catch {
    /* no-op */
  }
}

/*
 * When THIS TAB's sign-in ends: noted in the tab at sign-in (and when the lock is opened), so that a fingerprint turned on
 * under Settings after signing in keeps the sign-in from then on, for its own hours — not only from the next sign-in.
 */
const endsKey = (did: string) => `sbg.hub.signinEnds.v1:${did}`;

export function noteSignInEnds(did: string, until: number): void {
  try {
    globalThis.sessionStorage?.setItem(endsKey(did), String(until));
  } catch {
    /* no-op: the sign-in is kept from the next one */
  }
}

export function signInEnds(did: string): number | null {
  try {
    const raw = globalThis.sessionStorage?.getItem(endsKey(did));
    const until = raw ? Number(raw) : NaN;
    return Number.isFinite(until) ? until : null;
  } catch {
    return null;
  }
}

/**
 * KEPT WHILE THE FINGERPRINT IS ON, AND ONLY THEN: the tab's sign-in, kept on the phone where the hub's fingerprint or face is on
 * for its account here (`passkeyOn`), and forgotten the moment it is not — turned off, the phone's key replaced — or the one
 * signed in is one of the hub's people (`asPerson`), or the tab holds no sign-in of the hub's. Asked at sign-in and at every
 * read of the hub's floor, so Settings needs no step of its own.
 */
export function followTheFingerprint(did: string, a: { email: string | null; token: string | null; passkeyOn: boolean; asPerson: boolean; now?: number }): void {
  const until = signInEnds(did);
  if (!a.passkeyOn || a.asPerson || !a.email || !a.token || !until || until <= (a.now ?? Date.now())) return forgetSignIn(did);
  keepSignIn(did, { token: a.token, until, email: a.email });
}

function bytesOf(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * THE PHONE'S OWN FINGERPRINT, FACE OR PIN, asked for the hub's passkey on this phone — with no signal. True only when the
 * phone says the person was verified; anything else (no passkey here, cancelled, not supported) is false, and the lock stays.
 */
export async function unlockOnThisPhone(credentialId: string): Promise<boolean> {
  const credentials = globalThis.navigator?.credentials;
  if (!credentials?.get || typeof globalThis.PublicKeyCredential === 'undefined' || !globalThis.crypto?.getRandomValues) return false;
  try {
    const got = await credentials.get({
      publicKey: {
        challenge: globalThis.crypto.getRandomValues(new Uint8Array(32)),
        allowCredentials: [{ type: 'public-key', id: bytesOf(credentialId) }],
        userVerification: 'required',
        timeout: 60_000,
      },
    });
    const response = (got as PublicKeyCredential | null)?.response as AuthenticatorAssertionResponse | undefined;
    // The flags byte of the authenticator's data: bit 2 says the person was verified on the phone.
    const flags = response?.authenticatorData ? new Uint8Array(response.authenticatorData)[32] : 0;
    return Boolean(got) && (flags & 0x04) !== 0;
  } catch {
    return false;
  }
}
