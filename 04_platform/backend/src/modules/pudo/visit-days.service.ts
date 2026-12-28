import { Injectable } from '@nestjs/common';
import { COUNTRY_CATALOGUE, catalogueEntry } from '../../foundation/countries/catalogue';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { visitCountsOn } from './country-checklist';
import { useClientOf, useDeviceOf, useLangOf } from './use-days';
import { dayOf, type UseSeen } from './use-days.service';
import { USE_KEPT_DAYS, USE_LEAST, USE_SPANS } from './use-days.types';
import { addVisits, isRobot, noVisits, numbersOf, sumVisits, visitKey, visitParts, type VisitDay, type VisitSums } from './visit-days';
import { VISIT_AT, type VisitAt, type VisitDto, type VisitRead, type VisitsView } from './visit-days.types';

const DAY_MS = 86_400_000;
/** The apps a visit to the site can start or go on in: the site itself, the Send app and the Shop app; and the Business app, where it only goes on. */
const APPS: ReadonlySet<string> = new Set(['home', 'genesis', 'agent', 'business']);

/**
 * 2026-12-28 — VISITS TO OUR SITE, COUNTED (visit-days.types.ts says what, and what never).
 *
 * WHERE: the country Cloudflare read off the visitor's internet address, and no other — also for somebody who signed up on the way, so that one visit
 * is counted in one country. A country is counted once two of its staff switched it on (country-checklist.ts `visit_counts`, off until then: the
 * published "Cookies" and "Your data" must say it first). A switch of its own, beside `use_counts`: in many countries what a website may count of its
 * visitors is a law apart from what an app may count of its users.
 *
 * WHAT IT IS GOOD FOR: steering. The door is open to everybody (use-days.controller.ts `report`), so anybody can add to it at the door's limit, and
 * nobody can take from it.
 */
@Injectable()
export class VisitDaysService {
  private readonly days = new PersistentMap<string, VisitDay>('visit-days'); // `${day}|${country}|${stage}`
  private prunedOn = '';

  /** What the site added up since it last said so. Answers whether visits are counted here at all. */
  report(r: Pick<UseSeen, 'client' | 'userAgent' | 'lang' | 'readCountry' | 'off'>, visits: readonly VisitDto[] = [], now: number = Date.now()): boolean {
    const client = useClientOf(r.client);
    const country = catalogueEntry(r.readCountry)?.code;
    if (r.off || !client || !APPS.has(client.app) || !country || !visitCountsOn(country)) return false;
    if (isRobot(r.userAgent)) return true;
    const by = { device: useDeviceOf(r.userAgent), lang: useLangOf(r.lang) };
    for (const { at, from, landed, first, as, n } of visits) {
      // Each part only where it means something: nothing was tapped yet as the page opened, and nobody is anything before they begin.
      const tapped = at !== 'open';
      const of = at === 'known' ? {} : { from, landed, ...(tapped ? { first } : {}), ...(tapped && at !== 'tap' ? { as } : {}), ...by };
      addVisits(this.rowOf(country, at, now), of, n);
    }
    return true;
  }

  /** The visits of the last days, per country, the most visited first; and all the reader's countries as one, where they have more than one. */
  read(days?: number, scope: readonly string[] | null = null, now: number = Date.now()): VisitsView {
    const span = (USE_SPANS as readonly number[]).includes(Number(days)) ? Number(days) : 30;
    const since = dayOf(now - (span - 1) * DAY_MS);
    // As many days before: only where they are all kept still.
    const from = span * 2 <= USE_KEPT_DAYS ? dayOf(now - (span * 2 - 1) * DAY_MS) : since;
    const all = { here: noVisits(), before: noVisits() };
    const here = new Map<string, VisitSums>();
    const before = new Map<string, VisitSums>();
    for (const [key, row] of this.days.entries()) {
      const [day, country, at] = key.split('|');
      if (day < from || (scope && !scope.includes(country)) || !(VISIT_AT as readonly string[]).includes(at)) continue;
      const sums = day < since ? before : here;
      sumVisits((sums.get(country) ?? sums.set(country, noVisits()).get(country)!)[at as VisitAt], row);
      sumVisits((day < since ? all.before : all.here)[at as VisitAt], row);
    }
    const items = [...here].sort(([a, x], [b, y]) => y.open.n + y.known.n - x.open.n - x.known.n || a.localeCompare(b)).map(([country, sums]) => ({ country, ...this.readOf(sums, before.get(country)) }));
    return { since, days: span, least: USE_LEAST, countingIn: this.countingIn(scope), ...(items.length > 1 ? { total: this.readOf(all.here, all.before) } : {}), items };
  }

  private readOf(sums: VisitSums, was: VisitSums | undefined): VisitRead {
    const then = was && numbersOf((at) => was[at].n, true);
    const part = (cut: Parameters<typeof visitParts>[1]) => visitParts(sums, cut);
    return {
      ...numbersOf((at) => sums[at].n, true),
      ...(sums.known.n >= USE_LEAST ? { known: sums.known.n } : {}),
      ...(then?.opened ? { before: { opened: then.opened, ...(then.finished ? { finished: then.finished } : {}) } } : {}),
      from: part('from'),
      landed: part('landed'),
      first: part('first'),
      as: part('as'),
      device: part('device'),
      lang: part('lang'),
    };
  }

  /** The countries that switched it on, of the reader's. */
  countingIn(scope: readonly string[] | null): string[] {
    return (scope ?? COUNTRY_CATALOGUE.map((c) => c.code)).filter((c) => visitCountsOn(c)).sort();
  }

  /** Today's row, made if there is none yet: changed in place, and written by the store's backstop (PersistentMap). */
  private rowOf(country: string, at: VisitAt, now: number): VisitDay {
    this.prune(now);
    const key = visitKey(dayOf(now), country, at);
    if (!this.days.has(key)) this.days.set(key, { n: 0, by: {} });
    return this.days.get(key)!;
  }

  /** Days older than the 90 kept are dropped, once a day. */
  private prune(now: number): void {
    const today = dayOf(now);
    if (this.prunedOn === today) return;
    this.prunedOn = today;
    const oldest = dayOf(now - (USE_KEPT_DAYS - 1) * DAY_MS);
    for (const key of [...this.days.keys()]) if (key.slice(0, 10) < oldest) this.days.delete(key);
  }
}
