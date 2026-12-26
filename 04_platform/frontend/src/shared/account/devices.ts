import type { Result } from '../../lib/sbg';
import { allDeviceKeys, dropDeviceKey } from './pin';
import { dropUnlockMarkBySlot } from './unlock';
import type { PasskeyApi } from './passkey';
import { computersApi, type ComputersApi, type LinkedComputer } from './computers';

/**
 * THE PHONES AND BROWSERS A PIN WORKS ON, as their owner sees them in Settings.
 *
 * A PIN opens an account only on a device where a code to the number was once typed. Until this the owner could not
 * see how many such devices there were, and the only way to put one out was to replace the PIN. Now: how many, when
 * each was confirmed and last used, forget all the others (the PIN again), or sign out of this one and forget it —
 * which is what somebody on a borrowed computer wants.
 *
 * Dates and nothing else. No name of a phone is kept anywhere to show: "a phone or browser" is all the server knows. A computer
 * connected from the phone (2026-12-26, computers.ts) says what it is — "Chrome, Windows" — so its owner knows which one to end.
 */
export interface PinDevice {
  addedAt: string;
  usedAt?: string;
  /** The one this is being read on. */
  here: boolean;
  /** 2026-12-26 — a computer connected from the phone. */
  computer?: LinkedComputer;
}
export interface PinDevices {
  count: number;
  here: boolean;
  /** A device not used for this many days stops working until it is confirmed again. */
  unusedDays: number;
  devices: PinDevice[];
}

type Post = <T>(path: string, body: unknown) => Promise<Result<T>>;

export interface PinDevicesApi {
  /** What forgetting the others is asked with: the PIN (a person's), or the password (a shop's own phones). */
  secret?: 'pin' | 'password';
  /** Round 40 — whose phones they are, where it is an account's own (a shop's, a hub's or a store's), not a person's PIN. */
  party?: 'shop' | 'hub' | 'store';
  read: () => Promise<Result<PinDevices>>;
  /** The PIN (or the password) again. On success EVERY session is over, this one included: the caller signs out. */
  forgetOthers: (secret: string) => Promise<Result<{ forgotten: number; kept: boolean }>>;
  /** This device's key is forgotten by the server and dropped here. The caller signs the person out. */
  forgetThis: () => Promise<Result<{ forgotten: boolean; which: number }>>;
  /**
   * 2026-11-02 — where these phones are an account's own (a shop's, a hub's, a store's): unlocking with fingerprint or face
   * on them, in place of its password. Settings offers it from here; a person's PIN has its own (useAccount).
   */
  passkey?: PasskeyApi;
  /** 2026-11-03 — an account's own phones: a new phone linked from this one, by the code it shows (pairing.ts). */
  pair?: (code: string) => Promise<Result<{ linked: true }>>;
  /** 2026-12-26 — a computer connected from this phone, and disconnected (computers.ts). */
  computers?: ComputersApi;
}

/**
 * The three calls. Each sends EVERY key this browser holds — one per number that ever signed in on it — because an
 * account does not know its own number, so the browser cannot say which key is "mine". The server keeps the one that
 * belongs to who is signed in and drops the rest unread.
 */
export function pinDevicesApi(post: Post): PinDevicesApi {
  const held = () => allDeviceKeys().map((k) => k.key);
  return {
    read: () => post<PinDevices>('/v1/sbg/account/pin-devices', { devices: held() }),
    forgetOthers: (pin) => post<{ forgotten: number; kept: boolean }>('/v1/sbg/account/pin-devices/forget-others', { pin, devices: held() }),
    forgetThis: async () => {
      const keys = allDeviceKeys();
      const r = await post<{ forgotten: boolean; which: number }>('/v1/sbg/account/pin-devices/forget-this', { devices: keys.map((k) => k.key) });
      // The server no longer knows that key, so this browser's copy goes too — that one, and no other number's. Its
      // fingerprint-or-face note with it (2026-11-02): the server dropped that passkey with the device.
      if (!r.error && r.data?.forgotten) {
        dropDeviceKey(keys[r.data.which]?.slot);
        dropUnlockMarkBySlot(keys[r.data.which]?.slot);
      }
      return r;
    },
    computers: computersApi(post),
  };
}

type Say = (key: string, vars?: Record<string, string | number>) => string;

/** The sentence above the list: how many, how each came to be one, and when one stops being one. */
export function devicesLede(v: PinDevices, t: (key: never, vars?: Record<string, string | number>) => string, whose: 'pin' | 'shop' | 'hub' | 'store' = 'pin'): string {
  const say = t as Say;
  // A shop's (a hub's, a store's) own phones are its sign-in's, confirmed by a code to its number — not a person's PIN.
  const k = whose === 'pin' ? 'account.devices' : 'account.shopDevices';
  const party = whose === 'pin' ? '' : say(`account.bound.party.${whose}`);
  const head = v.count === 0 ? say(`${k}.none`, { party }) : v.count === 1 ? say(`${k}.one`, { party }) : say(`${k}.many`, { n: v.count, party });
  return v.count === 0 ? head : `${head} ${say(`${k}.how`, { days: v.unusedDays, party })}`;
}

/** One device as a line: which it is, when it was confirmed, when it was last used. */
export function deviceLine(d: PinDevice, t: (key: never, vars?: Record<string, string | number>) => string, day: (iso: string) => string): { title: string; sub: string } {
  const say = t as Say;
  if (d.computer && !d.here) return { title: d.computer.name || say('computer.unnamed'), sub: say(d.computer.kept ? 'computer.keptLine' : 'computer.onceLine', { on: day(d.addedAt) }) };
  return {
    title: say(d.here ? 'account.devices.this' : 'account.devices.another'),
    sub: d.usedAt ? say('account.devices.confirmedUsed', { on: day(d.addedAt), used: day(d.usedAt) }) : say('account.devices.confirmed', { on: day(d.addedAt) }),
  };
}

/** "Forget all the others" is offered when there is another to forget. */
export function canForgetOthers(v: PinDevices | null): boolean {
  return Boolean(v?.devices.some((d) => !d.here));
}
