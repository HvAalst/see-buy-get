import { Injectable, Optional } from '@nestjs/common';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { isLookingAlong } from '../../foundation/auth/looking-along';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { townMergesOf, useCountsOn } from './country-checklist';
import { DriverService } from './driver.service';
import { cityOfPlace } from './fact-days';
import { townNamed } from './figures';
import { MdpService } from './mdp.service';
import { addSteps, addUse, enough, middleBand, partsOf, reasonsOf, settled, sumUse, useActOf, useClientOf, useDeviceOf, useKey, useLangOf, type UseDay, type UseFrom } from './use-days';
import { USE_KEPT_DAYS, USE_LEAST, USE_PATHS, USE_SPANS, USE_WAIT_GOOD, type UseActRow, type UseActsView, type UseApp, type UseCut, type UsePart, type UsePath, type UsePathRow, type UsePathsView, type UseReportDto } from './use-days.types';
import { VendorService } from './vendor.service';
import { WorkDaysService } from './work-days.service';

const DAY_MS = 86_400_000;
/** How long an account's country and town are remembered: asked of its record once an hour, not with every request. */
const PLACE_MS = 60 * 60 * 1000;
const PLACES_KEPT = 5_000;
/** Versions of one app told apart at a time: a made-up one at the door cannot make the counts grow without end. */
const VERSIONS_KEPT = 40;
/** The refusals that are the app's own housekeeping, not a person's trouble: a sign-in that ran out is renewed and asked again by itself. */
const QUIET_CODES: ReadonlySet<string> = new Set(['UNAUTHORIZED']);
/** The most rows one answer holds: the most refused first. */
const ROWS = 250;
/** Different errors kept of one app in one country on one day: a door open to everybody cannot be made to write a thousand. */
const FAULTS_KEPT = 60;
/** What a day's row is of. */
export type UseKind = 'act' | 'step' | 'fault' | 'wait';
/** The apps' own counting is not something people do. */
const OWN_ACTS: ReadonlySet<string> = new Set(['POST sbg/use/report', 'POST sbg/join/steps']);

/** One request, as the server saw it end (use-days.middleware.ts). */
export interface UseSeen {
  method: string;
  /** The route as written, `/v1/sbg/parcels/:id/pickup`. */
  route?: string;
  status: number;
  code?: string;
  client?: string;
  userAgent?: string;
  lang?: string;
  /** The country read off the visitor's internet address by Cloudflare; never the address. */
  readCountry?: string;
  /** The app's own switch in Settings, "Help improve the app", turned off: nothing of this phone is counted. */
  off?: boolean;
  auth?: IntrospectionResult;
}

/**
 * 2026-12-27 — HOW OUR APPS ARE USED, COUNTED (use-days.types.ts says what, and what never).
 *
 * WHERE: a signed-in shop, hub, store or driver is counted in the country and town of its own record; anybody else in the country Cloudflare read.
 * A country is counted once two of its staff switched it on (country-checklist.ts `use_counts`, off until then: the published "Your data" must say
 * it first), and where no country is known nothing is counted, since nobody could have allowed it.
 *
 * A TOWN IS NAMED ONLY WHERE TEN OR MORE of that kind of account work: "twelve refusals at the shop in Kisii" would be one shop. Under that no
 * town is written down, not even here.
 *
 * WHAT IS DONE is counted whole (asked, and refused); what is only LOOKED UP is counted when it is refused, because a screen reads a dozen things
 * for one tap. A row is changed in place and written by the store's backstop: a busy minute costs one write.
 */
@Injectable()
export class UseDaysService {
  private readonly days = new PersistentMap<string, UseDay>('use-days');
  /** The first day each version of an app was seen: `${app}|${version}`. */
  private readonly versions = new PersistentMap<string, { from: string; last: string }>('use-versions');
  private readonly places = new Map<string, { at: number; country?: string; town?: string }>();
  private towns: { at: number; of: Map<string, number> } = { at: 0, of: new Map() };
  private prunedOn = '';

  constructor(
    @Optional() private readonly agents?: AgentService,
    @Optional() private readonly mdps?: MdpService,
    @Optional() private readonly vendors?: VendorService,
    @Optional() private readonly drivers?: DriverService,
    @Optional() private readonly work?: WorkDaysService,
  ) {}

  /** A request ended: counted, or not. Never throws: a count is never worth an answer. */
  seen(r: UseSeen, now: number = Date.now()): void {
    const client = useClientOf(r.client);
    const act = useActOf(r.method, r.route);
    // 2026-12-29 — one of our staff looking along in a partner's app is no user of it.
    if (r.off || !client || isLookingAlong(r.auth) || !act || OWN_ACTS.has(act) || r.method === 'OPTIONS' || r.method === 'HEAD') return;
    const ok = r.status < 400;
    if (r.method === 'GET' && ok) return;
    if (r.code && QUIET_CODES.has(r.code)) return;
    const place = this.placeOf(r.auth, r.readCountry, now);
    if (!place.country || !useCountsOn(place.country)) return;
    addUse(this.rowOf(client.app, 'act', act, place.country, now), this.fromOf(r, client, { ...place, country: place.country }, now), ok, r.code);
  }

  /**
   * SLICES 4 AND 5 — WHAT AN APP ADDED UP BY ITSELF since it last said so: how far people got, the errors in it, and how long they waited. The door
   * is open to somebody who has not signed in yet: a sign-in is where many stop. Answers whether it is counted here at all, so that an app in a country that is not counted goes quiet.
   */
  report(r: Pick<UseSeen, 'client' | 'userAgent' | 'lang' | 'readCountry' | 'off' | 'auth'>, sums: UseReportDto, now: number = Date.now()): boolean {
    const client = useClientOf(r.client);
    if (r.off || !client || isLookingAlong(r.auth)) return false;
    const place = this.placeOf(r.auth, r.readCountry, now);
    if (!place.country || !useCountsOn(place.country)) return false;
    const from = this.fromOf(r, client, { ...place, country: place.country }, now);
    for (const got of sums.steps ?? []) {
      const [path, step] = got.step.split('/');
      const known = Object.prototype.hasOwnProperty.call(USE_PATHS, path) ? (USE_PATHS[path as UsePath] as readonly string[]) : undefined;
      if (!known || (step !== undefined && !known.includes(step)) || !(got.n || got.ok || got.codes?.length)) continue;
      addSteps(this.rowOf(client.app, 'step', got.step, place.country, now), from, got);
    }
    for (const { name, at, n } of sums.faults ?? []) {
      const row = this.faultRow(client.app, at ? `${name} ${at}` : name, place.country, now);
      if (row) addSteps(row, from, { n, ok: 0 });
    }
    for (const { what, took } of sums.waits ?? []) {
      const all = (of: readonly number[]) => of.reduce((a, b) => a + b, 0);
      if (all(took)) addSteps(this.rowOf(client.app, 'wait', what, place.country, now), from, { n: all(took), ok: all(took.slice(0, USE_WAIT_GOOD)), took });
    }
    return true;
  }

  /** How far people get, per country, app and path: the path that loses most people first, its steps in order. */
  paths(days?: number, scope: readonly string[] | null = null, now: number = Date.now()): UsePathsView {
    const { span, since, found } = this.between(days, 'step', scope, now);
    const sums = new Map([...found].map(([key, rows]) => [key, settled(sumUse(rows))] as const));
    const items: Array<UsePathRow & { lost: number }> = [];
    for (const [key, sum] of sums) {
      const [country, app, path] = key.split('|');
      if (path.includes('/')) continue;
      const cuts = (of: UseDay) => this.cutsOf(of, app);
      const steps = (USE_PATHS[path as UsePath] as readonly string[]).flatMap((step) => {
        const s = sums.get(`${country}|${app}|${path}/${step}`);
        if (!s) return [];
        const took = middleBand(s.took);
        return [{ step, ...(enough(s.n) ? { reached: s.n } : {}), ...(enough(s.n - s.ok) ? { left: s.n - s.ok } : {}), ...(took === undefined ? {} : { took }), problems: reasonsOf(s), ...cuts(s) }];
      });
      const took = middleBand(sum.took);
      items.push({ country, app: app as UseApp, path, ...(enough(sum.n) ? { begun: sum.n } : {}), ...(enough(sum.ok) ? { finished: sum.ok } : {}), ...(took === undefined ? {} : { took }), ...cuts(sum), steps, lost: sum.n - sum.ok });
    }
    items.sort((a, b) => b.lost - a.lost || (b.begun ?? 0) - (a.begun ?? 0) || `${a.path}${a.app}${a.country}`.localeCompare(`${b.path}${b.app}${b.country}`));
    return { since, days: span, least: USE_LEAST, countingIn: this.countingIn(scope), items: items.slice(0, ROWS).map(({ lost: _lost, ...row }) => row) };
  }

  private fromOf(r: Pick<UseSeen, 'userAgent' | 'lang'>, client: { app: UseApp; version?: string }, place: { country: string; town?: string }, now: number): UseFrom {
    return { ...place, device: useDeviceOf(r.userAgent), lang: useLangOf(r.lang), version: this.versionOf(client.app, client.version, now) };
  }

  /** What was refused in the last days, per country, app and act: the most refused first. Only what was refused at least once. */
  acts(days?: number, scope: readonly string[] | null = null, now: number = Date.now()): UseActsView {
    const { span, since, found } = this.between(days, 'act', scope, now);
    const items: UseActRow[] = [];
    for (const [key, rows] of found) {
      const [country, app, act] = key.split('|');
      const sum = sumUse(rows);
      const refused = sum.n - sum.ok;
      if (!refused) continue;
      const read = act.startsWith('GET ');
      items.push({
        country,
        app: app as UseApp,
        act,
        ...(!read && enough(sum.n) ? { asked: sum.n } : {}),
        ...(enough(refused) ? { refused } : {}),
        ...(read ? { read } : {}),
        reasons: reasonsOf(sum),
        ...this.cutsOf(sum, app, read),
      });
    }
    items.sort((a, b) => (b.refused ?? 0) - (a.refused ?? 0) || (b.asked ?? 0) - (a.asked ?? 0) || `${a.act}${a.app}${a.country}`.localeCompare(`${b.act}${b.app}${b.country}`));
    return { since, days: span, least: USE_LEAST, countingIn: this.countingIn(scope), items: items.slice(0, ROWS) };
  }

  /** One count four times over, one cut at a time. `read`: only what went wrong is counted, so no whole is said. */
  cutsOf(of: UseDay, app: string, read = false): Record<UseCut, UsePart[]> {
    const cut = (c: UseCut) => partsOf(of, c, { read, firstDay: (v) => this.firstDayOf(app, v) });
    return { device: cut('device'), lang: cut('lang'), version: cut('version'), town: cut('town') };
  }

  /** The moment a release of an app was first seen by this server. */
  firstDayOf(app: string, version: string): string | undefined {
    return this.versions.get(`${app}|${version}`)?.from;
  }

  /** Every row kept, with what it is of: for what compares days with days (use-health.service.ts). */
  *rows(): Iterable<{ day: string; country: string; app: UseApp; kind: UseKind; name: string; row: UseDay }> {
    for (const [key, row] of this.days.entries()) {
      const [day, country, app, kind, name] = key.split('|');
      yield { day, country, app: app as UseApp, kind: kind as UseKind, name, row };
    }
  }

  /** The days kept of one kind of thing, put together per country, app and name. */
  between(days: number | undefined, kind: string, scope: readonly string[] | null, now: number): { span: number; since: string; found: Map<string, UseDay[]> } {
    const span = (USE_SPANS as readonly number[]).includes(Number(days)) ? Number(days) : 30;
    const since = dayOf(now - (span - 1) * DAY_MS);
    const found = new Map<string, UseDay[]>();
    for (const [key, row] of this.days.entries()) {
      const [day, country, app, k, name] = key.split('|');
      if (k !== kind || day < since || (scope && !scope.includes(country))) continue;
      const id = `${country}|${app}|${name}`;
      (found.get(id) ?? found.set(id, []).get(id)!).push(row);
    }
    return { span, since, found };
  }

  /** The countries that switched counting on, of the reader's. */
  countingIn(scope: readonly string[] | null): string[] {
    const known = scope ?? [...new Set([...(this.agents?.list() ?? []).map((a) => this.agents!.countryOf(a) ?? ''), ...[...this.days.keys()].map((k) => k.split('|')[1])])];
    return [...new Set(known)].filter((c) => c && useCountsOn(c)).sort();
  }

  /** Today's row of one thing, made if there is none yet: changed in place by whoever asked for it. */
  private rowOf(app: UseApp, kind: UseKind, name: string, country: string, now: number): UseDay {
    this.prune(now);
    const key = useKey(dayOf(now), country, app, kind, name);
    const known = this.days.get(key);
    if (known) return known;
    this.days.set(key, { n: 0, ok: 0, by: {} });
    return this.days.get(key)!;
  }

  /** The row of one error, while there is room for one more kind of it today. */
  private faultRow(app: UseApp, name: string, country: string, now: number): UseDay | undefined {
    const key = useKey(dayOf(now), country, app, 'fault', name);
    if (!this.days.has(key)) {
      const like = useKey(dayOf(now), country, app, 'fault', '');
      if ([...this.days.keys()].filter((k) => k.startsWith(like)).length >= FAULTS_KEPT) return undefined;
    }
    return this.rowOf(app, 'fault', name, country, now);
  }

  /** A version by its own name while there is room for one more, and the day it was first seen. */
  private versionOf(app: UseApp, version: string | undefined, now: number): string | undefined {
    if (!version) return undefined;
    const key = `${app}|${version}`;
    const today = dayOf(now);
    const known = this.versions.get(key);
    if (known) {
      if (known.last !== today) this.versions.set(key, { ...known, last: today });
      return version;
    }
    if ([...this.versions.keys()].filter((k) => k.startsWith(`${app}|`)).length >= VERSIONS_KEPT) return undefined;
    this.versions.set(key, { from: new Date(now).toISOString(), last: today });
    return version;
  }

  /** The country and town an account works in, by its own record; else the country read off the visitor's address. */
  private placeOf(auth: IntrospectionResult | undefined, readCountry: string | undefined, now: number): { country?: string; town?: string } {
    const read = catalogueEntry(readCountry)?.code;
    if (!auth?.did) return { country: read };
    const known = this.places.get(auth.did);
    if (known && now - known.at < PLACE_MS) return { country: known.country ?? read, town: known.town };
    const own = this.recordPlace(auth.did, auth.role);
    const town = own.town && own.country && this.enoughIn(auth.role ?? '', own.country, own.town, now) ? own.town : undefined;
    if (this.places.size >= PLACES_KEPT) this.places.clear();
    this.places.set(auth.did, { at: now, country: own.country, town });
    return { country: own.country ?? read, town };
  }

  private recordPlace(did: string, role: string | undefined): { country?: string; town?: string } {
    if (role === 'agent') {
      const shop = this.agents?.find(did);
      return this.named(shop ? this.agents!.countryOf(shop) : undefined, shop);
    }
    if (role === 'mdp') {
      const hub = this.mdps?.byDid(did);
      return this.named(hub?.country, hub && { city: hub.town, location: hub.location });
    }
    if (role === 'vendor') {
      const store = this.vendors?.byDid(did);
      return { country: store?.country };
    }
    if (role === 'driver') {
      // A driver has no address of ours: the town they brought most to lately (work-days.service.ts), else their country alone.
      const at = this.work?.townOfDriver(did);
      return at?.town ? at : { country: this.drivers?.homeCountryOf(did) };
    }
    return {};
  }

  private named(country: string | undefined, at: Parameters<typeof cityOfPlace>[0] | undefined): { country?: string; town?: string } {
    if (!country || !at) return { country };
    return { country, town: townNamed(country, cityOfPlace(at, country), townMergesOf(country)) || undefined };
  }

  /** Whether ten or more accounts of this kind work in the town: counted again every hour. */
  private enoughIn(role: string, country: string, town: string, now: number): boolean {
    if (now - this.towns.at >= PLACE_MS) {
      const of = new Map<string, number>();
      const one = (kind: string, p: { country?: string; town?: string }): void => {
        if (p.country && p.town) of.set(`${kind}|${p.country}|${p.town}`, (of.get(`${kind}|${p.country}|${p.town}`) ?? 0) + 1);
      };
      for (const a of this.agents?.list() ?? []) one('agent', this.named(this.agents!.countryOf(a), a));
      for (const h of this.mdps?.list() ?? []) one('mdp', this.named(h.country, { city: h.town, location: h.location }));
      for (const at of this.work?.driverTowns() ?? []) one('driver', at);
      this.towns = { at: now, of };
    }
    return (this.towns.of.get(`${role}|${country}|${town}`) ?? 0) >= USE_LEAST;
  }

  /** Days older than the 90 kept are dropped, once a day; and a version nobody has used for as long. */
  private prune(now: number): void {
    const today = dayOf(now);
    if (this.prunedOn === today) return;
    this.prunedOn = today;
    const oldest = dayOf(now - (USE_KEPT_DAYS - 1) * DAY_MS);
    for (const key of [...this.days.keys()]) if (key.slice(0, 10) < oldest) this.days.delete(key);
    for (const [key, v] of [...this.versions.entries()]) if (v.last < oldest) this.versions.delete(key);
  }
}

export function dayOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}
