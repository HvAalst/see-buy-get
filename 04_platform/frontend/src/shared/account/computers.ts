import { publicRequest, type Result, type SbgConfig } from '../../lib/sbg';
import { allDeviceKeys } from './pin';

/*
 * 2026-12-26 — A COMPUTER CONNECTED FROM THE PHONE (the owner: "a qr link to connect a computer with the mobile. So from the mobile
 * app it is easy to open like WhatsApp connect a device"). The computer shows a square code beside an app's sign-in; the phone,
 * signed in to that app, scans it under Settings → "Connect a computer" and says yes with its PIN or password; the computer is then
 * signed in, with a session of its own that is ended on its own (backend computer-link.service.ts).
 *
 * The code is made as a television's is (shared/tv/tvCode.ts): eight letters and digits, none that look alike. It rides in the app's
 * own address (`/business/?computer=K7M2P9QX`), so a phone's own camera opens the right app at the right page too.
 */

/** The apps a computer can be signed in to this way. Not the Driver app (a phone's), nor the console (its own two steps). */
export type ComputerApp = 'business' | 'fleet' | 'genesis' | 'partner' | 'agent' | 'mdp' | 'vendor';
export const COMPUTER_APPS: readonly ComputerApp[] = ['business', 'fleet', 'genesis', 'partner', 'agent', 'mdp', 'vendor'];

export { computerCodeOf } from './computerCode';

/** What the square code carries: the app's own address on this computer, with the code. */
export const computerLink = (at: { origin: string; pathname: string }, code: string): string => `${at.origin}${at.pathname}?computer=${code}`;

/** Where an app stands under the site: under its own name, and the Send app under what people call it (shared/ui/AppLauncher.tsx). */
const folderOf = (app: ComputerApp): string => (app === 'genesis' ? 'send' : app);
/** An app on the phone, opened at the code: where the computer shows another app than the one it was scanned in. */
export const appAtComputer = (site: string, app: ComputerApp, code: string): string => `${site}${folderOf(app)}/?computer=${code}`;

/** The names people know an app by, where its folder has another: the web server takes these to the app, and /store/ is our page about selling, with its code. */
const TYPED: Record<string, string> = { '/agent': '/shop', '/mdp': '/hub', '/vendor': '/store' };
/** The address to type on the computer, as short as it is: "seebuyget.com/business". */
export function computerAddress(at: { host: string; pathname: string } | undefined = typeof location === 'undefined' ? undefined : location): string {
  if (!at?.host) return 'seebuyget.com';
  const path = at.pathname.replace(/\/+$/, '');
  return `${at.host.replace(/^www\./, '')}${TYPED[path] ?? path}`;
}

/* ------------------------------------------------------------------------------------------ on the computer -- */

/** What a connected computer is handed: the app's own sign-in answer, and what this browser may keep. */
export interface ComputerSignedIn<T = Record<string, unknown>> {
  signIn: T;
  /** This computer's own key, only where its owner said it is theirs: from then on the PIN or the password is enough here. */
  device?: string;
  /** What a person's key is kept under (pin.ts): the end of their number, or their address. */
  who?: string;
  /** The business or partner their phone had open. */
  openAt?: string;
}
export type ComputerCollected = { state: 'waiting' } | { state: 'gone' } | ({ state: 'connected' } & ComputerSignedIn);

export const askComputerCode = (config: SbgConfig, app: ComputerApp): Promise<Result<{ code: string; secret: string; seconds: number }>> => publicRequest(config, '/v1/sbg/computers/ask', { body: { app } });
export const collectComputer = (config: SbgConfig, secret: string): Promise<Result<ComputerCollected>> => publicRequest(config, '/v1/sbg/computers/collect', { body: { secret } });

/* --------------------------------------------------------------------------------------------- on the phone -- */

/** One connected computer, as the phone lists it. */
export interface LinkedComputer {
  id: string;
  /** What it says it is — "Chrome, Windows" — or nothing. */
  name: string;
  /** Remembered: the person's own. Not: signed in for one time. */
  kept: boolean;
}

/** The computer that shows a code, asked before anybody says yes. */
export interface ComputerLook {
  app: ComputerApp;
  name: string;
  /** Whether this app's sign-in can connect it. Not: the app it shows has to be open on the phone. */
  fits: boolean;
  /** Which of this phone's keys is this sign-in's own; -1: none. */
  which: number;
}

export interface ComputersApi {
  look: (code: string) => Promise<Result<ComputerLook>>;
  /** Yes: the PIN, or the password of a sign-in that has none. `which` as `look` said it. */
  connect: (yes: { code: string; secret: string; keep: boolean; which: number }) => Promise<Result<{ connected: true; name: string; app: ComputerApp }>>;
  disconnect: (id: string) => Promise<Result<{ disconnected: boolean }>>;
}

type Post = <T>(path: string, body: unknown) => Promise<Result<T>>;

/** A whole phone number, as an app keeps the one last signed in with here (`glos-send-phone`, `glos-business-phone`…). */
const WHOLE_NUMBER = /^\+?\d{9,15}$/;
/** The number an app on this phone remembers that ends in these digits, or nothing. */
function rememberedNumber(end: string): string | undefined {
  try {
    const store = globalThis.localStorage;
    for (let i = 0; store && i < store.length; i++) {
      const name = store.key(i);
      const kept = name?.endsWith('-phone') ? store.getItem(name)?.replace(/[\s-]/g, '') : undefined;
      if (kept && WHOLE_NUMBER.test(kept) && kept.replace(/\D/g, '').endsWith(end)) return kept;
    }
  } catch {
    /* storage unavailable — the digits it ends in are enough to keep the computer's key under */
  }
  return undefined;
}

/**
 * What a key's slot is for, as saveDeviceKey takes it: an address, or a phone number — the whole one where an app here remembers it, so
 * a computer that is the person's own asks the PIN alone the next time, and not the number first.
 */
const whoOf = (slot: string | undefined): string | undefined => {
  const kept = slot?.replace(/^sbg-device:@?/, '');
  if (!kept) return undefined;
  return slot?.startsWith('sbg-device:@') ? kept : (rememberedNumber(kept) ?? kept);
};
/** …and on the computer: the number to show at its next sign-in, or '' where only its ending is known. */
export const numberOf = (who: string | undefined): string => (who?.startsWith('+') && WHOLE_NUMBER.test(who) ? who : '');

/** `keys`: this phone's own — a person's, one per number that ever signed in here — or, for an account, the one it keeps for its address. */
export function computersApi(post: Post, keys?: () => string[]): ComputersApi {
  const held = () => (keys ? keys().map((key) => ({ key, slot: undefined as string | undefined })) : allDeviceKeys());
  return {
    look: (code) => post<ComputerLook>('/v1/sbg/computers/look', { code, devices: held().map((k) => k.key) }),
    connect: ({ code, secret, keep, which }) => {
      const mine = held();
      const who = whoOf(mine[which]?.slot);
      return post<{ connected: true; name: string; app: ComputerApp }>('/v1/sbg/computers/connect', { code, secret, keep, devices: mine.map((k) => k.key), ...(who ? { who } : {}) });
    },
    disconnect: (id) => post<{ disconnected: boolean }>('/v1/sbg/computers/disconnect', { id }),
  };
}
