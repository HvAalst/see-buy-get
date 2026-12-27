import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { ParcelService } from './parcel.service';
import { isFor } from './addressed-to';
import { VendorService } from './vendor.service';
import { MIN_PUBLIC_RATINGS } from './rating.service';
import { Parcel } from './pudo.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * What a receiver may say about a merchant — tags, never prose.
 *
 * The same choice the driver rating made, for the same reasons: prose brings moderation, defamation
 * exposure, personal details in public strings, and translation across five locales. A tag is a catalogue
 * key, so it aggregates, it translates, and there is nothing in it to moderate.
 *
 * POSITIVES ARE HALF THE LIST, deliberately. A scorecard made only of complaints is a pillory, nobody
 * good installs a widget that links to one, and "well packed" is real information a buyer wants. The set
 * is small on purpose — a long list is a survey, and the answer rate collapses.
 */
export const MERCHANT_TAGS = [
  'WELL_PACKED',
  'AS_DESCRIBED',
  'SHIPPED_FAST',
  'POOR_PACKAGING',
  'WRONG_ITEM',
  'MISSING_ITEM',
] as const;
export type MerchantTag = (typeof MERCHANT_TAGS)[number];

/** Which way a tag points, so a screen can group them and a scorecard can count them apart. */
export const POSITIVE_TAGS: ReadonlySet<MerchantTag> = new Set<MerchantTag>(['WELL_PACKED', 'AS_DESCRIBED', 'SHIPPED_FAST']);

/**
 * 2026-11-05 — THE STORE'S ONE ANSWER (the owner: "the store should get a standing reply but we should both limit the input
 * and the reply to avoid lengthy comments. short and snappy. a few standard replies to choose like 'contact our customer
 * service' and an optional other that opens a text input field").
 *
 * Both sides heard: what receivers tapped about a store gets ONE answer from it, shown beside — and we judge neither. A
 * standard reply is a catalogue key, so it is said in every reader's language and needs nothing moderated. The store's
 * own words ('OTHER') are said as written: one line, at most STORE_REPLY_MAX characters, and never a link, an email
 * address or a phone number — a reply answers what was said, it is not a way to take a buyer somewhere nobody can check,
 * and the record carries no contact of anybody's. Replaced whenever the store likes, dated, and taken back at will.
 */
export const STORE_REPLIES = ['CONTACT_US', 'PACKING_IMPROVED', 'FASTER_NOW', 'THANK_YOU', 'OTHER'] as const;
export type StoreReplyKind = (typeof STORE_REPLIES)[number];
export const STORE_REPLY_MAX = 100;

/** The store's answer as it is published: a standard one by its key, or its own words. */
export interface StoreReply {
  kind: StoreReplyKind;
  text?: string;
  at: string;
}

/** A link, an email address or a run of digits a phone number is made of — what a reply may not carry. */
const WAY_OUT = /https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|co|ke|tz|ug|rw|et|org|net|io|shop|store|africa)\b|@|\d(?:[\s.-]?\d){6,}/i;

/** One receiver's verdict on one parcel. By PARCEL, never by phone — see rate(). */
export interface MerchantRatingRecord {
  id: string;
  vendorId: string;
  parcelId: string;
  stars: number;
  tags: MerchantTag[];
  at: string;
}

/**
 * What we MEASURED, and what people said.
 *
 * `isNew` is the cold-start flag the whole reputation layer already honours (REP1): below
 * MIN_PUBLIC_RATINGS there is no headline average, because telling a shopper a new business is "rated
 * 3.0" on its third order is this network damaging somebody who has done nothing wrong.
 */
export interface MerchantScorecard {
  vendorId: string;
  name: string;
  /** Shipments this merchant actually handed to the network — the denominator for everything below. */
  shipments: number;
  /** Handed to a shop within a day of being sold, as a rate. Undefined until there is anything to say. */
  shipsNextDayRate?: number;
  /**
   * 2026-11-05 — the same, as a COUNT: how many of `shipments` were handed over within a day. Below a real sample a
   * percentage is a headline made of one or two parcels ("0%" for a new store's first, slow, order); a screen says
   * "1 of 2" instead, which is the fact without the verdict — the cold-start rule the stars already keep.
   */
  nextDayCount?: number;
  /** Median hours from sale to counter — the number behind the rate, so nobody has to trust the rate alone. */
  medianHoursToHandover?: number;
  /** Sold, billed, and never handed in at all. The merchant's own failure, and invisible before this. */
  neverDroppedRate?: number;
  /** Claims that were upheld or partly upheld, over shipments. */
  upheldDisputeRate?: number;
  /** 2026-11-05 — the counts behind the two rates above, and what they are out of, for the same reason as nextDayCount. */
  sold?: number;
  neverDroppedCount?: number;
  upheldCount?: number;
  /** What receivers tapped, most-common first. Counts, never percentages — a percentage of four is noise. */
  tags: Array<{ tag: MerchantTag; count: number; positive: boolean }>;
  rating: { average: number; count: number; isNew: boolean };
  /** 2026-11-05 — the store's one answer to what was said, when it gave one. */
  reply?: StoreReply;
}

/** Under a day, because that is the promise a shopper actually reads into "ships fast". */
const NEXT_DAY_H = 24;

/**
 * A merchant's reputation, built mostly out of things we watched rather than things we were told.
 *
 * THE THESIS: we carried the parcel, so we know what no review site can compute — when it was sold, when
 * it reached a counter, whether it ever arrived at all, and how its claims ended. "Handed over within a
 * day, 94% of the time" is unfakeable and uniquely ours. A star average from strangers is a crowded,
 * gameable market entered late; the measured half is the part nobody else can copy.
 *
 * THE RULE THIS LIVES OR DIES BY, decided before any of it was written: we publish only what we
 * measured, identically for every merchant, and no merchant may selectively hide it. If a merchant can
 * switch off a bad score we are worthless to buyers; if we can tune one, we are selling reputation.
 * Which is why the profile is a PUBLIC page of ours rather than something that exists only inside a
 * widget a merchant chooses to install — a score the badly-behaved can opt out of is not a score.
 *
 * Read as a sell rather than a threat: a merchant who ships fast earns a badge slow competitors cannot
 * fake, which is a real reason for a good merchant to install the widget and for a buyer to trust that
 * checkout.
 */
@Injectable()
export class MerchantRatingService {
  private readonly ratings = new PersistentMap<string, MerchantRatingRecord>('pudo-merchant-ratings');
  /** One answer per store, by its vendorId (2026-11-05). */
  private readonly replies = new PersistentMap<string, StoreReply>('pudo-store-replies');

  constructor(
    private readonly parcels: ParcelService,
    private readonly vendors: VendorService,
  ) {}

  /**
   * The receiver rates the merchant they bought from.
   *
   * ONLY the receiver, only on a parcel that was actually delivered, and only once — keyed by parcel
   * rather than by person, which is what makes this verifiable in a way a public review site structurally
   * cannot be: we carried the thing being reviewed. It is also why volume will be lower than a review
   * site's and worth more.
   *
   * A peer send has no merchant, so there is nothing to rate.
   */
  rate(input: { parcelId: string; phoneHash: string; personDid?: string; stars: number; tags?: MerchantTag[] }): { rating: MerchantRatingRecord; scorecard: MerchantScorecard } {
    const parcel = this.parcels.get(input.parcelId);
    if (!parcel.vendorId) throw refused('INVALID_STATE', said('refuse.merchantRating.thatParcelDidNotCome'));
    // 404 rather than FORBIDDEN, the same rule every owner-scoped read here keeps: telling a stranger a
    // parcel exists but is not theirs tells them something about somebody else's business.
    // Theirs by the account once the parcel belongs to one — never by a number somebody else used to have.
    if (!input.phoneHash || !isFor(this.parcels.receiverOf(parcel), input)) throw refused('NOT_FOUND', said('refuse.merchantRating.noSuchParcel'));
    if (parcel.status !== 'Delivered') throw refused('INVALID_STATE', said('refuse.merchantRating.youCanRateTheStore'));
    const stars = Math.round(input.stars);
    if (!(stars >= 1 && stars <= 5)) throw refused('VALIDATION_FAILED', said('refuse.merchantRating.starsMustBe1To'));
    if (this.forParcel(input.parcelId)) throw refused('ALREADY_RATED', said('refuse.merchantRating.youHaveAlreadyRatedThis'));

    // Unknown tags are dropped rather than refused — a client one version behind should not fail to
    // deliver a rating over a catalogue key it has not heard of.
    const tags = [...new Set((input.tags ?? []).filter((t): t is MerchantTag => (MERCHANT_TAGS as readonly string[]).includes(t)))];
    const rating: MerchantRatingRecord = {
      id: `mrt_${randomBytes(8).toString('hex')}`,
      vendorId: parcel.vendorId,
      parcelId: parcel.parcelId,
      stars,
      tags,
      at: new Date().toISOString(),
    };
    this.ratings.set(rating.id, rating);
    return { rating, scorecard: this.scorecard(parcel.vendorId) };
  }

  /**
   * The store a parcel came from, as anybody holding the parcel may read it: its id, for its public page, and its name.
   * A business's name is not a person's detail, and its record is public by design (storeReputation). A peer send has
   * no store; a store that cannot be read is left out rather than named wrongly.
   */
  storeOf(parcel: Parcel): { vendorId: string; name: string } | undefined {
    if (!parcel.vendorId) return undefined;
    try {
      return { vendorId: parcel.vendorId, name: this.vendors.get(parcel.vendorId).name };
    } catch {
      return undefined;
    }
  }

  /**
   * The store answers what was said about it — one answer, replacing the last. Its own sign-in only (the route checks
   * it): staff do not speak in a store's name. Refused before anything is written.
   */
  reply(vendorId: string, input: { kind: string; text?: string }, now = new Date()): StoreReply {
    this.vendors.get(vendorId); // a store that is not there is a 404, not a reply kept for nobody
    if (!(STORE_REPLIES as readonly string[]).includes(input.kind)) throw refused('VALIDATION_FAILED', said('refuse.merchantRating.chooseOneOfTheAnswers'));
    const kind = input.kind as StoreReplyKind;
    let text: string | undefined;
    if (kind === 'OTHER') {
      // One line: a line break, a tab or a run of spaces is one space.
      text = (input.text ?? '').replace(/\s+/g, ' ').trim();
      if (!text) throw refused('FIELD_REQUIRED', said('refuse.merchantRating.writeYourAnswerOrChoose'));
      if (text.length > STORE_REPLY_MAX) throw refused('VALIDATION_FAILED', said('refuse.merchantRating.atMostCharactersShortAnd', { STORE_REPLY_MAX }));
      if (WAY_OUT.test(text)) throw refused('VALIDATION_FAILED', said('refuse.merchantRating.aLinkAnEmailAddress'));
    }
    const answer: StoreReply = { kind, ...(text ? { text } : {}), at: now.toISOString() };
    this.replies.set(vendorId, answer);
    return answer;
  }

  /** The store takes its answer back. Nothing else changes: what was measured and what was said stay as they are. */
  clearReply(vendorId: string): void {
    this.vendors.get(vendorId);
    this.replies.delete(vendorId);
  }

  /** Has this parcel already been rated? One verdict per shipment, so nobody can stack a merchant. */
  forParcel(parcelId: string): MerchantRatingRecord | undefined {
    return [...this.ratings.values()].find((r) => r.parcelId === parcelId);
  }

  private ratingsOf(vendorId: string): MerchantRatingRecord[] {
    return [...this.ratings.values()].filter((r) => r.vendorId === vendorId);
  }

  /** Its stars alone: the scorecard's own, without reading its shipments. */
  ratingOf(vendorId: string): MerchantScorecard['rating'] {
    const mine = this.ratingsOf(vendorId);
    return { average: mine.length ? round2(mine.reduce((s, r) => s + r.stars, 0) / mine.length) : 0, count: mine.length, isNew: mine.length < MIN_PUBLIC_RATINGS };
  }

  /**
   * The scorecard — measured first, opinions second.
   *
   * Every rate is UNDEFINED rather than zero when there is nothing to compute it from. A zero would read
   * as "never late", which is the most flattering possible lie about a merchant who has shipped nothing.
   */
  scorecard(vendorId: string): MerchantScorecard {
    const vendor = this.vendors.get(vendorId);
    // Of any age (2026-11-29): a store's record is its whole history, the archived shipments too.
    // …read as a kept summary of the archived ones beside those that are not (the archive is not read at every open).
    const countOf = (ps: Parcel[]) => ({
      sold: ps.length,
      hours: ps.map((p) => this.handoverHours(p)).filter((h): h is number => h != null),
      neverDropped: ps.filter((p) => p.status === 'Created' || (p.status === 'Voided' && this.handoverHours(p) == null)).length,
      upheld: ps.filter((p) => p.dispute?.state === 'resolved' && (p.dispute.decision === 'upheld' || p.dispute.decision === 'partly_upheld')).length,
    });
    const old = this.parcels.archivedSummaryOf({ vendorId }, 'scorecard', countOf);
    const recent = countOf(this.parcels.list({ vendorId }));
    // Shipments the merchant actually handed over. A parcel still sitting in Created has not been
    // shipped by anybody and cannot be counted for or against them here — it is counted below, on its own.
    const hours = [...old.hours, ...recent.hours].sort((a, b) => a - b);
    const handed = hours;

    const sold = old.sold + recent.sold;
    const neverDropped = old.neverDropped + recent.neverDropped;
    // A claim DECIDED upheld, in whole or in part. A report that closed itself (report_only) was judged by nobody: counting
    // it as upheld put a verdict on the store that no company ever reached (damage is reported, not judged).
    const upheld = old.upheld + recent.upheld;

    const mine = this.ratingsOf(vendorId);
    const counts = new Map<MerchantTag, number>();
    for (const r of mine) for (const tag of r.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);

    return {
      vendorId,
      name: vendor.name,
      shipments: handed.length,
      ...(handed.length
        ? {
            shipsNextDayRate: round2(hours.filter((h) => h <= NEXT_DAY_H).length / handed.length),
            nextDayCount: hours.filter((h) => h <= NEXT_DAY_H).length,
            medianHoursToHandover: round2(median(hours)),
            upheldDisputeRate: round2(upheld / handed.length),
            upheldCount: upheld,
          }
        : {}),
      ...(sold ? { neverDroppedRate: round2(neverDropped / sold), sold, neverDroppedCount: neverDropped } : {}),
      tags: [...counts.entries()]
        .map(([tag, count]) => ({ tag, count, positive: POSITIVE_TAGS.has(tag) }))
        .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag)),
      rating: this.ratingOf(vendorId),
      ...(this.replies.get(vendorId) ? { reply: this.replies.get(vendorId) } : {}),
    };
  }

  /**
   * Hours from SOLD to handed in at a counter, or nothing if it never got there.
   *
   * Read from the CREATED scan rather than from `acceptedAt`, and the difference is the whole
   * measurement: intake OVERWRITES acceptedAt with the counter's clock, so by the time a parcel has been
   * handed over the field that once held the sale time is holding the handover time instead. The scan
   * trail is the only place the original survives.
   */
  private handoverHours(parcel: Parcel): number | undefined {
    const created = parcel.scans.find((s) => s.status === 'CREATED')?.at;
    const handed = parcel.scans.find((s) => s.status === 'At_PUDO')?.at;
    if (!created || !handed) return undefined;
    const ms = new Date(handed).getTime() - new Date(created).getTime();
    return Number.isFinite(ms) && ms >= 0 ? ms / 3_600_000 : undefined;
  }
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** The MIDDLE, not the mean: one merchant's forgotten parcel should not move their published number. */
function median(sorted: number[]): number {
  if (!sorted.length) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
