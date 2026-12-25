import { narrow, type NotificationsApi, type SbgError } from '../lib/sbg';
import { t } from './i18n';

/**
 * Web Push — the browser glue that turns the notifications API (network) into a real subscription on
 * THIS device. The apps are PWAs, so "notify me" means a genuine push subscription whose messages the
 * service worker paints on the lock/start screen even when the app is closed. This module owns the
 * permission prompt, the pushManager handshake and the VAPID-key conversion; the SW-side handlers that
 * render the message live in scripts/push-sw.js.
 *
 * Everything is defensive: an old browser, a blocked permission, a transient registration failure and a
 * server hiccup each return a distinct, truthful reason instead of throwing — the opt-in UI must be able
 * to say something the user can act on.
 */

export type PushState = 'unsupported' | 'denied' | 'prompt' | 'on';

/** One inbox entry as the in-app notification centre reads it (mirrors the backend NotificationRecord). */
export interface InboxItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  link?: string;
  createdAt: string;
  readAt?: string;
  /** Who read it — only in an inbox several people share (a business's). */
  readBy?: string;
  /** What the notice is about, as the server put it — for an app that offers an act on it. */
  data?: Record<string, unknown>;
}

/**
 * The line under a notification: when it came — and, in an inbox several people share, who read it. A read notice
 * nobody is named on (read before names were kept, or in a person's own inbox) says only when.
 */
export function whenLine(item: Pick<InboxItem, 'createdAt' | 'readAt' | 'readBy'>, nowMs: number = Date.now()): string {
  const when = relativeTime(item.createdAt, nowMs);
  return item.readAt && item.readBy ? t('notify.readBy', { when, name: item.readBy }) : when;
}

/*
 * 2026-11-26 — THIS DEVICE'S LANGUAGE, GIVEN AGAIN (the owner: "translate the notices as well"). A phone is pushed in the
 * language its app had when it turned notifications on: every call says the app's language (x-sbg-lang, lib/sbg/client.ts),
 * so giving the subscription again is all it takes. Once for each language in a session — on the first open after this, so a
 * phone that turned notifications on before is pushed in its language too, and again whenever the language changes. Nothing
 * where this device has no subscription.
 */
let languageGiven: string | null = null;
export async function giveLanguageAgain(api: NotificationsApi, lang: string): Promise<boolean> {
  if (languageGiven === lang || !isPushSupported()) return false;
  try {
    const reg = await ownRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    const body = sub ? toSubscribeBody(sub) : null;
    if (!body) return false;
    const res = await api.subscribe(body);
    if (res.error) return false;
    languageGiven = lang;
    return true;
  } catch {
    return false;
  }
}

/** Load the caller's notification inbox. Returns null on failure (the centre shows a retry, not a crash). */
export async function loadInbox(api: NotificationsApi, asked: { q?: string; offset?: number } = {}): Promise<{ items: InboxItem[]; unread: number; total: number; screens: number } | null> {
  const q = asked.q?.trim();
  const res = await api.inbox({ ...(q ? { q } : {}), ...(asked.offset ? { offset: String(asked.offset) } : {}) });
  if (res.error) return null;
  const data = narrow<{ items?: InboxItem[]; unread?: number; total?: number; screens?: number }>(res.data ?? {});
  const items = data.items ?? [];
  // `total`: how many there are in all (or match what was searched) — a server from before pages says only what it sent.
  // 2026-12-25 — `screens`: how many screens the party has connected — the bell offers "Show on the screen" only where there is one.
  return { items, unread: data.unread ?? 0, total: data.total ?? (asked.offset ?? 0) + items.length, screens: data.screens ?? 0 };
}

/**
 * A compact relative time ("just now", "5m ago", "yesterday", "3d ago") for a notification row. `nowMs`
 * is injectable so the unit test is deterministic; app callers let it default to the current time.
 */
export function relativeTime(iso: string, nowMs: number = Date.now()): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return '';
  const s = Math.max(0, Math.floor((nowMs - then) / 1000));
  // 2026-11-26 — in the app's language.
  if (s < 60) return t('notify.time.now'); // whole first minute → "just now" (never "0m ago" for the 45–59s window)
  const m = Math.floor(s / 60);
  if (m < 60) return t('notify.time.minutes', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('notify.time.hours', { n: h });
  const d = Math.floor(h / 24);
  if (d === 1) return t('notify.time.yesterday');
  if (d < 7) return t('notify.time.days', { n: d });
  return t('notify.time.weeks', { n: Math.floor(d / 7) });
}

export type PushFailure = 'unsupported' | 'denied' | 'dismissed' | 'no-serviceworker' | 'no-key' | 'subscribe-failed' | 'save-failed';

export interface PushOutcome {
  ok: boolean;
  state: PushState;
  reason?: PushFailure;
  error?: SbgError;
}

/** Web Push needs a service worker, the Push API and the Notifications API — all three, all present. */
export function isPushSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    typeof window !== 'undefined' &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/**
 * 2026-12-01 — HAS THIS PERSON ALREADY SAID YES ON THIS PHONE? (the owner: "the 'turn on notifications' btn keeps returning
 * after the notifications are turned on … it seems like that turning it on hasn't happened yet").
 *
 * The phone's permission is given ONCE, for the whole site; a subscription is held by EACH APP's own worker. So a person
 * who turned notifications on in one app was asked again in the next, and again after the phone dropped a subscription,
 * and again on any open where the app's worker was not yet found when the state was read — each time as if nothing had
 * happened. Once the permission is there, the rest is ours to finish, quietly (`finishQuietly`), and the big ask is never
 * shown again (PushPrompt).
 */
export function permissionGranted(): boolean {
  return isPushSupported() && Notification.permission === 'granted';
}

/** "Turn off" on this phone, in this app: remembered, so finishing quietly never undoes what the person chose. */
const offKey = (): string => `glos-push-off:${appBase()}`;
export function turnedOffHere(): boolean {
  try {
    return globalThis.localStorage?.getItem(offKey()) === '1';
  } catch {
    return false;
  }
}
function rememberOff(off: boolean): void {
  try {
    if (off) globalThis.localStorage?.setItem(offKey(), '1');
    else globalThis.localStorage?.removeItem(offKey());
  } catch {
    /* a phone that keeps nothing is asked by the bell, which still holds the control */
  }
}

/** Where this device stands right now, WITHOUT prompting: on / prompt / denied / unsupported. */
export async function getPushState(): Promise<PushState> {
  if (!isPushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  try {
    // Allowed already: this app's worker may simply not be up yet on this open. Waited for, a few seconds, before the
    // answer is "not on" — read once and too early, it said "not on" for the whole visit.
    const reg = Notification.permission === 'granted' ? await withTimeout(ownRegistrationReady(), 5000).catch(() => ownRegistration()) : await ownRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub && Notification.permission === 'granted') return 'on';
  } catch {
    /* a transient registration read is just "not on yet" — fall through to prompt */
  }
  return 'prompt';
}

/**
 * The opt-in flow, end to end: ask permission → wait for the app's service worker → fetch the VAPID key
 * → subscribe (reusing an existing subscription) → persist it to the server. Every early return carries
 * the reason so the UI can say something true ("you blocked notifications" vs "we couldn't save it").
 */
export async function enablePush(api: NotificationsApi): Promise<PushOutcome> {
  if (!isPushSupported()) return { ok: false, state: 'unsupported', reason: 'unsupported' };

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    // 'denied' is a hard block (fix in browser settings); 'default' means the user just DISMISSED the
    // prompt (X/Esc) — still retryable, and telling them to unblock settings would be a false dead end.
    const denied = permission === 'denied';
    return { ok: false, state: denied ? 'denied' : 'prompt', reason: denied ? 'denied' : 'dismissed' };
  }

  // Asked for, so wanted: an earlier "turn off" on this phone no longer stands.
  rememberOff(false);
  return subscribeHere(api);
}

/**
 * The permission is there and the person did not turn notifications off on this phone: finish what is left — this app's
 * own subscription, kept on the server — with no question asked. Null where there is nothing to finish.
 */
export async function finishQuietly(api: NotificationsApi): Promise<PushOutcome | null> {
  if (!permissionGranted() || turnedOffHere()) return null;
  return subscribeHere(api);
}

/** The half after the permission: this app's worker, the server's key, the subscription, and the server told. */
async function subscribeHere(api: NotificationsApi): Promise<PushOutcome> {
  // The SW is registered by useRegisterSW (prompt mode) in each app's shell; wait for it to be active.
  // Race a timeout: with no SW ever activating (dev has none; a failed registration never resolves),
  // `.ready` hangs forever — which would strand the opt-in with `busy` stuck. Fail cleanly instead.
  let reg: ServiceWorkerRegistration;
  try {
    reg = await withTimeout(ownRegistrationReady(), 8000);
  } catch {
    return { ok: false, state: 'prompt', reason: 'no-serviceworker' };
  }

  const keyRes = await api.vapidPublicKey();
  // Check the error BEFORE touching data: a failed Result carries `data: null`, and `narrow` is a bare
  // cast, so reading `.key` off it would throw a TypeError out of enablePush — stranding the opt-in with
  // `busy` stuck and no flash. Guard first, then narrow the (now non-null) data.
  if (keyRes.error) return { ok: false, state: 'prompt', reason: 'no-key', error: keyRes.error };
  const key = narrow<{ key?: string }>(keyRes.data ?? {}).key;
  if (!key) return { ok: false, state: 'prompt', reason: 'no-key' };

  let sub: PushSubscription | null;
  try {
    sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
    }
  } catch {
    return { ok: false, state: 'prompt', reason: 'subscribe-failed' };
  }

  const body = toSubscribeBody(sub);
  if (!body) return { ok: false, state: 'prompt', reason: 'subscribe-failed' };

  const saveRes = await api.subscribe(body);
  if (saveRes.error) return { ok: false, state: 'prompt', reason: 'save-failed', error: saveRes.error };

  return { ok: true, state: 'on' };
}

/** Turn it off on THIS device: unsubscribe the browser, then tell the server to drop the record. */
export async function disablePush(api: NotificationsApi): Promise<void> {
  if (!isPushSupported()) return;
  rememberOff(true);
  let sub: PushSubscription | null = null;
  try {
    const reg = await ownRegistration();
    sub = reg ? await reg.pushManager.getSubscription() : null;
  } catch {
    return;
  }
  if (!sub) return;
  const endpoint = sub.endpoint;
  try {
    await sub.unsubscribe();
  } catch {
    /* the browser may have already dropped it — still tell the server so the record does not linger */
  }
  await api.unsubscribe(endpoint);
}

/**
 * SIGNED OUT OF AN ACCOUNT OTHER PEOPLE SHARE (a business), OR GONE BACK FROM IT (2026-12-02): this device is taken
 * off that account on the server, so the next person at a shared desk does not hear what was meant for the last.
 * The browser keeps its subscription — the permission is the site's and the next sign-in finishes quietly on it — and
 * nothing is remembered as "turned off": nobody turned anything off. Never throws, and waits for nothing it need not.
 */
export async function leaveDevice(api: NotificationsApi): Promise<void> {
  if (!isPushSupported()) return;
  try {
    const reg = await ownRegistration();
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) await api.unsubscribe(sub.endpoint);
  } catch {
    /* offline, or no worker: the server stops reaching it when the person's place in the business ends */
  }
}

/** Fire the server-side test push to every enrolled device. Returns how many were targeted. */
export async function sendTestPush(api: NotificationsApi): Promise<{ ok: boolean; sent: number; error?: SbgError }> {
  const res = await api.test();
  if (res.error) return { ok: false, sent: 0, error: res.error };
  return { ok: true, sent: narrow<{ sent?: number }>(res.data).sent ?? 0 };
}

/** Reject if a promise has not settled within `ms` — so a never-resolving `.ready` cannot wedge opt-in. */
/**
 * 2026-11-02 — THIS APP'S OWN WORKER, NOT THE FIRST ONE THAT COVERS THE PAGE. Every app lives under one site, and the
 * front page's worker has the site's root as its scope — which every other app's address starts with. Before an app's
 * own worker has registered, `serviceWorker.ready` and `getRegistration()` hand back the front page's: notifications
 * turned on then would be the front page's, shown under its icon and opened in it. So the app waits for the worker
 * registered at its own base address.
 */
export function ownsScope(scope: string, base: string): boolean {
  try {
    return new URL(scope).pathname === base;
  } catch {
    return false;
  }
}

const appBase = (): string => import.meta.env.BASE_URL ?? '/';

async function ownRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  const reg = await navigator.serviceWorker.getRegistration(appBase());
  return reg && ownsScope(reg.scope, appBase()) ? reg : undefined;
}

/** This app's worker, once it is active: asked again every quarter of a second (the caller puts a limit on it). */
async function ownRegistrationReady(): Promise<ServiceWorkerRegistration> {
  for (;;) {
    const reg = await ownRegistration();
    if (reg?.active) return reg;
    await new Promise((r) => setTimeout(r, 250));
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

/** The browser hands back a PushSubscription; the server wants { endpoint, keys:{p256dh,auth} }. */
function toSubscribeBody(sub: PushSubscription): { endpoint: string; keys: { p256dh: string; auth: string } } | null {
  const json = sub.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!json.endpoint || !p256dh || !auth) return null;
  return { endpoint: json.endpoint, keys: { p256dh, auth } };
}

/**
 * VAPID keys travel as base64url; PushManager.subscribe wants the applicationServerKey as raw bytes.
 * Standard conversion (pad to base64, swap URL-safe chars, decode). Exported for the unit test.
 */
export function urlBase64ToUint8Array(base64url: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64url.length % 4)) % 4);
  const base64 = (base64url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  // Back it with a concrete ArrayBuffer so the result is a BufferSource `pushManager.subscribe`
  // accepts (a bare `new Uint8Array(n)` is typed over ArrayBufferLike, which is not assignable).
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
