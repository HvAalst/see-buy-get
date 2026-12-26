import { Injectable, Optional } from '@nestjs/common';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { PresenceService } from '../../foundation/presence/presence.service';
import type { PresenceLevel } from '../../foundation/presence/presence.types';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { CarrierPermitService } from './carrier-permit.service';
import { COUNTRY_PAYMENT_FACTS } from './country-payment.facts';
import {
  FEE_CEILING_PCT,
  FIGURES_OLD_DAYS,
  type CountryPaymentCard,
  type CountryPaymentCards,
  type CountryPaymentChange,
  type CountryPaymentFacts,
  type CountryPayWay,
  type LicenceState,
  type PayWayChosen,
  type PayWayFact,
} from './country-payment.types';
import { FactDaysService } from './fact-days.service';
import { refused } from './notice-words/refuse';
import { number, said, type Shown } from './notice-words/say';

const DAY = 86_400_000;
const round2 = (n: number): number => Math.round(n * 100) / 100;
/** Fewer than these, and what was sold says nothing about the usual parcel yet. */
export const ENOUGH_PARCELS = 10;
const CHANGES_KEPT = 50;

/** What is connected in this code today, beyond a carrier's own number or code, which works everywhere. By the way's id in the facts. */
const BUILT = new Set(['mollie', 'mollie-connect', 'mpesa-paybill']);

/** What staff said about a country, over what was researched. */
interface KeptCard {
  country: string;
  ways: Record<string, PayWayFact & { by: string; at: string }>;
  chosen: Record<string, PayWayChosen>;
  ceilingPct?: number;
  licence?: LicenceState;
  licenceNote?: string;
  changes: CountryPaymentChange[];
}

/** What a way costs whoever is paid on this amount; nothing where nobody publishes the fee. */
export function costOf(w: Pick<PayWayFact, 'pct' | 'fixed' | 'freeUpTo' | 'least' | 'most'>, amount: number): number | undefined {
  if (w.pct === undefined && w.fixed === undefined) return undefined;
  if (w.freeUpTo !== undefined && amount <= w.freeUpTo) return 0;
  const fee = Math.max((amount * (w.pct ?? 0)) / 100 + (w.fixed ?? 0), w.least ?? 0);
  return round2(w.most !== undefined ? Math.min(fee, w.most) : fee);
}

/** 2026-12-26 — the card of each country's payments (country-payment.types.ts says what it is for). */
@Injectable()
export class CountryPaymentService {
  private readonly cards = new PersistentMap<string, KeptCard>('country-payments');

  constructor(
    private readonly presence: PresenceService,
    @Optional() private readonly permits?: CarrierPermitService,
    @Optional() private readonly facts?: FactDaysService,
  ) {
    this.presence.askLawyerFirst((country) => this.waitsForTheLawyer(country));
  }

  /** A country under sanctions where nobody wrote down yet that the lawyer sees no objection. */
  waitsForTheLawyer(country: string): boolean {
    const code = country.toUpperCase();
    return Boolean(this.factsOf(code)?.lawyerFirst) && this.cards.get(code)?.licence !== 'clear';
  }

  /** Every country that was researched, that staff wrote about, or that is switched on. */
  all(now: number = Date.now()): CountryPaymentCards {
    const codes = new Set([...COUNTRY_PAYMENT_FACTS.map((f) => f.country), ...this.cards.keys(), ...this.presence.list().filter((p) => p.level !== 'observed').map((p) => p.jurisdiction)]);
    return { countries: [...codes].filter((c) => catalogueEntry(c)).sort().map((c) => this.cardOf(c, now)) };
  }

  cardOf(country: string, now: number = Date.now()): CountryPaymentCard {
    const code = this.known(country);
    const facts = this.factsOf(code);
    const kept = this.cards.get(code);
    const currency = (catalogueEntry(code) as { currency: string }).currency;
    const level = this.presence.resolve(code).level;
    const sold = this.usualParcel(code, currency, now);
    const parcel = sold?.price ?? facts?.example ?? 0;
    const ceilingPct = kept?.ceilingPct ?? FEE_CEILING_PCT;
    const ways = this.waysOf(facts, kept).map((w): CountryPayWay => {
      const cost = parcel > 0 ? costOf(w, parcel) : undefined;
      const costPct = cost === undefined ? undefined : round2((cost / parcel) * 100);
      const edit = kept?.ways[w.id];
      const chosen = kept?.chosen[w.id];
      return {
        id: w.id,
        name: w.name,
        step: w.step,
        ...(w.pct !== undefined ? { pct: w.pct } : {}),
        ...(w.fixed !== undefined ? { fixed: w.fixed } : {}),
        ...(w.freeUpTo !== undefined ? { freeUpTo: w.freeUpTo } : {}),
        ...(w.least !== undefined ? { least: w.least } : {}),
        ...(w.most !== undefined ? { most: w.most } : {}),
        ...(w.monthly !== undefined ? { monthly: w.monthly } : {}),
        ...(w.payer !== undefined ? { payer: w.payer } : {}),
        several: Boolean(w.several),
        from: w.from,
        ...(w.link ? { link: w.link } : {}),
        ...(w.note ? { note: w.note } : {}),
        ...(cost !== undefined ? { cost, costPct } : {}),
        // A fee nobody publishes is not a cheap one: it is asked for, or the choice says why it goes without.
        over: costPct === undefined ? w.step !== 1 : costPct > ceilingPct,
        built: w.step === 1 || BUILT.has(w.id),
        ...(chosen ? { chosen } : {}),
        ...(edit ? { editedBy: edit.by, editedAt: edit.at } : {}),
        added: Boolean(edit && !facts?.ways.some((f) => f.id === w.id)),
      };
    });
    const readOn = [facts?.readOn, ...Object.values(kept?.ways ?? {}).map((w) => w.at.slice(0, 10))].filter(Boolean).sort().pop();
    return {
      country: code,
      currency,
      level,
      paid: paidThere(level),
      parcel,
      parcelsCounted: sold?.count ?? 0,
      ceilingPct,
      carriersWithOwn: (this.permits?.givenIn(code) ?? []).filter((e) => {
        const s = this.permits?.straightOf(e.entityId, now);
        return Boolean(s?.payTo || s?.payCode);
      }).length,
      ways: ways.sort((a, b) => a.step - b.step || (a.costPct ?? 999) - (b.costPct ?? 999)),
      licence: kept?.licence ?? 'not_asked',
      ...(kept?.licenceNote ? { licenceNote: kept.licenceNote } : {}),
      lawyerFirst: Boolean(facts?.lawyerFirst),
      ...(readOn ? { readOn } : {}),
      old: Boolean(readOn && now - Date.parse(readOn) > FIGURES_OLD_DAYS * DAY),
      changes: [...(kept?.changes ?? [])].reverse(),
    };
  }

  /** A figure corrected, or a way added: with who and when, and read again from today. */
  setWay(country: string, id: string, input: Omit<PayWayFact, 'id' | 'from'>, by: string, now: number = Date.now()): CountryPaymentCard {
    const code = this.known(country);
    if (!/^[a-z0-9][a-z0-9-]{1,59}$/.test(id)) throw refused('VALIDATION_FAILED', said('refuse.countryPay.noSuchWay'), { field: 'id' });
    if (input.least !== undefined && input.most !== undefined && input.least > input.most) throw refused('VALIDATION_FAILED', said('refuse.countryPay.leastOverMost'), { field: 'most' });
    const known = input.pct !== undefined || input.fixed !== undefined;
    if (known && !input.link) throw refused('FIELD_REQUIRED', said('refuse.countryPay.sayWhereRead'), { field: 'link' });
    const kept = this.keptOf(code);
    const { name, step, pct, fixed, freeUpTo, least, most, monthly, payer, several, link } = input;
    const note = input.note?.trim() || undefined;
    const at = new Date(now).toISOString();
    const way = { id, name: name.trim(), step, pct, fixed, freeUpTo, least, most, monthly, payer, several, link, note, from: known ? ('official' as const) : ('not_found' as const), by, at };
    this.keep({ ...kept, ways: { ...kept.ways, [id]: way } }, { at, by, what: 'way', name: way.name });
    return this.cardOf(code, now);
  }

  /** A way staff added is taken off; what was researched goes back to what was read. */
  removeWay(country: string, id: string, by: string, now: number = Date.now()): CountryPaymentCard {
    const code = this.known(country);
    const kept = this.keptOf(code);
    const way = kept.ways[id];
    if (!way) throw refused('NOT_FOUND', said('refuse.countryPay.noSuchWay'));
    const { [id]: _gone, ...ways } = kept.ways;
    const stays = this.factsOf(code)?.ways.some((f) => f.id === id);
    const { [id]: _was, ...others } = kept.chosen;
    this.keep({ ...kept, ways, chosen: stays ? kept.chosen : others }, { at: new Date(now).toISOString(), by, what: 'removed', name: way.name });
    return this.cardOf(code, now);
  }

  /** Decided on, or no longer. Over the ceiling, or with a fee nobody publishes, only with why. */
  choose(country: string, id: string, on: boolean, reason: string | undefined, by: string, now: number = Date.now()): CountryPaymentCard {
    const card = this.cardOf(country, now);
    const way = card.ways.find((w) => w.id === id);
    if (!way) throw refused('NOT_FOUND', said('refuse.countryPay.noSuchWay'));
    if (Boolean(way.chosen) === on) return card;
    const why = reason?.trim();
    if (on && this.waitsForTheLawyer(card.country)) throw refused('INVALID_STATE', said('refuse.countryPay.lawyerFirst'));
    if (on && way.over && (why ?? '').length < 10) throw refused('FIELD_REQUIRED', way.costPct === undefined ? said('refuse.countryPay.feeUnknown', { name: way.name }) : said('refuse.countryPay.overCeiling', { name: way.name, pct: figure(way.costPct), ceiling: figure(card.ceilingPct) }), { field: 'reason' });
    const at = new Date(now).toISOString();
    const kept = this.keptOf(card.country);
    const { [id]: _was, ...others } = kept.chosen;
    this.keep({ ...kept, chosen: on ? { ...others, [id]: { by, at, ...(why ? { reason: why } : {}) } } : others }, { at, by, what: on ? 'chosen' : 'unchosen', name: way.name, ...(why ? { note: why } : {}) });
    return this.cardOf(card.country, now);
  }

  /** The most a way may cost there without a reason, and what the lawyer said. */
  setCard(country: string, input: { ceilingPct?: number; licence?: LicenceState; licenceNote?: string }, by: string, now: number = Date.now()): CountryPaymentCard {
    const code = this.known(country);
    let kept = this.keptOf(code);
    const at = new Date(now).toISOString();
    const note = input.licenceNote?.trim();
    const answered = Boolean(input.licence && (input.licence !== (kept.licence ?? 'not_asked') || (note ?? '') !== (kept.licenceNote ?? '')));
    // "The lawyer answered" is only as good as what they answered: written down, for whoever reads it next year. Refused before anything is kept.
    if (answered && (input.licence === 'clear' || input.licence === 'needed') && (note ?? '').length < 10) throw refused('FIELD_REQUIRED', said('refuse.countryPay.sayWhatTheLawyerSaid'), { field: 'licenceNote' });
    if (input.ceilingPct !== undefined && input.ceilingPct !== (kept.ceilingPct ?? FEE_CEILING_PCT)) {
      kept = this.keep({ ...kept, ceilingPct: round2(input.ceilingPct) }, { at, by, what: 'ceiling', note: `${round2(input.ceilingPct)}%` });
    }
    if (input.licence && answered) {
      this.keep({ ...kept, licence: input.licence, licenceNote: note || undefined }, { at, by, what: 'licence', name: input.licence, ...(note ? { note } : {}) });
    }
    return this.cardOf(code, now);
  }

  /* ---------------------------------------------------------------------------- helpers -- */

  private known(country: string): string {
    const code = country.trim().toUpperCase();
    if (!catalogueEntry(code)) throw refused('NOT_FOUND', said('refuse.countryPay.noSuchCountry'));
    return code;
  }

  private factsOf(code: string): CountryPaymentFacts | undefined {
    return COUNTRY_PAYMENT_FACTS.find((f) => f.country === code);
  }

  /** What was researched, with staff's own figures over it, and the ways they added. */
  private waysOf(facts: CountryPaymentFacts | undefined, kept: KeptCard | undefined): PayWayFact[] {
    const read = facts?.ways ?? [];
    const own = kept?.ways ?? {};
    return [...read.map((w) => own[w.id] ?? w), ...Object.values(own).filter((w) => !read.some((f) => f.id === w.id))];
  }

  private keptOf(code: string): KeptCard {
    return this.cards.get(code) ?? { country: code, ways: {}, chosen: {}, changes: [] };
  }

  private keep(card: KeptCard, change: CountryPaymentChange): KeptCard {
    const next = { ...card, changes: [...card.changes, change].slice(-CHANGES_KEPT) };
    this.cards.set(card.country, next);
    return next;
  }

  /** What a parcel cost there on average in the last 90 days, from the daily figures: in the country's own money, and only once enough were sold. */
  private usualParcel(country: string, currency: string, now: number): { price: number; count: number } | undefined {
    const day = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
    let paid = 0;
    let count = 0;
    for (const d of this.facts?.between(day(now - 90 * DAY), day(now)) ?? []) {
      for (const r of d.rows) {
        if (r.country !== country || r.currency !== currency || r.outcome === 'voided' || !(r.paid > 0)) continue;
        paid += r.paid;
        count += r.count;
      }
    }
    return count >= ENOUGH_PARCELS ? { price: round2(paid / count / 100), count } : undefined;
  }
}

const figure = (n: number): Shown => number(String(n), n, Number.isInteger(n) ? 0 : 2);

function paidThere(level: PresenceLevel): CountryPaymentCard['paid'] {
  if (level === 'matched') return 'carrier';
  if (level === 'partnered') return 'partner';
  return level === 'established' ? 'us' : 'nobody';
}
