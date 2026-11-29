import { Inject, Injectable, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { customsBorderBetween, unionBetween } from '../../foundation/countries/customs-union';
import { GlosError } from '../../foundation/http/glos-error';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { BorderRuleService } from './border-rules.service';
import type { Freight } from './dispatch.types';
import {
  MAX_PLACE_NAME,
  MIN_MEASURED_CROSSINGS,
  PASSAGE_KINDS,
  WAIT_WINDOW_DAYS,
  type BorderWait,
  type BorderWaitRow,
  type LoadArrival,
  type LoadCrossing,
  type LoadPassage,
  type LoadPassageForDriver,
  type LoadPassageView,
  type PassageKind,
  type PassageSeals,
} from './load-passage.types';
import { whenSeen } from './observed-at';
import { BORDER_DWELL_H, HANDOVER_BUFFER_H, VEHICLE_SPEED_KMH } from './pudo.config';
import type { LaneDrive } from './lane-times';
import type { GeoPoint } from './pudo.types';
import { ROUTER, type Router } from './router';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { codeSaid } from './notice-words/codes';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/**
 * A LOAD AT A BORDER OR A HUB, said by the driver carrying it (load-passage.types.ts; round 14).
 *
 * Keeps the steps, beside the load; judges each new one against the load and the steps before it; measures each post's
 * wait from the loads that cleared it; and says, for a load that crosses a border, where it has got to and when it is
 * expected — from what the driver said, never from the clock.
 */
@Injectable()
export class LoadPassageService {
  private readonly passages = new PersistentMap<string, LoadPassage>('load-passages');
  /**
   * The steps by load, and the cleared crossings by their two countries: a Loads screen asks for every row's steps and
   * every crossing's wait, and reading the whole store for each would grow with everything ever said. Built on first use
   * from the store (it is this process's own: one writer per database), kept up to date as steps are said.
   */
  private index?: { byLoad: Map<string, LoadPassage[]>; clearedByPair: Map<string, LoadPassage[]> };

  constructor(
    @Inject(ROUTER) private readonly router: Router,
    // The posts each crossing has on record, for the driver to choose from. Optional so the specs that build this by hand
    // keep working; without it the driver names the post.
    @Optional() private readonly borders?: BorderRuleService,
  ) {}

  /** Every step said on a load, in the order it happened. */
  of(freightId: string): LoadPassage[] {
    return [...(this.indexed().byLoad.get(freightId) ?? [])];
  }

  /** The steps as anybody but the driver reads them. */
  views(freightId: string): LoadPassageView[] {
    return this.of(freightId).map(viewOf);
  }

  /**
   * THE DRIVER SAYS A STEP on the load they carry, while it is on the road. Refused before anything is kept, in words
   * the driver can act on: not their load, not on the road, a border on a load that stays in one country, a second
   * border before the first is cleared, cleared without being at one, a post or a hub not named.
   *
   * A tap sent twice — the phone did not hear the answer and sent it again — is the same step, not a second one: the
   * same as the last step said, at the same place, is answered as it was.
   */
  record(
    f: Freight,
    driverDid: string,
    input: { kind: PassageKind; post?: string; hub?: string; location?: GeoPoint; observedAt?: string },
    now: number = Date.now(),
    // The last word before the step is kept: anything else that must hold (the seals, round 15) is asked here, after every
    // check of the step and before it is written — so a refusal there keeps nothing, and a tap sent twice asks it nothing.
    vet?: () => PassageSeals | undefined,
  ): { passage: LoadPassage; replayed: boolean } {
    if (f.claimedBy !== driverDid) throw refused('FORBIDDEN', said('refuse.loadPassage.thisFreightWasClaimedBy'));
    if (f.status !== 'in_transit') throw refused('INVALID_STATE', said('refuse.loadPassage.freightIsABorderOr', { status: codeSaid('freight', f.status) }));
    if (!PASSAGE_KINDS.includes(input.kind)) throw refused('INVALID_INPUT', said('refuse.loadPassage.sayWhatItIsAt'));
    const before = this.of(f.freightId);
    const last = before[before.length - 1];
    const open = openCrossing(before);
    const post = placeName(input.post);
    const hub = placeName(input.hub);

    const sameAsLast =
      last &&
      last.kind === input.kind &&
      (input.kind === 'cleared_border' || (input.kind === 'at_border' && post != null && fold(post) === last.postKey) || (input.kind === 'at_hub' && hub != null && fold(hub) === fold(last.hub ?? '')));
    if (sameAsLast) return { passage: last, replayed: true };

    const location = input.location && validPoint(input.location) ? { lat: input.location.lat, lng: input.location.lng } : undefined;
    if (input.location && !location) throw refused('INVALID_INPUT', said('refuse.loadPassage.whereThePhoneWasIs'), { field: 'location' });

    const crossing = crossingCountries(f);
    let step: Pick<LoadPassage, 'post' | 'postKey' | 'from' | 'to' | 'hub'>;
    if (input.kind === 'at_border') {
      if (!crossing) {
        // 2026-11-22 — between EU countries there is no post to stop at (BG-2).
        if (unionBetween(f.pickupCountry, f.destCountry)) throw refused('INVALID_STATE', said('refuse.loadPassage.thisLoadGoesFromTo', { pickupCountry: f.pickupCountry, destCountry: f.destCountry }));
        throw refused('INVALID_STATE', said('refuse.loadPassage.thisLoadStaysInOne'));
      }
      if (open) throw refused('INVALID_STATE', said('refuse.loadPassage.itIsAtAlreadySay', { post: open.post }));
      if (!post) throw refused('FIELD_REQUIRED', said('refuse.loadPassage.sayWhichBorderPostIt'), { field: 'post' });
      // A post on record keeps the name it is recorded under, however the driver spelt it; any other, the driver's words.
      const named = this.postsFor(crossing.from, crossing.to).find((n) => fold(n) === fold(post)) ?? post;
      step = { post: named, postKey: fold(named), from: crossing.from, to: crossing.to };
    } else if (input.kind === 'cleared_border') {
      if (!open) throw refused('INVALID_STATE', said('refuse.loadPassage.itIsNotAtA'));
      step = { post: open.post, postKey: open.postKey, from: open.from, to: open.to };
    } else {
      if (!hub) throw refused('FIELD_REQUIRED', said('refuse.loadPassage.nameTheHubItIs'), { field: 'hub' });
      step = { hub };
    }

    // Dated when the driver said it, within reason — and never before what was already said about the load, nor before it
    // was picked up: the order of its steps is part of what they mean.
    const seen = whenSeen(input.observedAt, now);
    const floor = Math.max(Date.parse(f.pickedUpAt ?? '') || 0, last ? Date.parse(last.at) : 0);
    const atMs = Math.max(seen.at, floor);
    const seals = vet?.();
    const passage: LoadPassage = {
      passageId: `lp_${randomBytes(8).toString('hex')}`,
      freightId: f.freightId,
      kind: input.kind,
      ...step,
      at: new Date(atMs).toISOString(),
      ...(seen.receivedAt ? { receivedAt: seen.receivedAt } : {}),
      by: driverDid,
      ...(location ? { location } : {}),
      ...(input.kind === 'cleared_border' && open ? { waitedMin: Math.max(0, Math.round((atMs - Date.parse(open.at)) / 60_000)) } : {}),
      ...(seals ? { seals } : {}),
    };
    this.passages.set(passage.passageId, passage);
    this.remember(passage);
    return { passage, replayed: false };
  }

  /**
   * HOW LONG A CROSSING TAKES. For a post: the median of the loads that cleared it on this crossing in the last ninety
   * days, once there are enough of them — else the standard four hours, said as such. For the crossing as a whole, before
   * the load is at a post: its one recorded post's, where it has only one; else every post's crossings together, once
   * there are enough; else the standard.
   */
  waitFor(from: string, to: string, post?: string, now: number = Date.now()): BorderWait {
    const cleared = this.clearedOn(from, to, now);
    const named = post ?? this.onlyPost(from, to);
    if (named) {
      const mine = cleared.filter((p) => p.postKey === fold(named));
      if (mine.length >= MIN_MEASURED_CROSSINGS) return { from, to, post: named, hours: hoursOf(median(mine.map((p) => p.waitedMin!))), basis: 'measured', crossings: mine.length };
      return { from, to, post: named, hours: BORDER_DWELL_H, basis: 'standard' };
    }
    if (cleared.length >= MIN_MEASURED_CROSSINGS) {
      const posts = new Map(cleared.map((p) => [p.postKey!, p.post!]));
      return { from, to, hours: hoursOf(median(cleared.map((p) => p.waitedMin!))), basis: 'measured', crossings: cleared.length, posts: [...posts.values()].sort() };
    }
    return { from, to, hours: BORDER_DWELL_H, basis: 'standard' };
  }

  /**
   * A LOAD THAT CROSSES A BORDER, where it has got to and when it is expected. The expectation starts from the last step
   * the driver said (or the pickup): from there, the drive to its destination and whatever of the wait is still ahead.
   * Where the phone's position was not given, the last place known stands in — it can only make the drive longer.
   */
  crossingOf(f: Freight, now: number = Date.now(), drive?: LaneDrive): LoadCrossing | undefined {
    const countries = crossingCountries(f);
    if (!countries) return undefined;
    const steps = this.of(f.freightId);
    const open = openCrossing(steps);
    const cleared = [...steps].reverse().find((p) => p.kind === 'cleared_border');
    const state = open ? 'at_post' : cleared ? 'cleared' : 'ahead';
    const wait = this.waitFor(countries.from, countries.to, open?.post ?? cleared?.post, now);

    let expectedAt: string | undefined;
    let pace: LaneDrive | undefined;
    if (f.status === 'in_transit' && f.destLocation && f.pickedUpAt) {
      const last = steps[steps.length - 1];
      const fromMs = last ? Date.parse(last.at) : Date.parse(f.pickedUpAt);
      const place = [...steps].reverse().find((p) => p.location)?.location ?? f.pickupLocation;
      // Round 21 — at the pace its lane's own trips kept, where enough were measured; else the standard, as before.
      pace = drive ?? { kmh: VEHICLE_SPEED_KMH[f.carriage?.vehicleClass === 'truck' ? 'truck' : 'bus'], basis: 'standard' };
      const driveMs = (this.router.roadKm(place, f.destLocation) / pace.kmh) * HOUR_MS;
      const waitMs = wait.hours * HOUR_MS;
      const waitAheadMs = state === 'ahead' ? waitMs : state === 'at_post' ? Math.max(0, waitMs - (fromMs - Date.parse(open!.at))) : 0;
      if (Number.isFinite(fromMs) && Number.isFinite(driveMs)) expectedAt = new Date(fromMs + driveMs + waitAheadMs).toISOString();
    }
    return {
      state,
      from: countries.from,
      to: countries.to,
      ...(open ? { post: open.post, since: open.at } : cleared ? { post: cleared.post, clearedAt: cleared.at, ...(cleared.waitedMin != null ? { waitedMin: cleared.waitedMin } : {}) } : wait.post ? { post: wait.post } : {}),
      wait,
      ...(expectedAt ? { expectedAt, ...(pace ? { drive: pace } : {}) } : {}),
    };
  }

  /**
   * ROUND 26 — A LOAD IN ONE COUNTRY, when it is expected (load-passage.types LoadArrival). The same start as a crossing's
   * — the last step its driver said, or the pickup, from the last place known — and the same pace; with no border to wait
   * at, and the half hour at the door added where the pace is the standard, which counts the road alone. Nothing for a
   * load that crosses a border (crossingOf promises it), nor after a door nobody answered: that drive is behind it, and
   * the next try is the carrier's to say.
   */
  arrivalOf(f: Freight, drive?: LaneDrive): LoadArrival | undefined {
    if (crossingCountries(f) || f.status !== 'in_transit' || !f.destLocation || !f.pickedUpAt || f.deliveryAttempts?.length) return undefined;
    const steps = this.of(f.freightId);
    const last = steps[steps.length - 1];
    const fromMs = last ? Date.parse(last.at) : Date.parse(f.pickedUpAt);
    const place = [...steps].reverse().find((p) => p.location)?.location ?? f.pickupLocation;
    const pace = drive ?? { kmh: VEHICLE_SPEED_KMH[f.carriage?.vehicleClass === 'truck' ? 'truck' : 'bus'], basis: 'standard' as const };
    const doorMin = pace.basis === 'standard' ? Math.round(HANDOVER_BUFFER_H * 60) : 0;
    const at = fromMs + (this.router.roadKm(place, f.destLocation) / pace.kmh) * HOUR_MS + doorMin * 60_000;
    if (!Number.isFinite(at)) return undefined;
    return { expectedAt: new Date(at).toISOString(), drive: pace, ...(doorMin ? { doorMin } : {}) };
  }

  /** Round 21 — the minutes a load's driver said it waited at border posts: taken out of the trip's pace. */
  waitedMinOf(freightId: string): number {
    return this.of(freightId).reduce((sum, p) => sum + (p.kind === 'cleared_border' ? (p.waitedMin ?? 0) : 0), 0);
  }

  /** What the driver's app needs to say the next step on a load it carries. */
  forDriver(f: Freight, now: number = Date.now()): LoadPassageForDriver {
    const countries = crossingCountries(f);
    const steps = this.of(f.freightId);
    const open = openCrossing(steps);
    const last = steps[steps.length - 1];
    return {
      crosses: Boolean(countries),
      ...(countries ? { from: countries.from, to: countries.to } : {}),
      posts: countries ? this.postsFor(countries.from, countries.to) : [],
      ...(open && countries ? { atPost: { post: open.post!, since: open.at, wait: this.waitFor(countries.from, countries.to, open.post, now) } } : {}),
      ...(last ? { last: viewOf(last) } : {}),
    };
  }

  /** Every post's measured wait, for staff: the loads that cleared it in the last ninety days. */
  board(now: number = Date.now()): BorderWaitRow[] {
    const since = now - WAIT_WINDOW_DAYS * DAY_MS;
    const groups = new Map<string, LoadPassage[]>();
    for (const list of this.indexed().clearedByPair.values()) {
      for (const p of list) {
        if (Date.parse(p.at) < since) continue;
        const key = `${p.from}|${p.to}|${p.postKey}`;
        groups.set(key, [...(groups.get(key) ?? []), p]);
      }
    }
    return [...groups.values()]
      .map((list) => {
        const latest = list.reduce((a, b) => (b.at > a.at ? b : a));
        return {
          from: latest.from!,
          to: latest.to!,
          post: latest.post!,
          hours: hoursOf(median(list.map((p) => p.waitedMin!))),
          crossings: list.length,
          measured: list.length >= MIN_MEASURED_CROSSINGS,
          longestHours: hoursOf(Math.max(...list.map((p) => p.waitedMin!))),
          lastClearedAt: latest.at,
        };
      })
      .sort((a, b) => `${a.from}${a.to}${a.post}`.localeCompare(`${b.from}${b.to}${b.post}`));
  }

  /** The posts a crossing has on record, by name. */
  postsFor(from: string, to: string): string[] {
    return (this.borders?.ruleFor(from, to)?.crossings ?? []).map((c) => c.name).filter(Boolean);
  }

  private onlyPost(from: string, to: string): string | undefined {
    const posts = this.postsFor(from, to);
    return posts.length === 1 ? posts[0] : undefined;
  }

  private clearedOn(from: string, to: string, now: number): LoadPassage[] {
    const since = now - WAIT_WINDOW_DAYS * DAY_MS;
    return (this.indexed().clearedByPair.get(`${from}|${to}`) ?? []).filter((p) => Date.parse(p.at) >= since);
  }

  private indexed(): NonNullable<LoadPassageService['index']> {
    if (!this.index) {
      this.index = { byLoad: new Map(), clearedByPair: new Map() };
      for (const p of [...this.passages.values()].sort((a, b) => a.at.localeCompare(b.at))) this.remember(p);
    }
    return this.index;
  }

  /** A step added to the index. Not built yet: nothing to do — building it reads the store, this step included. */
  private remember(p: LoadPassage): void {
    const index = this.index;
    if (!index) return;
    // Said in order (record() dates a step no earlier than the one before it), so appending keeps each load's steps in order.
    index.byLoad.set(p.freightId, [...(index.byLoad.get(p.freightId) ?? []), p]);
    if (p.kind === 'cleared_border' && p.waitedMin != null) {
      const pair = `${p.from}|${p.to}`;
      index.clearedByPair.set(pair, [...(index.clearedByPair.get(pair) ?? []), p]);
    }
  }
}

/** The two countries a load crosses between, where customs stand between them: not two EU countries (2026-11-22, BG-2), where
 *  nobody waits at a post, and the load is expected as one in one country is. */
export function crossingCountries(f: Pick<Freight, 'pickupCountry' | 'destCountry'>): { from: string; to: string } | undefined {
  return f.pickupCountry && f.destCountry && customsBorderBetween(f.pickupCountry, f.destCountry) ? { from: f.pickupCountry, to: f.destCountry } : undefined;
}

/** The post a load is at now: the last it arrived at and has not cleared. */
function openCrossing(steps: LoadPassage[]): LoadPassage | undefined {
  let open: LoadPassage | undefined;
  for (const p of steps) {
    if (p.kind === 'at_border') open = p;
    else if (p.kind === 'cleared_border') open = undefined;
  }
  return open;
}

export function viewOf(p: LoadPassage): LoadPassageView {
  return { kind: p.kind, ...(p.post ? { post: p.post } : {}), ...(p.hub ? { hub: p.hub } : {}), at: p.at, ...(p.waitedMin != null ? { waitedMin: p.waitedMin } : {}), ...(p.seals ? { seals: p.seals } : {}) };
}

function placeName(raw: string | undefined): string | undefined {
  const s = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
  return s ? s.slice(0, MAX_PLACE_NAME) : undefined;
}

function fold(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

function validPoint(p: GeoPoint): boolean {
  return Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Minutes as hours, to the tenth. */
function hoursOf(minutes: number): number {
  return Math.round((minutes / 60) * 10) / 10;
}
