import { Injectable, Optional } from '@nestjs/common';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { CompanyReadinessService } from '../../foundation/entity/company-readiness.service';
import { EntityService } from '../../foundation/entity/entity.service';
import { refused } from './notice-words/refuse';
import { day as dayShown, said, type Said, type SayValue } from './notice-words/say';
import type { NoticeKey } from './notice-words/catalog';
import { contactShown } from './import-shown';
import type { MailOffice } from '../../foundation/mail/mail.staff';
import type { GeoPoint } from './pudo.types';

/**
 * HOW TO REACH A COMPANY — their own entry, written by them, changed by them.
 *
 * The gap this closes was one I made: the yard finder told a haulier that the next step was a telephone
 * call and then printed no telephone number. The clearing-agent directory has exactly the same hole. So
 * this is ONE card per company rather than a field set copied into each directory, because two copies of
 * a telephone number drift and the one on the screen drifts silently.
 *
 * IT IS THEIRS, AND IT IS A CLAIM. We do not ring the number, send to the address or fetch the site: what
 * is checked is the SHAPE, never the choice — the same discipline as a UN number, an ISO container code
 * and an agent's advertisement. A reader is told, in words, that nobody verified any of it.
 *
 * AND IT IS PUBLISHED. The card rides on the public profile page and in the directories, which is the
 * whole point of writing one — so the screens say plainly that it is the gate's number and not somebody's
 * private one, and nothing here ever reads a person's identity out of the vault to fill it in.
 */
/** The days of a week, as a company ticks them: Sunday to Saturday (the user, 2026-10-26). Indexed by Date.getUTCDay(). */
export const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
export type Weekday = (typeof WEEKDAYS)[number];
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
/** A weekday said in the reader's language (its English the day's name). */
const dayWordSaid = (d: Weekday): Said => said(`refuse.idDispute.weekday.${d}` as NoticeKey);

/** The weekday a calendar date falls on. A date is the same date wherever it is read, so no time zone enters into it. */
export function weekdayOf(date: string): Weekday | undefined {
  const at = Date.parse(`${date}T00:00:00.000Z`);
  return Number.isNaN(at) ? undefined : WEEKDAYS[new Date(at).getUTCDay()];
}

/**
 * A day the company is closed: a public holiday, a one-off closure — and what the day is, in its own words.
 *
 * WITH HOURS IT IS NOT CLOSED BUT SHORTER: that date it receives visitors from `from` until `to` and no other time —
 * the half-day before a holiday. And on a day of the week it does not usually receive on, a date with hours is a day
 * it opens specially.
 */
export interface ClosedDate {
  date: string;
  note?: string;
  from?: string;
  to?: string;
}

/** From when until when, `HH:MM`, on the clock of wherever the company is. */
export interface VisitWindow {
  from: string;
  to: string;
}

/** What the hours of a visit are worked out from — a company's own entry, or the place a ticket names. */
export interface VisitCard {
  visitDays?: readonly string[];
  visitFrom?: string;
  visitTo?: string;
  visitHoursByDay?: Partial<Record<Weekday, VisitWindow>>;
  closedDates?: readonly ClosedDate[];
}
export const MAX_CLOSED_DATES = 120;
export const MAX_VISITORS_PER_HOUR = 200;

const minutesOf = (clock: string | undefined): number | undefined => (clock && CLOCK.test(clock) ? Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3)) : undefined);
const clockOf = (minutes: number): string => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/**
 * WHEN IT RECEIVES VISITORS ON ONE DATE — or not at all. A date it is closed is closed; a date it gave shorter hours
 * keeps them; a day of the week it does not receive on is not one; a day of the week with hours of its own keeps
 * those; any other day keeps the hours it keeps on most days. Where it named no visiting days, every day is one.
 */
export function visitWindowOn(card: VisitCard | undefined, date: string): VisitWindow | undefined {
  const dated = card?.closedDates?.find((c) => c.date === date);
  if (dated) return dated.from && dated.to ? { from: dated.from, to: dated.to } : undefined;
  const day = weekdayOf(date);
  if (!day || (card?.visitDays?.length && !card.visitDays.includes(day))) return undefined;
  const own = card?.visitHoursByDay?.[day];
  if (own) return { from: own.from, to: own.to };
  return card?.visitFrom && card.visitTo ? { from: card.visitFrom, to: card.visitTo } : undefined;
}

/**
 * THE HOURS A COMPANY RECEIVES VISITORS IN, as the time each starts: from when it opens to visitors, an hour each —
 * and the last part of an hour as well, which used to be dropped: "09:00 to 16:30" is eight, 09:00 … 15:00 and then
 * 16:00 until 16:30. Of one date when one is given (`visitWindowOn`); without, the hours it keeps on most days.
 */
export function visitingHours(card: VisitCard | undefined, date?: string): string[] {
  const window = date ? visitWindowOn(card, date) : card?.visitFrom && card.visitTo ? { from: card.visitFrom, to: card.visitTo } : undefined;
  const from = minutesOf(window?.from);
  const to = minutesOf(window?.to);
  if (from === undefined || to === undefined) return [];
  const out: string[] = [];
  for (let m = from; m < to; m += 60) out.push(clockOf(m));
  return out;
}

/** When the hour that starts at `at` on `date` ends: an hour later, or at closing time where the day ends sooner. */
export function slotEnd(card: VisitCard | undefined, date: string, at: string): string {
  const end = (minutesOf(at) ?? 0) + 60;
  const close = minutesOf(visitWindowOn(card, date)?.to);
  return clockOf((close !== undefined && close < end ? close : end) % (24 * 60));
}

/**
 * HOW MANY IT SEES IN ONE HOUR OF ONE DATE: its number an hour — and for the last part of an hour, its share of it,
 * because a desk that sees ten an hour sees five in half of one. Never none: a part of an hour it offers is one it
 * can see somebody in.
 */
export function placesIn(card: VisitCard & { visitorsPerHour?: number }, date: string, at: string): number {
  const perHour = card.visitorsPerHour ?? 0;
  const minutes = (minutesOf(slotEnd(card, date, at)) ?? 0) - (minutesOf(at) ?? 0);
  return minutes >= 60 ? perHour : Math.max(1, Math.floor((perHour * minutes) / 60));
}

export interface ContactCard {
  entityId: string;
  /** Who to ask for — "ask for Grace at the gate". A role or a name, whichever they prefer. */
  contactName?: string;
  phone?: string;
  /** A second number, because in most of these markets the gate and the office are different telephones. */
  phoneAlt?: string;
  /**
   * Round 39 — THE OPERATIONS DESK (the user: "One per country"): the number a driver held by the police or customs in
   * this company's country rings, shown on the driver's held strip. A sister company's own to set. Never published:
   * every directory and public page reads the card without it (`of`).
   */
  deskPhone?: string;
  email?: string;
  website?: string;
  /** Where the gate is, in the words a driver needs. Not the registered address, which is a legal fact. */
  address?: string;
  /**
   * 2026-12-29 — THE GATE ON THE MAP (the owner: "Can we fix the pin for the business details? That would make navigation easier"):
   * the company's own pin, put there by it and published with the rest of its entry, so that whoever comes there opens the way to it
   * in one tap. Never worked out from the words above: a point nobody pointed at is not a gate.
   */
  location?: GeoPoint;
  /** When somebody is there. The second question a haulier asks, after "where". */
  hours?: string;
  /**
   * WHEN VISITORS ARE RECEIVED — which days, and from when until when. The user, 2026-10-08: "it's up to the
   * countries to set visiting days and visiting hours." Not the gate's hours above, which are for a haulier: these
   * are for somebody who has to come in person, and an appointment is offered on these days and no other.
   */
  visitDays?: Weekday[];
  /** `HH:MM`, on the clock of wherever the company is. */
  visitFrom?: string;
  visitTo?: string;
  /**
   * A DAY OF THE WEEK WITH HOURS OF ITS OWN — "a Saturday morning only". Where a visiting day has none here, it keeps
   * the hours above. Its own to set, in the same place as the rest.
   */
  visitHoursByDay?: Partial<Record<Weekday, VisitWindow>>;
  /**
   * THE DATES IT IS CLOSED — public holidays, one-off closures. The user, 2026-10-08: "the country should set it's
   * own public holidays and/or one off closure." No appointment is offered or taken on one.
   */
  closedDates?: ClosedDate[];
  /**
   * HOW MANY VISITORS IT SEES IN AN HOUR — its own number: "They themselves can decide how many desk workers they
   * will dedicate for these visitation hours." With it, an appointment is for an hour and an hour fills up.
   */
  visitorsPerHour?: number;
  saidAt: string;
  saidBy: string;
  /** SeeBuyGet staff wrote it for the company (2026-12-08): the name is staff's alone to read (import-shown.ts). */
  saidByStaff?: true;
}

/** A card as a directory, a finder and a public page read it: no desk number, and no person's name (2026-12-08). */
export type PublishedContactCard = Omit<ContactCard, 'saidBy' | 'deskPhone'>;

export const CONTACT_BASIS =
  'Written by the company itself and never verified by us — we do not ring the number, write to the address or open the site. The shape is checked; the choice is theirs.';

/** Digits, spaces, brackets and dashes, with an optional +. We check the shape and never dial it. */
const PHONE = /^\+?[\d\s()\-.]{6,24}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** The same shapes, for a hub's own entry (hub-contact.service.ts). */
export { PHONE as CONTACT_PHONE, EMAIL as CONTACT_EMAIL };

@Injectable()
export class ContactCardService {
  private readonly cards = new PersistentMap<string, ContactCard>('contact-cards', { sealed: true });

  constructor(
    private readonly entities: EntityService,
    @Optional() readiness?: CompanyReadinessService,
  ) {
    /*
     * PART OF THE TURN-ON PROCESS. A company of ours is not switched on until it has said, in this entry of its
     * own, where people are sent and when it receives them: from that day somebody in its country can be handed a
     * ticket to come in, and a ticket with no address on it is a promise the company has not made yet.
     */
    readiness?.also((entity) => {
      if (entity.kind !== 'sister') return [];
      const card = this.cards.get(entity.entityId);
      return [
        { key: 'visitors_address', met: Boolean(card?.address), label: 'Where people are sent when they have to come in person: its address, written by the company in its own Settings' },
        // Every day it receives on has hours to receive in: the ones it keeps on most days, or the day's own.
        { key: 'visiting_days', met: Boolean(card?.visitDays?.length && card.visitDays.every((d) => card.visitHoursByDay?.[d] || (card.visitFrom && card.visitTo))), label: 'The days and hours it receives visitors, set by the company in its own Settings' },
        // Round 39 — from the first load taken over in its country, a driver held at a checkpoint there has a number to ring.
        { key: 'desk_phone', met: Boolean(card?.deskPhone), label: 'The number a driver held by the police or customs in its country rings, set by the company in its own Settings' },
      ];
    });
  }

  /**
   * Write or change the card. A MERGE, deliberately: a company correcting its telephone number should not
   * have to resend its website to keep it, and a form that silently drops what it did not carry is how an
   * entry quietly loses half of itself.
   *
   * An EMPTY STRING clears a field, which is the one thing a merge cannot express otherwise.
   */
  set(
    entityId: string,
    patch: { contactName?: string; phone?: string; phoneAlt?: string; deskPhone?: string; email?: string; website?: string; address?: string; location?: GeoPoint | null; hours?: string; visitDays?: string[]; visitFrom?: string; visitTo?: string; visitHoursByDay?: Record<string, { from?: string; to?: string } | null>; closedDates?: ClosedDate[]; visitorsPerHour?: number | null },
    hand: string | { name: string; byStaff?: boolean },
    now = Date.now(),
  ): ContactCard {
    const company = this.entities.get(entityId);
    const current = this.cards.get(company.entityId);
    const card: ContactCard = {
      entityId: company.entityId,
      ...(current ?? {}),
      saidAt: new Date(now).toISOString(),
      saidBy: typeof hand === 'string' ? hand : hand.name,
    };
    // 2026-12-08 — who wrote it last, by side: staff marked where an operator wrote it for the company (import-shown.ts).
    if (typeof hand === 'object' && hand.byStaff) card.saidByStaff = true;
    else delete card.saidByStaff;

    const put = (key: 'contactName' | 'phone' | 'phoneAlt' | 'deskPhone' | 'email' | 'website' | 'address' | 'hours', raw: string | undefined, max: number, check?: (v: string) => boolean, why?: Said) => {
      if (raw === undefined) return; // absent means UNCHANGED, which is what makes this a merge
      const value = raw.trim();
      if (!value) {
        delete card[key];
        return;
      }
      if (check && !check(value)) throw refused('VALIDATION_FAILED', why!);
      card[key] = value.slice(0, max);
    };

    put('contactName', patch.contactName, 80);
    put('phone', patch.phone, 24, (v) => PHONE.test(v), said('refuse.contactCard.aTelephoneNumberIsDigits'));
    put('phoneAlt', patch.phoneAlt, 24, (v) => PHONE.test(v), said('refuse.contactCard.aTelephoneNumberIsDigits'));
    put('deskPhone', patch.deskPhone, 24, (v) => PHONE.test(v), said('refuse.contactCard.theDesksNumberIsDigits'));
    put('email', patch.email, 120, (v) => EMAIL.test(v), said('refuse.contactCard.thatIsNotTheShape'));
    put(
      'website',
      patch.website,
      160,
      // https only (2026-12-09, S17: a country's website is printed as a link button under every office line — common practice
      // links only a secure address). Anything else on a page a stranger will click is a link we should not print, and we never
      // fetch it to find out what it is.
      (v) => /^https:\/\/[^\s/]+\.[^\s]{2,}$/i.test(v),
      said('refuse.directory.aWebsiteStartsWithHttps'),
    );
    put('address', patch.address, 300);
    put('hours', patch.hours, 120);
    // The pin: absent is unchanged, null takes it off — the same merge, for a point.
    if (patch.location === null) delete card.location;
    else if (patch.location) card.location = { lat: patch.location.lat, lng: patch.location.lng };

    // Visiting days: absent is unchanged, an empty list clears them — the same merge, for a list.
    if (patch.visitDays !== undefined) {
      if (patch.visitDays.some((d) => !(WEEKDAYS as readonly string[]).includes(d))) throw refused('VALIDATION_FAILED', said('refuse.contactCard.aVisitingDayIsA'));
      const days = WEEKDAYS.filter((d) => patch.visitDays!.includes(d));
      if (days.length) card.visitDays = days;
      else delete card.visitDays;
    }
    const clock = (key: 'visitFrom' | 'visitTo', raw: string | undefined) => {
      if (raw === undefined) return;
      const value = raw.trim();
      if (!value) {
        delete card[key];
        return;
      }
      if (!CLOCK.test(value)) throw refused('VALIDATION_FAILED', said('refuse.contactCard.visitingHoursAreATime'));
      card[key] = value;
    };
    clock('visitFrom', patch.visitFrom);
    clock('visitTo', patch.visitTo);
    if (card.visitFrom && card.visitTo && card.visitFrom >= card.visitTo) throw refused('VALIDATION_FAILED', said('refuse.contactCard.visitingHoursEndAfterThey'));

    /** Both ends of a window, as times of day, the end after the start — or a refusal that says which is wrong. */
    const windowOf = (raw: { from?: string; to?: string } | undefined, what: SayValue): VisitWindow => {
      const from = String(raw?.from ?? '').trim();
      const to = String(raw?.to ?? '').trim();
      if (!CLOCK.test(from) || !CLOCK.test(to)) throw refused('VALIDATION_FAILED', said('refuse.contactCard.visitingHoursAreATime2', { what }));
      if (from >= to) throw refused('VALIDATION_FAILED', said('refuse.contactCard.visitingHoursEndAfterThey2', { what }));
      return { from, to };
    };

    // A day's own hours: absent is unchanged; the object REPLACES the days' own hours (an empty one clears them), and
    // a day given null keeps the hours of most days.
    if (patch.visitHoursByDay !== undefined) {
      if (!patch.visitHoursByDay || typeof patch.visitHoursByDay !== 'object' || Array.isArray(patch.visitHoursByDay)) {
        throw refused('VALIDATION_FAILED', said('refuse.contactCard.aDaySOwnHours'));
      }
      const own: Partial<Record<Weekday, VisitWindow>> = {};
      for (const [day, raw] of Object.entries(patch.visitHoursByDay)) {
        if (!(WEEKDAYS as readonly string[]).includes(day)) throw refused('VALIDATION_FAILED', said('refuse.contactCard.aDayWithHoursOf'));
        if (raw === null) continue;
        own[day as Weekday] = windowOf(raw, dayWordSaid(day as Weekday));
      }
      const ordered = WEEKDAYS.filter((d) => own[d]).map((d) => [d, own[d]] as const);
      if (ordered.length) card.visitHoursByDay = Object.fromEntries(ordered) as Partial<Record<Weekday, VisitWindow>>;
      else delete card.visitHoursByDay;
    }

    // Closed dates: absent is unchanged; a list REPLACES the list (an empty one clears it). Sorted, one of each,
    // and what is already behind us is let go — a closure last spring is nobody's appointment.
    if (patch.closedDates !== undefined) {
      if (!Array.isArray(patch.closedDates)) throw refused('VALIDATION_FAILED', said('refuse.contactCard.closedDatesAreAList'));
      const since = new Date(now - 86_400_000).toISOString().slice(0, 10);
      const byDate = new Map<string, ClosedDate>();
      for (const raw of patch.closedDates) {
        const date = String(raw?.date ?? '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !weekdayOf(date) || new Date(`${date}T00:00:00.000Z`).toISOString().slice(0, 10) !== date) {
          throw refused('VALIDATION_FAILED', said('refuse.contactCard.aClosedDateIsA'));
        }
        const note = String(raw?.note ?? '').trim().slice(0, 60);
        // Hours make it a SHORTER day rather than a closed one: both of them, or neither.
        const shorter = raw?.from || raw?.to ? windowOf(raw, dayShown(date, date)) : undefined;
        if (date >= since) byDate.set(date, { date, ...(note ? { note } : {}), ...(shorter ?? {}) });
      }
      if (byDate.size > MAX_CLOSED_DATES) throw refused('VALIDATION_FAILED', said('refuse.contactCard.thatIsMoreClosedDates', { MAX_CLOSED_DATES }));
      const dates = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
      if (dates.length) card.closedDates = dates;
      else delete card.closedDates;
    }

    // Visitors an hour: absent is unchanged; nothing, or zero, clears it — and then no hour ever fills.
    if (patch.visitorsPerHour !== undefined) {
      const n = patch.visitorsPerHour;
      if (n === null || n === 0) delete card.visitorsPerHour;
      else if (!Number.isInteger(n) || n < 0 || n > MAX_VISITORS_PER_HOUR) throw refused('VALIDATION_FAILED', said('refuse.contactCard.visitorsAnHourIsA', { MAX_VISITORS_PER_HOUR }));
      else card.visitorsPerHour = n;
    }
    // A number of visitors AN HOUR needs hours to count in: on most days, or on a day of its own.
    if (card.visitorsPerHour && !visitingHours(card).length && !Object.keys(card.visitHoursByDay ?? {}).length) {
      throw refused('VALIDATION_FAILED', said('refuse.contactCard.sayFromWhenUntilWhen'));
    }

    this.cards.set(company.entityId, card);
    return card;
  }

  /**
   * The card as every directory and public page reads it: without the desk number, which is for drivers on the road —
   * and (2026-12-08, the staff-names sweep) without the name of whoever wrote it. A published card names no person: the
   * company wrote it, or SeeBuyGet staff did (`saidByStaff`), and when is all a stranger needs (contactShown).
   */
  of(entityId: string): PublishedContactCard | undefined {
    const card = this.cards.get(entityId);
    if (!card) return undefined;
    const published: Partial<ContactCard> = contactShown(card, 'public');
    delete published.deskPhone;
    return published as PublishedContactCard;
  }

  /** The whole card, desk number included: for the company's own screen that edits it. */
  own(entityId: string): ContactCard | undefined {
    return this.cards.get(entityId);
  }

  /** Round 39 — the number a driver held at a checkpoint in this company's country rings, where it has said one. */
  deskOf(entityId: string): string | undefined {
    return this.cards.get(entityId)?.deskPhone;
  }

  /** Nothing to reach them by is a fact worth knowing, so an empty card is not the same as a full one. */
  reachable(entityId: string): boolean {
    const card = this.cards.get(entityId);
    return Boolean(card?.phone || card?.phoneAlt || card?.email || card?.website || card?.address);
  }

  /**
   * 2026-12-09 — THE SEEBUYGET OFFICE OF A COUNTRY, for whatever says "SeeBuyGet staff" in place of a staff member's name
   * (the owner, S6): the country's sister company and what it published on its own card, read now and never copied
   * (rule: a country sets its own). No person's name — the card's "ask for" is left out. Undefined where the country has
   * no sister company yet, or its card gives no phone, email or address: the reader is then told to write from the help,
   * and nothing is invented.
   */
  officeOf(country: string | undefined): MailOffice | undefined {
    const sister = this.entities.forJurisdiction(country);
    if (!sister) return undefined;
    const card = this.of(sister.entityId);
    const phone = card?.phone || card?.phoneAlt;
    if (!card || (!phone && !card.email && !card.address)) return undefined;
    return {
      company: sister.name,
      ...(phone ? { phone } : {}),
      ...(card.email ? { email: card.email } : {}),
      ...(card.address ? { address: card.address } : {}),
      ...(card.hours ? { hours: card.hours } : {}),
      // 2026-12-09 (S17) — and its website, where the country set one: a link button under the office lines. Only a secure address,
      // as the card now takes; one written before that rule is left out, never mended.
      ...(card.website && /^https:\/\//i.test(card.website) ? { website: card.website } : {}),
    };
  }
}
