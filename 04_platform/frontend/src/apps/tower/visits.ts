import type { MessageKey } from '../../shared/i18n';
import { KIND_LABEL } from './signupSteps';

/*
 * 2026-12-28 — THE VISITS TO OUR SITE, READ (backend visit-days.types.ts; the owner: "are we able to build a tracker to see what new visitors click
 * first on our site and the conversion rate to sign up?"). How many visits came how far, and the same by where they came from, by the first page, by
 * the first tap, by what they signed up as, by device and by language: one cut at a time. Counts, and nobody in them.
 */

/** How many came how far. Each is absent under ten. */
export interface VisitNumbers {
  opened?: number;
  tapped?: number;
  began?: number;
  finished?: number;
  booked?: number;
}
export interface VisitPart extends VisitNumbers {
  name: string;
}
export const VISIT_CUTS = ['from', 'landed', 'first', 'as', 'device', 'lang'] as const;
export type VisitCut = (typeof VISIT_CUTS)[number];
export interface VisitRead extends VisitNumbers, Record<VisitCut, VisitPart[]> {
  known?: number;
  before?: { opened?: number; finished?: number };
}
export interface VisitsView {
  since: string;
  days: number;
  least: number;
  countingIn: string[];
  total?: VisitRead;
  items: Array<VisitRead & { country: string }>;
}

/** How far a visit can come, in order, with the words for it. */
export const VISIT_STAGES = [
  ['opened', 'tower.visits.stage.open'],
  ['tapped', 'tower.visits.stage.tap'],
  ['began', 'tower.visits.stage.begin'],
  ['finished', 'tower.visits.stage.finish'],
  ['booked', 'tower.visits.stage.book'],
] as const satisfies ReadonlyArray<readonly [keyof VisitNumbers, MessageKey]>;

/** The parts of a cut, in words. A name a newer server added stands under "something else": never shown as a code. */
export const PART_LABEL: Record<'from' | 'landed' | 'first' | 'as', Record<string, MessageKey>> = {
  from: {
    search: 'tower.visits.from.search',
    ai: 'tower.visits.from.ai',
    social: 'tower.visits.from.social',
    site: 'tower.visits.from.site',
    invite: 'tower.visits.from.invite',
    poster: 'tower.visits.from.poster',
    ad: 'tower.visits.from.ad',
    icon: 'tower.visits.from.icon',
    direct: 'tower.visits.from.direct',
    again: 'tower.visits.notKnown',
  },
  landed: {
    front: 'tower.visits.landed.front',
    send: 'tower.visits.landed.send',
    shop: 'tower.visits.landed.shop',
    join: 'tower.visits.landed.join',
    help: 'tower.visits.landed.help',
    town: 'tower.visits.landed.town',
    directory: 'tower.visits.landed.directory',
    about: 'tower.visits.landed.about',
    profile: 'tower.visits.landed.profile',
    other: 'tower.visits.landed.other',
    again: 'tower.visits.notKnown',
  },
  first: {
    send: 'tower.visits.tap.send',
    track: 'tower.visits.tap.track',
    agents: 'tower.visits.tap.agents',
    verify: 'tower.visits.tap.verify',
    earn: 'tower.visits.tap.earn',
    business: 'tower.visits.tap.business',
    price: 'tower.visits.tap.price',
    near: 'tower.visits.tap.near',
    journey: 'tower.visits.tap.journey',
    'join-pudo': 'tower.visits.tap.join-pudo',
    'join-driver': 'tower.visits.tap.join-driver',
    'join-mdp': 'tower.visits.tap.join-mdp',
    'join-vendor': 'tower.visits.tap.join-vendor',
    'join-fleet': 'tower.visits.tap.join-fleet',
    roles: 'tower.visits.tap.roles',
    question: 'tower.visits.tap.question',
    help: 'tower.visits.tap.help',
    freight: 'tower.visits.tap.freight',
    signin: 'tower.visits.tap.signin',
    language: 'tower.visits.tap.language',
    install: 'tower.visits.tap.install',
    foot: 'tower.visits.tap.foot',
    start: 'tower.visits.tap.start',
    measure: 'tower.visits.tap.measure',
    how: 'tower.visits.tap.how',
    page: 'tower.visits.tap.page',
    other: 'tower.visits.tap.other',
    again: 'tower.visits.notKnown',
  },
  as: { ...KIND_LABEL, sender: 'tower.visits.as.sender', business: 'tower.visits.as.business' },
};
const ELSE: Record<keyof typeof PART_LABEL, MessageKey> = { from: 'tower.visits.from.site', landed: 'tower.visits.landed.other', first: 'tower.visits.tap.other', as: 'tower.visits.notKnown' };
export const partLabel = (cut: keyof typeof PART_LABEL, name: string): MessageKey => PART_LABEL[cut][name] ?? ELSE[cut];

/** What is read: one country, or all of the reader's together. Nothing where that country had no visits. */
export function readOf(view: VisitsView | null, country: string): VisitRead | null {
  const items = Array.isArray(view?.items) ? view.items : [];
  return (country ? items.find((r) => r.country === country) : (view?.total ?? items[0])) ?? null;
}

/** The countries a reader can pick: where it is counted, and where it was. */
export const countriesOf = (view: VisitsView | null): string[] => [...new Set([...(view?.countingIn ?? []), ...(view?.items ?? []).map((r) => r.country)])];

/** The share of the visits: nothing where either number is under ten. */
export const shareOf = (n: number | undefined, of: number | undefined): number | null => (n !== undefined && of ? Math.min(1, n / of) : null);

/**
 * How far chance alone may have put the share from the true one: 95 times in 100 the true share lies between the two (Wilson's interval, which stays
 * right for small shares, unlike the plain one that goes under nothing).
 */
export function rangeOf(n: number, of: number): { low: number; high: number } {
  const z = 1.96;
  const p = Math.min(1, n / of);
  const wide = 1 + (z * z) / of;
  const mid = p + (z * z) / (2 * of);
  const half = z * Math.sqrt((p * (1 - p)) / of + (z * z) / (4 * of * of));
  return { low: Math.max(0, (mid - half) / wide), high: Math.min(1, (mid + half) / wide) };
}

/** Under so many visits two versions of a page cannot be told apart: from 3% to 4% takes some five thousand of each. */
export const COMPARE_LEAST = 5000;
