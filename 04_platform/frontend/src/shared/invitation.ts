import { resolveBaseUrl } from '../lib/sbg/config';
import type { components } from '../lib/sbg/schema';

/**
 * 2026-12-28 — AN INVITATION TO A CONTRACT, AS A LINK (the owner: "build the invitation link both directions").
 *
 * A business sends it to its carrier (`carrier`), or a fleet sends it with the contract it recorded (`contract`). Whoever opens it
 * reads the page `/invitation/`, signs up or signs in, and the app they come out in finds the code here: nobody types it.
 *
 * WHAT IS KEPT ON THE DEVICE: which kind it is, its code, and when — for thirty days, then forgotten; dropped once it did its work.
 * Never the name of a company: that is read again from the server, which says at the same time whether the invitation still stands.
 */
export type InvitationView = components['schemas']['InvitationView'];
export type InvitationKind = InvitationView['kind'];

const KEY = 'sbg.invitation';
const KEEP_MS = 30 * 24 * 3600 * 1000;
/** The page an invitation opens on. */
export const INVITATION_PATH = '/invitation/';
const LENGTH = 10;

/** A code as the server compares it, from what somebody typed or pasted — the whole link too — or null when it is none. */
export function codeFrom(raw: string | null | undefined): string | null {
  const text = (raw ?? '').trim();
  const inLink = /[?&]code=([^&#\s]+)/i.exec(text)?.[1];
  let given = inLink ?? text;
  try {
    given = decodeURIComponent(given);
  } catch {
    /* not an address: read as it is */
  }
  const code = given.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code.length === LENGTH ? code : null;
}

/** In two halves, to be read out over a telephone: ABCDE-FGHJK. */
export const codeSaid = (code: string): string => `${code.slice(0, 5)}-${code.slice(5)}`;

/** The link for a code. In no language: the page opens in the reader's own. */
export function invitationUrl(code: string, origin: string = globalThis.location?.origin ?? ''): string {
  return `${origin}${INVITATION_PATH}?code=${codeSaid(codeFrom(code) ?? code)}`;
}

/** Keep it for the app its reader signs up or signs in to. */
export function keepInvitation(kind: InvitationKind, code: string, now = Date.now()): void {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify({ kind, code, at: now }));
  } catch {
    /* storage blocked: the code can still be typed in the app */
  }
}

/** The code this device holds for this kind of invitation, if one was opened here in the last thirty days. */
export function heldInvitation(kind: InvitationKind, now = Date.now()): string | null {
  try {
    const kept = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null') as { kind?: unknown; code?: unknown; at?: unknown } | null;
    if (!kept || kept.kind !== kind || typeof kept.code !== 'string' || typeof kept.at !== 'number') return null;
    return now - kept.at <= KEEP_MS ? codeFrom(kept.code) : null;
  } catch {
    return null;
  }
}

/** It did its work, or its reader goes on without it. */
export function dropInvitation(): void {
  try {
    globalThis.localStorage?.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
}

/** What reading one came to: the invitation, no such invitation, or nothing heard from the server. */
export type InvitationRead = { view: InvitationView } | { gone: true } | { away: true };

/** Who asks, whom, and until when: read by anybody who has the code, signed in or not. */
export async function readInvitation(code: string): Promise<InvitationRead> {
  try {
    const res = await fetch(`${resolveBaseUrl()}/v1/sbg/invitations/${encodeURIComponent(code)}`, { signal: AbortSignal.timeout(12_000) });
    if (res.ok) return { view: (await res.json()) as InvitationView };
    return res.status === 404 || res.status === 400 ? { gone: true } : { away: true };
  } catch {
    return { away: true };
  }
}

/**
 * Whether the app that has just opened should go to it by itself: once for each time the link was opened here. After that it stands
 * where it belongs (the fleet's contracts, the business's carriers) until it is taken up or put away, and calls nobody there again.
 */
export function goToInvitation(kind: InvitationKind, now = Date.now()): boolean {
  const code = heldInvitation(kind, now);
  if (!code) return false;
  try {
    const kept = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null') as { at: number; shown?: boolean };
    if (kept.shown) return false;
    globalThis.localStorage?.setItem(KEY, JSON.stringify({ kind, code, at: kept.at, shown: true }));
    return true;
  } catch {
    return false;
  }
}
