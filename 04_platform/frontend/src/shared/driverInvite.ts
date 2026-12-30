import type { components } from '../lib/sbg/schema';
import { getLocale, isLocale, localeChosen, setLocale, type Locale } from './i18n';
import { codeFrom, codeSaid } from './invitation';

/**
 * 2026-12-30 — THE INVITATION OF A FLEET TO ITS OWN DRIVER, AS A LINK (the owner: "A driver invited from within a fleet should get a thorough
 * instruction with the invitation. We must keep the onboarding friction low for them since they might be less literate").
 *
 * The office shows it as a square code or sends it by the app they talk in. It opens the Driver app itself, never a page in between: in the
 * driver's language, and one thing on a screen (apps/driver/screens/WelcomeScreen.tsx).
 *
 * WHAT IS IN THE LINK: its code, and the language the office chose. No name, no telephone number. WHAT IS KEPT ON THE PHONE: the same two,
 * for as long as an invitation can be good, so that an app closed half way goes on where it was; gone once they are signed in.
 */
export type DriverInvitationView = components['schemas']['DriverInvitationView'];
export type DriverInviteView = components['schemas']['DriverInviteView'];

const KEY = 'sbg.driverInvite';
const KEEP_MS = 14 * 24 * 3600 * 1000;
export const DRIVER_APP_PATH = '/driver/';

export interface HeldInvite {
  code: string;
  lang?: Locale;
}

/** The link for a code: the Driver app, in the language the office chose for them, or for them to choose there. */
export function driverInviteUrl(code: string, lang?: string, origin: string = globalThis.location?.origin ?? ''): string {
  return `${origin}${DRIVER_APP_PATH}?invite=${codeSaid(codeFrom(code) ?? code)}${isLocale(lang) ? `&lang=${lang}` : ''}`;
}

/**
 * What the address brings, read once as the app starts: the invitation is kept, the language is taken where nobody chose one on this phone
 * (theirs stays theirs), and both leave the address, so a page loaded again or an address passed on does not carry them.
 */
export function takeDriverInvite(now = Date.now()): void {
  let q: URLSearchParams;
  try {
    q = new URLSearchParams(globalThis.location?.search ?? '');
  } catch {
    return;
  }
  const code = q.has('invite') ? codeFrom(q.get('invite')) : null;
  const asked = q.get('lang');
  const lang = isLocale(asked) ? asked : undefined;
  if (lang && (code || q.has('practice')) && !localeChosen()) setLocale(lang);
  if (!q.has('invite')) return;
  if (code) {
    try {
      globalThis.localStorage?.setItem(KEY, JSON.stringify({ code, ...(lang ? { lang } : {}), at: now }));
    } catch {
      /* storage blocked: held for as long as this page is open */
    }
    here = { code, ...(lang ? { lang } : {}) };
  }
  q.delete('invite');
  q.delete('lang');
  const rest = q.toString();
  try {
    globalThis.history?.replaceState(globalThis.history.state, '', `${globalThis.location.pathname}${rest ? `?${rest}` : ''}${globalThis.location.hash}`);
  } catch {
    /* an address that cannot be changed stays as it is */
  }
}
let here: HeldInvite | null = null;

/** The invitation this phone holds, or none. */
export function heldDriverInvite(now = Date.now()): HeldInvite | null {
  try {
    const kept = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null') as { code?: unknown; lang?: unknown; at?: unknown } | null;
    if (kept && typeof kept.code === 'string' && typeof kept.at === 'number' && now - kept.at <= KEEP_MS) {
      const code = codeFrom(kept.code);
      if (code) return { code, ...(typeof kept.lang === 'string' && isLocale(kept.lang) ? { lang: kept.lang } : {}) };
    }
  } catch {
    /* storage blocked */
  }
  return here;
}

/** It did its work, or there is no such invitation any more. */
export function dropDriverInvite(): void {
  here = null;
  try {
    globalThis.localStorage?.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
}

/** The language a message to them is written in: the one the office chose, or the office's own. */
export const messageLocale = (lang?: string): Locale => (isLocale(lang) ? lang : getLocale());
