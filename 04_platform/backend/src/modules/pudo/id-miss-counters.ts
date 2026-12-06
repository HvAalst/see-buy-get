import { randomBytes } from 'crypto';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import type { IdMissCounterCase, IdMissCounterShare, IdMissCounterStep } from './fleet.types';

/**
 * 2026-12-06 — NUMBERS TYPED AT A SHOP OR HUB THAT WERE NOT THE DRIVER'S, COUNTED FOR THE COUNTER TOO (the owner: "fix as
 * recommended", the fifth). A driver's own count (DriverService.checkNumberOnCard) tells nobody of a counter that types numbers
 * that are not the driver's for many drivers, one or two each: a counter that does not read the card, or one handing parcels
 * to people who are not the drivers. Here each counter's day counts the different drivers a number was not theirs for; at
 * the fifth, staff are told the counter's name and how many drivers, until one of them has looked into it. Never a number,
 * never which drivers, never who at the counter typed it. A day is as a driver's: from the first after the last ran out.
 * Numbers typed by SeeBuyGet staff count against the driver only: staff are not a counter of the network's.
 *
 * 2026-12-06 — AND ONLY WHEN THEY ARE ONE IN FOUR OF THE DRIVERS CHECKED THERE THAT DAY (the owner: "fix all as recommended",
 * the third): a busy hub that checks a hundred drivers is not before staff for five honest slips nobody took back. Each driver
 * a number was typed for is counted once a day, theirs or not, so typing one driver's right number again and again cannot
 * thin the share out.
 */
export const ID_MISS_COUNTER_TOLD_AT = 5;
/** The drivers a number was not theirs for are at least one in this many of the drivers checked there that day. */
export const ID_MISS_COUNTER_SHARE = 4;

/** The counter a number was typed at, as the controller says it (PudoController.counterPlace). */
export interface CounterPlace {
  /** The shop's or hub's DID. */
  did: string;
  name?: string;
  kind?: 'shop' | 'hub';
  country?: string;
}

/** One counter's day: each number that was not the driver's — which driver, and when — to count each driver once and take slips back. */
interface CounterDay {
  since: string;
  misses: Array<{ driver: string; at: string }>;
  /**
   * 2026-12-06 — every driver a number was typed for here in this day, theirs or not, each once: what share were not theirs
   * (the owner: "fix all as recommended", the third). A day kept before had none: its drivers with a miss are all it checked.
   */
  checked?: string[];
  /** Staff were told in this day: once a day. */
  toldAt?: string;
}

/** A counter before staff, with the drivers counted, to count each once: never shown. */
type CounterCase = IdMissCounterCase & { driverDids: string[] };

/** A counter's misses of a day kept: the latest. */
const MISSES_KEPT = 200;
/** The drivers checked at a counter in a day kept: the latest. Past it fewer are counted checked, which only tells staff sooner. */
const CHECKED_KEPT = 1000;
/** A counter's steps kept: the latest. */
const STEPS_KEPT = 20;
/** What staff found before at a counter, shown with its row: the latest. */
const BEFORE_SHOWN = 3;

const driversOf = (misses: CounterDay['misses']): string[] => [...new Set(misses.map((m) => m.driver))];
/** The drivers a day checked: each with a miss among them, whether or not the day kept them. */
const checkedOf = (day: CounterDay): string[] => [...new Set([...(day.checked ?? []), ...driversOf(day.misses)])];
/** Of a day: how many drivers a number was not theirs for, of how many checked. */
const shareOf = (day: CounterDay): IdMissCounterShare => ({ missed: driversOf(day.misses).length, checked: checkedOf(day).length });
/** A day's drivers checked, with this one: each once, the latest kept. The same list when they were already in it. */
const withChecked = (day: CounterDay, driver: string): string[] => {
  const was = day.checked ?? [];
  return was.includes(driver) ? was : [...was, driver].slice(-CHECKED_KEPT);
};

export class IdMissCounters {
  // keyed by the shop's or hub's DID
  private readonly days = new PersistentMap<string, CounterDay>('pudo-badge-id-miss-counter-days');
  private readonly open = new PersistentMap<string, CounterCase>('pudo-badge-id-miss-counter-cases');
  private readonly steps = new PersistentMap<string, IdMissCounterStep[]>('pudo-badge-id-miss-counter-steps');

  constructor(
    private readonly dayMs: number,
    private readonly slipMs: number,
  ) {}

  /** Days that ran out are let go, every counter's: which drivers a counter typed for is kept no longer than the day. */
  letGoOfOldDays(now: number): void {
    for (const did of [...this.days.keys()]) {
      const day = this.days.get(did);
      if (day && now - Date.parse(day.since) >= this.dayMs) this.days.delete(did);
    }
  }

  /**
   * A number that was not the driver's, typed at this counter: the fifth different driver of its day tells staff, when they
   * are at least one in four of the drivers checked there that day (2026-12-06, the owner: "fix all as recommended", the third).
   */
  missed(place: CounterPlace, driver: string, now: number): void {
    const at = new Date(now).toISOString();
    const day = this.dayOf(place.did, now);
    day.misses = [...day.misses, { driver, at }].slice(-MISSES_KEPT);
    day.checked = withChecked(day, driver);
    const open = this.open.get(place.did);
    const named = { ...(place.name?.trim() ? { name: place.name.trim() } : {}), ...(place.kind ? { kind: place.kind } : {}), ...(place.country ? { country: place.country } : {}) };
    if (day.toldAt) {
      // Told already in this day: a driver new to what waits is one more before staff, and the day's share is as it is now.
      this.days.set(place.did, day);
      if (open) {
        const added = open.driverDids.includes(driver) ? {} : { drivers: open.drivers + 1, driverDids: [...open.driverDids, driver] };
        this.open.set(place.did, { ...open, ...named, ...added, share: shareOf(day) });
      }
      return;
    }
    const drivers = driversOf(day.misses);
    const checked = checkedOf(day).length;
    if (drivers.length < ID_MISS_COUNTER_TOLD_AT || drivers.length * ID_MISS_COUNTER_SHARE < checked) {
      this.days.set(place.did, day);
      return;
    }
    day.toldAt = at;
    this.days.set(place.did, day);
    // Before staff: a new case, or one not yet looked into told again, with this day's drivers added to it once each.
    const all = open ? [...new Set([...open.driverDids, ...drivers])] : drivers;
    this.open.set(place.did, { ...named, drivers: all.length, driverDids: all, since: open?.since ?? day.since, toldAt: at, share: { missed: drivers.length, checked } });
    this.note(place.did, { act: 'told', at, drivers: drivers.length, checked });
  }

  /**
   * The right number for this driver at this counter: one more driver checked there that day, each once (2026-12-06). While
   * staff were not told, its misses for them of the last hour are taken back: slips of the finger. Once told, the day's share
   * before staff is as it is now.
   */
  matched(placeDid: string, driver: string, now: number): void {
    const day = this.dayOf(placeDid, now);
    const checked = withChecked(day, driver);
    if (day.toldAt) {
      if (checked === day.checked) return;
      const told = { ...day, checked };
      this.days.set(placeDid, told);
      const open = this.open.get(placeDid);
      if (open) this.open.set(placeDid, { ...open, share: shareOf(told) });
      return;
    }
    const misses = day.misses.filter((m) => !(m.driver === driver && now - Date.parse(m.at) <= this.slipMs));
    if (this.days.has(placeDid) && checked === day.checked && misses.length === day.misses.length) return;
    this.days.set(placeDid, { ...day, misses, checked });
  }

  /** This counter's day: the one running, or a new one from now. */
  private dayOf(placeDid: string, now: number): CounterDay {
    const was = this.days.get(placeDid);
    return was && now - Date.parse(was.since) < this.dayMs ? was : { since: new Date(now).toISOString(), misses: [] };
  }

  /** The counters waiting on staff, told longest ago first: name, how many drivers, since when, and what was found before. */
  cases(): Array<IdMissCounterCase & { did: string }> {
    return [...this.open.keys()]
      .map((did) => {
        const c = this.open.get(did)!;
        const before = (this.steps.get(did) ?? []).filter((s) => s.act === 'seen').slice(-BEFORE_SHOWN).reverse();
        return {
          did,
          ...(c.name ? { name: c.name } : {}),
          ...(c.kind ? { kind: c.kind } : {}),
          ...(c.country ? { country: c.country } : {}),
          drivers: c.drivers,
          since: c.since,
          toldAt: c.toldAt,
          ...(c.share ? { share: c.share } : {}),
          ...(before.length ? { before } : {}),
        };
      })
      .sort((a, b) => a.toldAt.localeCompare(b.toldAt));
  }

  /**
   * A member of staff looked into a counter: what they found or did, kept with the counter's steps, which only staff see. It
   * leaves the list, and the counting starts again from nothing.
   */
  seen(placeDid: string, reason: string | undefined, by: string | undefined, now: number): void {
    const open = this.open.get(placeDid);
    if (!open) throw refused('INVALID_STATE', said('refuse.driver.idMissCounterNoneWaiting'));
    const why = reason?.trim();
    if (!why) throw refused('REASON_REQUIRED', said('refuse.driver.idMissCounterSeenWhy'));
    this.open.delete(placeDid);
    this.days.delete(placeDid);
    this.note(placeDid, { act: 'seen', at: new Date(now).toISOString(), drivers: open.drivers, ...(by ? { by } : {}), reason: why });
  }

  /** 2026-12-06 — whether this shop or hub waits on staff: the only time its number is handed out (the owner: "fix all as recommended", the second). */
  waiting(placeDid: string): boolean {
    return this.open.has(placeDid);
  }

  /**
   * 2026-12-06 — CALL THE SHOP, OR THE HUB (the owner: "fix all as recommended", the second): a member of staff was handed its
   * number to call it about what waits. Only while it waits; a step kept with its others, by who asked: never the number.
   */
  called(placeDid: string, reach: 'shop' | 'hub', by: string, now: number): void {
    const open = this.open.get(placeDid);
    if (!open) throw refused('INVALID_STATE', said('refuse.driver.idMissCounterNoneWaiting'));
    this.note(placeDid, { act: 'called', at: new Date(now).toISOString(), drivers: open.drivers, by, reach });
  }

  /**
   * A driver who closed their account: which counters typed numbers that were not theirs no longer says it was them. Each is
   * kept as somebody nobody can name, so what a counter's day counted stays as it was.
   */
  forgetDriver(driver: string): void {
    const nobody = `closed:${randomBytes(6).toString('hex')}`;
    for (const did of [...this.days.keys()]) {
      const day = this.days.get(did);
      if (!day || !(day.misses.some((m) => m.driver === driver) || day.checked?.includes(driver))) continue;
      this.days.set(did, {
        ...day,
        misses: day.misses.map((m) => (m.driver === driver ? { ...m, driver: nobody } : m)),
        ...(day.checked ? { checked: day.checked.map((d) => (d === driver ? nobody : d)) } : {}),
      });
    }
    for (const did of [...this.open.keys()]) {
      const c = this.open.get(did);
      if (c?.driverDids.includes(driver)) this.open.set(did, { ...c, driverDids: c.driverDids.map((d) => (d === driver ? nobody : d)) });
    }
  }

  /** A counter's steps, newest first: staff told, staff who looked into it, and staff handed its number to call it. */
  stepsOf(placeDid: string): IdMissCounterStep[] {
    return [...(this.steps.get(placeDid) ?? [])].reverse();
  }

  private note(did: string, step: IdMissCounterStep): void {
    this.steps.set(did, [...(this.steps.get(did) ?? []), step].slice(-STEPS_KEPT));
  }
}
