import { Injectable, Optional } from '@nestjs/common';
import { HandleService } from '../../foundation/handle/handle.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { CONTACT_EMAIL, CONTACT_PHONE } from './contact-card.service';
import { clockAt, minutesOf, zoneName } from './fleet-clock';
import { openLongerOn } from './country-checklist';
import { clockOfMinutes, longerChoices, longerEnd, type OpenLonger } from './open-longer';
import type { LongerView } from './open-longer.types';
import { weekOf } from './fleet-site.service';
import { WEEKDAYS, type SiteWeek } from './fleet-site.types';
import type { HubAtStop, HubContact, HubContactView, HubOnPage, HubOpenNow } from './hub-contact.types';
import { MdpService } from './mdp.service';
import type { Mdp } from './pudo.types';
import { refused } from './notice-words/refuse';
import { said, sayEnglish, type Said } from './notice-words/say';

/** Said on every screen that shows a hub's entry. */
export const HUB_CONTACT_BASIS =
  'Written by the hub itself and published on its page — never verified by us: we do not ring the number or write to the address. The shape is checked; the choice is the hub’s.';

/**
 * OPEN NOW, OR WHEN NEXT — on the hub's own clock, from the hours it keeps. Open from its opening until its closing;
 * closed, the next opening within the week: later today, or the next day it opens. Nothing where it keeps no hours or
 * no single clock can be said: a guess here sends a driver to a locked gate.
 */
export function openNowOf(kept: SiteWeek | undefined, zone: string | undefined, now: number, longer?: OpenLonger): HubOpenNow | undefined {
  if (!kept || !zone) return undefined;
  const at = clockAt(now, zone);
  const today = new Date(`${at.day}T12:00:00Z`).getUTCDay();
  // 2026-12-24 — today's close moved later where it said "open longer" for today (open-longer.ts).
  const week = weekOn(kept, longer, at.day);
  const hours = week[WEEKDAYS[today]];
  if (hours) {
    const from = minutesOf(hours.open) ?? 0;
    const to = minutesOf(hours.close) ?? 0;
    if (at.minutes >= from && at.minutes < to) return { open: true, until: hours.close, ...(week !== kept ? { longer: true } : {}) };
    if (at.minutes < from) return { open: false, opensDay: WEEKDAYS[today], opensAt: hours.open, opensToday: true };
  }
  for (let i = 1; i <= 7; i += 1) {
    const day = WEEKDAYS[(today + i) % 7];
    const next = week[day];
    if (next) return { open: false, opensDay: day, opensAt: next.open, opensToday: false };
  }
  return { open: false };
}

/** The end of a hub's day: its week keeps no hours past midnight, so nothing moves its close past this. */
const HUB_DAY_END = 1439;

/**
 * 2026-12-24 — A HUB'S WEEK AS IT COUNTS ON ONE DAY (open-longer.ts): the week it keeps, with that day's close moved later where it
 * said "open longer" for that very day. The same week (the same object) where it said nothing for that day, keeps no hours on it, or
 * the time is not later than its usual one.
 */
export function weekOn(week: SiteWeek, longer: OpenLonger | undefined, day: string): SiteWeek {
  const name = WEEKDAYS[new Date(`${day}T12:00:00Z`).getUTCDay()];
  const hours = week[name];
  if (!hours) return week;
  const end = longerEnd(longer, day, minutesOf(hours.open) ?? 0, minutesOf(hours.close) ?? 0);
  return end === undefined || end > HUB_DAY_END ? week : { ...week, [name]: { ...hours, close: clockOfMinutes(end) } };
}

/**
 * What a hub may say about today's closing time on its clock, and what it said: the later times still on offer, none past the end
 * of the day. Nothing where it keeps no hours today, no one clock can be said, or every later time has passed and none was said.
 */
export function hubLongerOf(week: SiteWeek | undefined, longer: OpenLonger | undefined, zone: string | undefined, now: number): LongerView | undefined {
  if (!week || !zone) return undefined;
  const at = clockAt(now, zone);
  const hours = week[WEEKDAYS[new Date(`${at.day}T12:00:00Z`).getUTCDay()]];
  if (!hours) return undefined;
  const from = minutesOf(hours.open) ?? 0;
  const to = minutesOf(hours.close) ?? 0;
  const choices = longerChoices(to, HUB_DAY_END, (end) => end > at.minutes);
  const said = longerEnd(longer, at.day, from, to);
  const until = said !== undefined && said <= HUB_DAY_END && said > at.minutes ? clockOfMinutes(said) : undefined;
  if (!choices.length && !until) return undefined;
  return { day: at.day, usual: hours.close, ...(until ? { until } : {}), choices };
}

/**
 * THE FIRST DAY ONE WEEK OF HOURS GOES OUTSIDE ANOTHER — a hub's hours for taking parcels in bulk against the hours it is
 * open: every day it receives must be a day it is open, from no earlier and until no later. Null where all of it fits.
 */
export function outsideOf(inner: SiteWeek, outer: SiteWeek): string | null {
  const out = outsideSaid(inner, outer);
  return out ? sayEnglish(out) : null;
}

/** The same, as a phrase said in the reader's language (the day in words, the hours as they were written). */
export function outsideSaid(inner: SiteWeek, outer: SiteWeek): Said | null {
  for (const day of WEEKDAYS) {
    const i = inner[day];
    if (!i) continue;
    const o = outer[day];
    const dayWord = said(`refuse.hubHours.day.${day}`);
    if (!o) return said('refuse.hubHours.closedThen', { day: dayWord });
    if ((minutesOf(i.open) ?? 0) < (minutesOf(o.open) ?? 0) || (minutesOf(i.close) ?? 0) > (minutesOf(o.close) ?? 0)) {
      return said('refuse.hubHours.openOther', { day: dayWord, from: i.open, to: i.close, openFrom: o.open, openTo: o.close });
    }
  }
  return null;
}

@Injectable()
export class HubContactService {
  private readonly contacts = new PersistentMap<string, HubContact>('hub-contacts');

  constructor(
    private readonly mdps: MdpService,
    @Optional() private readonly handles?: HandleService,
  ) {
    // 2026-12-08 — its hours, used (hub plan part 5): no bag is offered for a hub that will be closed when the driver gets there.
    // 2026-12-24 — as they count at the moment the driver gets there: until later on the one day it said "open longer".
    this.mdps.registerOpeningHours?.((id, at) => this.hoursAt(id, at ?? Date.now()));
  }

  /** The hub's entry as it wrote it, or nothing yet. */
  of(mdpId: string): HubContact | undefined {
    return this.contacts.get(mdpId);
  }

  /** The opening hours it keeps, or none said. */
  openingHoursOf(mdpId: string): SiteWeek | undefined {
    return this.contacts.get(mdpId)?.openingHours;
  }

  /**
   * 2026-12-24 — its hours AS THEY COUNT AT A MOMENT (open-longer.ts): the week it keeps, with that day's close moved later where it
   * said "open longer" for the day the moment falls on, on its own clock. Its week as kept where it said nothing or has no clock.
   */
  hoursAt(mdpId: string, at: number): SiteWeek | undefined {
    const c = this.contacts.get(mdpId);
    if (!c?.openingHours || !c.openLonger) return c?.openingHours;
    let zone: string | undefined;
    try {
      zone = this.clockOf(this.mdps.require(mdpId), at);
    } catch {
      zone = undefined;
    }
    return zone ? weekOn(c.openingHours, c.openLonger, clockAt(at, zone).day) : c.openingHours;
  }

  /** What the hub may say about today's closing time, and what it said; nothing where its country turned this off. */
  longerOf(hub: Mdp, now: number = Date.now()): LongerView | undefined {
    if (!openLongerOn(this.mdps.countryOf(hub))) return undefined;
    const c = this.contacts.get(hub.mdpId);
    return hubLongerOf(c?.openingHours, c?.openLonger, this.clockOf(hub, now), now);
  }

  /**
   * THE HUB STAYS OPEN LONGER TODAY, by one of the steps on offer — or closes at its usual time again (`minutes` 0, never refused).
   * Refused before anything is written: where its country turned this off, and where that step is not on offer now. Today only. Its
   * entry's own words (who wrote them, and when) stay as they were: this is not the owner's published word changing.
   */
  openLonger(mdpId: string, minutes: number, now: number = Date.now()): HubContactView {
    const hub = this.mdps.require(mdpId);
    const was = this.contacts.get(mdpId);
    if (!minutes) {
      if (was?.openLonger) {
        const next = { ...was };
        delete next.openLonger;
        this.contacts.set(mdpId, next);
      }
      return this.view(hub, now);
    }
    if (!openLongerOn(this.mdps.countryOf(hub))) throw refused('INVALID_STATE', said('refuse.openLonger.notHere'));
    const view = this.longerOf(hub, now);
    const choice = view?.choices.find((c) => c.minutes === minutes);
    if (!was || !view || !choice) throw refused('INVALID_STATE', said('refuse.openLonger.nothingToMove'), { field: 'minutes' });
    this.contacts.set(mdpId, { ...was, openLonger: { day: view.day, until: choice.until, at: new Date(now).toISOString() } });
    return this.view(hub, now);
  }

  /**
   * THE HUB WRITES ITS ENTRY — a merge: a field left out stays, an empty one goes, hours sent as null go. Each value
   * checked for its shape before anything is written; opening hours as a week of HH:MM, each day opening before it closes.
   */
  set(
    mdpId: string,
    patch: { openingHours?: Record<string, { open: string; close: string } | null> | null; phone?: string; phoneAlt?: string; askFor?: string; gate?: string; email?: string; publish?: boolean },
    by: string,
    now: number = Date.now(),
  ): HubContactView {
    const hub = this.mdps.require(mdpId);
    const was = this.contacts.get(mdpId);
    const next: HubContact = { ...(was ?? { mdpId }), mdpId, saidAt: new Date(now).toISOString(), saidBy: by };
    if (patch.openingHours === null) delete next.openingHours;
    else if (patch.openingHours !== undefined) {
      const week = weekOf(patch.openingHours);
      if (!WEEKDAYS.some((d) => week[d])) throw refused('INVALID_INPUT', said('refuse.hubContact.giveAtLeastOneDay'), { field: 'openingHours' });
      next.openingHours = week;
    }
    const put = (key: 'phone' | 'phoneAlt' | 'askFor' | 'gate' | 'email', raw: string | undefined, max: number, check?: (v: string) => boolean, why?: Said) => {
      if (raw === undefined) return;
      const v = raw.trim().replace(/\s+/g, ' ');
      if (!v) return void delete next[key];
      if (v.length > max) throw refused('INVALID_INPUT', said('refuse.hubContact.atMostCharacters', { max }), { field: key });
      if (check && !check(v)) throw refused('INVALID_INPUT', why ?? said('refuse.hubContact.notInTheRightShape'), { field: key });
      next[key] = v;
    };
    put('phone', patch.phone, 24, (v) => CONTACT_PHONE.test(v), said('refuse.hubContact.aTelephoneNumberIsDigits'));
    put('phoneAlt', patch.phoneAlt, 24, (v) => CONTACT_PHONE.test(v), said('refuse.hubContact.aTelephoneNumberIsDigits'));
    put('askFor', patch.askFor, 80);
    put('gate', patch.gate, 160);
    put('email', patch.email, 120, (v) => CONTACT_EMAIL.test(v), said('refuse.hubContact.anEmailAddressHasAn'));
    if (patch.publish !== undefined) {
      if (patch.publish) next.publish = true;
      else delete next.publish;
    }
    this.contacts.set(mdpId, next);
    return this.view(hub, now);
  }

  /** The hub's entry as anybody reads it: its own words, its hours and whether it is open now, its place and its page. */
  viewOf(mdpId: string, now: number = Date.now()): HubContactView {
    return this.view(this.mdps.require(mdpId), now);
  }

  /** The hub at a driver's stop, or in a store's hand-in: whether it is open now and how to reach somebody there. */
  atStop(mdpId: string, now: number = Date.now()): HubAtStop | undefined {
    let hub: Mdp;
    try {
      hub = this.mdps.require(mdpId);
    } catch {
      return undefined;
    }
    const c = this.contacts.get(mdpId);
    const zone = this.clockOf(hub, now);
    const openNow = openNowOf(c?.openingHours, zone, now, c?.openLonger);
    const handle = this.handles?.forId(hub.did)?.handle;
    return {
      mdpId: hub.mdpId,
      name: hub.name,
      ...(handle ? { handle } : {}),
      ...(c?.phone ? { phone: c.phone } : {}),
      ...(c?.askFor ? { askFor: c.askFor } : {}),
      ...(c?.gate ? { gate: c.gate } : {}),
      ...(c?.openingHours ? { openingHours: c.openingHours } : {}),
      ...(openNow ? { openNow } : {}),
    };
  }

  private view(hub: Mdp, now: number): HubContactView {
    const c = this.contacts.get(hub.mdpId);
    const zone = this.clockOf(hub, now);
    const longer = this.longerOf(hub, now);
    return {
      ...this.atStop(hub.mdpId, now)!,
      location: { lat: hub.location.lat, lng: hub.location.lng },
      ...(hub.address ? { address: hub.address } : {}),
      ...(c?.phoneAlt ? { phoneAlt: c.phoneAlt } : {}),
      ...(c?.email ? { email: c.email } : {}),
      ...(c?.publish ? { publish: true } : {}),
      ...(zone ? { zone, zoneName: zoneName(zone, now) } : {}),
      ...(c ? { saidAt: c.saidAt, saidBy: c.saidBy } : {}),
      ...(longer ? { longer } : {}),
      basis: HUB_CONTACT_BASIS,
    };
  }

  /**
   * THE HUB ON ITS PUBLIC PAGE: its hours and whether it is open now, always — and its number and gate only where it
   * ticked that they go there. Nothing where it wrote nothing.
   */
  onPage(mdpId: string, now: number = Date.now()): HubOnPage | undefined {
    let hub: Mdp;
    try {
      hub = this.mdps.require(mdpId);
    } catch {
      return undefined;
    }
    const c = this.contacts.get(mdpId);
    if (!c) return undefined;
    const zone = this.clockOf(hub, now);
    const openNow = openNowOf(c.openingHours, zone, now, c.openLonger);
    const shown = c.publish === true;
    const page: HubOnPage = {
      ...(c.openingHours ? { openingHours: c.openingHours } : {}),
      ...(openNow ? { openNow } : {}),
      ...(zone ? { zoneName: zoneName(zone, now) } : {}),
      ...(shown && c.phone ? { phone: c.phone } : {}),
      ...(shown && c.phoneAlt ? { phoneAlt: c.phoneAlt } : {}),
      ...(shown && c.askFor ? { askFor: c.askFor } : {}),
      ...(shown && c.gate ? { gate: c.gate } : {}),
      basis: HUB_CONTACT_BASIS,
    };
    return Object.keys(page).length > 1 ? page : undefined;
  }

  /** The hub's clock, as every hub path reads it (MdpService.clockOfHub: its country's, or its pin's where the country keeps several). */
  private clockOf(hub: Mdp, now: number): string | undefined {
    return this.mdps.clockOfHub(hub, now);
  }
}
