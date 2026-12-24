import { AgentService } from './agent.service';
import { openLongerOn, ruleBookOf, useCountryRuleBook } from './country-checklist';
import { hoursOnDay, hoursSayOpen, isOpenAt, longerOf, nextOpenAt, openNow, openUntil } from './hours';
import { hubClockOf } from './hub-clock';
import { HubContactService, hubLongerOf, openNowOf, weekOn } from './hub-contact.service';
import { shutOnArrival } from './hub-out-on-time';
import { hubMay } from './hub-people';
import type { MdpService } from './mdp.service';
import { clockOfMinutes, longerChoices, longerEnd, LONGER_STEPS, type OpenLonger } from './open-longer';
import { COUNTER_ACTS } from './shop-staff.service';
import type { Agent, WeeklyHours } from './pudo.types';

/*
 * 2026-12-24 — OPEN LONGER TODAY (the owner: "since a hub can be hectic, it should be very easy to keep the hub a bit longer open …
 * Same extra time for a shop in fact"). Today's closing time moves later by a fixed step; it counts for that one day and ends by
 * itself. Nairobi keeps East Africa Time (UTC+3) all year: 15:00 UTC is 18:00 on the wall there.
 */
const NAIROBI = 'Africa/Nairobi';
const at = (iso: string) => Date.parse(iso);
const open = (o: string, c: string) => ({ open: o, close: c });
const day = open('08:00', '18:00');
// Monday to Saturday 08:00–18:00; Sunday closed. 14 December 2026 is a Monday.
const WEEK: WeeklyHours = { sun: null, mon: day, tue: day, wed: day, thu: day, fri: day, sat: day };
const MON = '2026-12-14';
const longer = (until: string, d: string = MON): OpenLonger => ({ day: d, until, at: `${d}T12:00:00.000Z` });

function errorOf(fn: () => unknown): { code?: string; text: string } | undefined {
  try {
    fn();
  } catch (e) {
    const body = (e as { getResponse?: () => { code?: string } }).getResponse?.();
    return { code: body?.code, text: (e as Error).message };
  }
  return undefined;
}

describe('open longer today', () => {
  afterEach(() => useCountryRuleBook(undefined));

  describe('the record of one day', () => {
    it('moves the close of the day it names, never another day’s, and never to an earlier time', () => {
      expect(longerEnd(longer('19:00'), MON, 480, 1080)).toBe(1140);
      expect(longerEnd(longer('19:00'), '2026-12-15', 480, 1080)).toBeUndefined();
      expect(longerEnd(longer('18:00'), MON, 480, 1080)).toBeUndefined();
      expect(longerEnd(longer('17:00'), MON, 480, 1080)).toBeUndefined();
      expect(longerEnd(undefined, MON, 480, 1080)).toBeUndefined();
      expect(longerEnd({ ...longer('19:00'), until: 'later' }, MON, 480, 1080)).toBeUndefined();
    });

    it('reads a time at or before the opening as after midnight, as a closing time is read everywhere', () => {
      // 18:00–02:00, kept open until 03:00.
      expect(longerEnd(longer('03:00'), MON, 1080, 1560)).toBe(1620);
      // 08:00–23:30, kept open until half past midnight.
      expect(longerEnd(longer('00:30'), MON, 480, 1410)).toBe(1470);
      expect(clockOfMinutes(1470)).toBe('00:30');
    });

    it('offers half an hour, an hour and two after the usual close: none past the limit, none already behind', () => {
      expect(LONGER_STEPS).toEqual([30, 60, 120]);
      expect(longerChoices(1080, 9999, () => true)).toEqual([
        { minutes: 30, until: '18:30' },
        { minutes: 60, until: '19:00' },
        { minutes: 120, until: '20:00' },
      ]);
      expect(longerChoices(1080, 1140, () => true).map((c) => c.minutes)).toEqual([30, 60]);
      expect(longerChoices(1080, 9999, (end) => end > 1130).map((c) => c.until)).toEqual(['19:00', '20:00']);
    });
  });

  describe('a shop', () => {
    const shop = (over: Partial<Agent> = {}) => ({ openState: 'open', openingHours: WEEK, ...over }) as Agent;

    it('is open until the later time on that day, and by its week’s hours again the day after', () => {
      const a = shop({ openLonger: longer('19:00') });
      // Monday 18:30 on its wall: closed by its week, open with what it said.
      expect(hoursSayOpen(shop(), NAIROBI, at('2026-12-14T15:30:00Z'))).toBe(false);
      expect(hoursSayOpen(a, NAIROBI, at('2026-12-14T15:30:00Z'))).toBe(true);
      expect(openNow(a, NAIROBI, at('2026-12-14T15:30:00Z'))).toBe(true);
      expect(openUntil(a, NAIROBI, at('2026-12-14T15:30:00Z'))).toBe('19:00');
      expect(hoursOnDay(a, NAIROBI, at('2026-12-14T09:00:00Z'), 0)).toEqual({ day: 'mon', periods: [['08:00', '19:00']] });
      // 19:00 sharp: closed.
      expect(hoursSayOpen(a, NAIROBI, at('2026-12-14T16:00:00Z'))).toBe(false);
      // Tuesday 18:30: the week's hours, by themselves.
      expect(hoursSayOpen(a, NAIROBI, at('2026-12-15T15:30:00Z'))).toBe(false);
      expect(hoursOnDay(a, NAIROBI, at('2026-12-15T09:00:00Z'), 0)).toEqual({ day: 'tue', periods: [['08:00', '18:00']] });
    });

    it('never opens a shop its own switch closed, nor a day it planned to be closed', () => {
      expect(openNow(shop({ openState: 'closed', openLonger: longer('19:00') }), NAIROBI, at('2026-12-14T15:30:00Z'))).toBe(false);
      const closures = [{ id: 'c1', from: MON, to: MON, plannedAt: '2026-12-01T00:00:00Z' }] as unknown as Agent['closures'];
      expect(hoursSayOpen(shop({ closures, openLonger: longer('19:00') }), NAIROBI, at('2026-12-14T15:30:00Z'))).toBe(false);
    });

    it('moves the last period only: a lunch break stays a break', () => {
      const split: WeeklyHours = { ...WEEK, mon: { open: '08:00', close: '12:00', more: [open('14:00', '18:00')] } };
      const a = shop({ openingHours: split, openLonger: longer('19:00') });
      expect(hoursSayOpen(a, NAIROBI, at('2026-12-14T10:00:00Z'))).toBe(false); // 13:00, lunch
      expect(hoursOnDay(a, NAIROBI, at('2026-12-14T05:00:00Z'), 0)?.periods).toEqual([['08:00', '12:00'], ['14:00', '19:00']]);
    });

    it('lets a parcel arriving in the extra time be collected then, as the planners ask it', () => {
      const arrival = new Date('2026-12-14T15:30:00Z'); // 18:30
      expect(isOpenAt(WEEK, arrival, undefined, NAIROBI)).toBe(false);
      expect(isOpenAt(WEEK, arrival, undefined, NAIROBI, longer('19:00'))).toBe(true);
      expect(nextOpenAt(WEEK, arrival, undefined, NAIROBI, longer('19:00'))).toEqual(arrival);
      // Without it: Tuesday 08:00 on its wall.
      expect(nextOpenAt(WEEK, arrival, undefined, NAIROBI).toISOString()).toBe('2026-12-15T05:00:00.000Z');
    });

    it('says what can be said about today’s close: the usual time, the steps still ahead, and what was said', () => {
      // Monday noon: all three.
      expect(longerOf(shop(), NAIROBI, at('2026-12-14T09:00:00Z'))).toEqual({
        day: MON,
        usual: '18:00',
        choices: [
          { minutes: 30, until: '18:30' },
          { minutes: 60, until: '19:00' },
          { minutes: 120, until: '20:00' },
        ],
      });
      // 18:40, closed forty minutes ago: half an hour later is behind; an hour and two are still on offer.
      expect(longerOf(shop(), NAIROBI, at('2026-12-14T15:40:00Z'))?.choices.map((c) => c.until)).toEqual(['19:00', '20:00']);
      // Said: shown with the usual time, and the steps stay on offer to change it.
      expect(longerOf(shop({ openLonger: longer('19:00') }), NAIROBI, at('2026-12-14T15:40:00Z'))).toMatchObject({ usual: '18:00', until: '19:00' });
      // 20:30: nothing left to move, and what was said is over.
      expect(longerOf(shop({ openLonger: longer('19:00') }), NAIROBI, at('2026-12-14T17:30:00Z'))).toBeUndefined();
      // Sunday: no hours, nothing to move. No clock: nothing.
      expect(longerOf(shop(), NAIROBI, at('2026-12-13T09:00:00Z'))).toBeUndefined();
      expect(longerOf(shop(), undefined, at('2026-12-14T09:00:00Z'))).toBeUndefined();
    });

    it('past midnight: the day is the one whose evening it still is, and nothing runs into the next morning’s opening', () => {
      // Friday 18:00–02:00; Saturday opens 03:00, so only an hour of room.
      const late: WeeklyHours = { fri: open('18:00', '02:00'), sat: open('03:00', '12:00') };
      // Saturday 01:30 on the wall (Friday 22:30 UTC): still Friday's evening.
      const v = longerOf(shop({ openingHours: late }), NAIROBI, at('2026-12-18T22:30:00Z'));
      expect(v).toEqual({ day: '2026-12-18', usual: '02:00', choices: [{ minutes: 30, until: '02:30' }, { minutes: 60, until: '03:00' }] });
      const a = shop({ openingHours: late, openLonger: longer('02:30', '2026-12-18') });
      expect(hoursSayOpen(a, NAIROBI, at('2026-12-18T23:15:00Z'))).toBe(true); // 02:15
      expect(hoursSayOpen(a, NAIROBI, at('2026-12-18T23:30:00Z'))).toBe(false); // 02:30
    });

    describe('saying it', () => {
      let seq = 0;
      const service = () => new AgentService(...(Array.from({ length: 10 }, () => ({})) as unknown as ConstructorParameters<typeof AgentService>));
      const shopIn = (svc: AgentService, over: Partial<Agent> = {}): Agent => {
        seq += 1;
        const a = { agentId: `agt_l${seq}`, did: `did:glos:longer${seq}`, shopName: `Duka ${seq}`, zone: 'Nairobi', country: 'KE', location: { lat: -1.28, lng: 36.82 }, openState: 'open', openingHours: WEEK, shelf: { rows: 3, cols: 3 }, status: 'ACTIVE', ...over } as Agent;
        (svc as unknown as { agents: { set(k: string, v: Agent): void } }).agents.set(a.did, a);
        return a;
      };
      const NOON = at('2026-12-14T09:00:00Z');

      it('keeps the day and the time of the step chosen, and takes it away again for the usual time', () => {
        const svc = service();
        const a = shopIn(svc);
        expect(svc.openLonger(a.did, 60, NOON).openLonger).toEqual({ day: MON, until: '19:00', at: new Date(NOON).toISOString() });
        expect(svc.longerOf(svc.get(a.did), NOON)).toMatchObject({ until: '19:00', usual: '18:00' });
        // Another step replaces it; it is reckoned from the usual close, never from the one said before.
        expect(svc.openLonger(a.did, 30, NOON).openLonger?.until).toBe('18:30');
        expect(svc.openLonger(a.did, 0, NOON).openLonger).toBeUndefined();
        expect(svc.longerOf(svc.get(a.did), NOON)?.until).toBeUndefined();
      });

      it('refuses a step that is not on offer, before anything is written', () => {
        const svc = service();
        const a = shopIn(svc);
        // 19:10: half an hour and an hour later are both behind.
        expect(errorOf(() => svc.openLonger(a.did, 60, at('2026-12-14T16:10:00Z')))).toMatchObject({ code: 'INVALID_STATE', text: expect.stringMatching(/cannot be moved/) });
        // A Sunday it does not open.
        expect(errorOf(() => svc.openLonger(a.did, 30, at('2026-12-13T09:00:00Z')))?.code).toBe('INVALID_STATE');
        expect(svc.get(a.did).openLonger).toBeUndefined();
      });

      it('offers nothing to a shop closed for now by its own switch: that has no hour to move', () => {
        const svc = service();
        const a = shopIn(svc, { openState: 'closed' });
        expect(svc.longerOf(a, NOON)).toBeUndefined();
        expect(errorOf(() => svc.openLonger(a.did, 30, NOON))?.code).toBe('INVALID_STATE');
      });

      it('is the country’s to turn off: then nothing is offered and the door refuses, but the usual time can always be put back', () => {
        const svc = service();
        const a = shopIn(svc, { country: 'NL', location: { lat: 52.09, lng: 5.12 } });
        expect(openLongerOn('NL')).toBe(true);
        svc.openLonger(a.did, 30, NOON);
        useCountryRuleBook(ruleBookOf({ NL: { open_longer: { on: false } } }));
        expect([openLongerOn('NL'), openLongerOn('KE'), openLongerOn(undefined)]).toEqual([false, true, true]);
        expect(svc.longerOf(svc.get(a.did), NOON)).toBeUndefined();
        expect(errorOf(() => svc.openLonger(a.did, 60, NOON))).toMatchObject({ code: 'INVALID_STATE', text: expect.stringMatching(/not offered in your country/) });
        expect(svc.openLonger(a.did, 0, NOON).openLonger).toBeUndefined();
      });
    });
  });

  describe('a hub', () => {
    const hubDay = open('07:00', '18:00');
    const week = { sun: null, mon: hubDay, tue: hubDay, wed: hubDay, thu: hubDay, fri: hubDay, sat: open('08:00', '12:00') };
    const clockOfHub = (h: { location?: { lat?: number; lng?: number } }, now: number) => hubClockOf('KE', h.location, now);
    const hub = { mdpId: 'mdp_1', did: 'did:hub:1', name: 'Ghala Hub', zones: ['North'], location: { lat: -1.3, lng: 36.88 } };
    const service = (country = 'KE') => new HubContactService({ require: () => hub, countryOf: () => country, clockOfHub } as unknown as MdpService);
    const NOON = at('2026-12-14T09:00:00Z');

    it('counts its week with that one day’s close moved: the same week on every other day', () => {
      expect(weekOn(week, longer('19:00'), MON).mon).toEqual(open('07:00', '19:00'));
      expect(weekOn(week, longer('19:00'), '2026-12-15')).toBe(week);
      expect(weekOn(week, longer('17:00'), MON)).toBe(week);
      expect(weekOn(week, longer('19:00', '2026-12-13'), '2026-12-13')).toBe(week); // a Sunday it keeps no hours on
      expect(weekOn(week, undefined, MON)).toBe(week);
    });

    it('is open until the later time, and says it is later than its week’s hours', () => {
      expect(openNowOf(week, NAIROBI, at('2026-12-14T15:30:00Z'))).toMatchObject({ open: false });
      expect(openNowOf(week, NAIROBI, at('2026-12-14T15:30:00Z'), longer('19:00'))).toEqual({ open: true, until: '19:00', longer: true });
      expect(openNowOf(week, NAIROBI, at('2026-12-14T16:00:00Z'), longer('19:00'))).toMatchObject({ open: false, opensDay: 'tue' });
      // The day after: its week's hours, and nothing said about "longer".
      expect(openNowOf(week, NAIROBI, at('2026-12-15T09:00:00Z'), longer('19:00'))).toEqual({ open: true, until: '18:00' });
    });

    it('offers the steps until the end of its day, its week keeping no hours past midnight', () => {
      expect(hubLongerOf(week, undefined, NAIROBI, NOON)).toEqual({ day: MON, usual: '18:00', choices: [{ minutes: 30, until: '18:30' }, { minutes: 60, until: '19:00' }, { minutes: 120, until: '20:00' }] });
      const lateWeek = { mon: open('07:00', '23:00') };
      expect(hubLongerOf(lateWeek, undefined, NAIROBI, NOON)?.choices).toEqual([{ minutes: 30, until: '23:30' }]);
      expect(hubLongerOf({ mon: open('07:00', '23:45') }, undefined, NAIROBI, NOON)).toBeUndefined();
      expect(hubLongerOf(week, undefined, NAIROBI, at('2026-12-13T09:00:00Z'))).toBeUndefined(); // Sunday
      expect(hubLongerOf(week, undefined, undefined, NOON)).toBeUndefined();
      expect(hubLongerOf(undefined, undefined, NAIROBI, NOON)).toBeUndefined();
    });

    it('keeps what was said beside its entry, whose own words stay as its owner wrote them', () => {
      const svc = service();
      svc.set('mdp_1', { openingHours: week, phone: '+254 700 000 001' }, 'Owner', at('2026-12-01T09:00:00Z'));
      const v = svc.openLonger('mdp_1', 60, NOON);
      expect(v.longer).toMatchObject({ usual: '18:00', until: '19:00' });
      expect(v).toMatchObject({ saidBy: 'Owner', saidAt: '2026-12-01T09:00:00.000Z', phone: '+254 700 000 001' });
      expect(svc.openingHoursOf('mdp_1')?.mon).toEqual(hubDay);
      // 18:30: open, until 19:00 — on a driver's stop and on its public page alike.
      expect(svc.atStop('mdp_1', at('2026-12-14T15:30:00Z'))?.openNow).toEqual({ open: true, until: '19:00', longer: true });
      expect(svc.onPage('mdp_1', at('2026-12-14T15:30:00Z'))?.openNow).toEqual({ open: true, until: '19:00', longer: true });
      // The usual time again.
      expect(svc.openLonger('mdp_1', 0, NOON).longer?.until).toBeUndefined();
      expect(svc.atStop('mdp_1', at('2026-12-14T15:30:00Z'))?.openNow).toMatchObject({ open: false });
    });

    it('lets a driver who gets there in the extra time be offered the bag: its hours as they count at that moment', () => {
      const svc = service();
      svc.set('mdp_1', { openingHours: week }, 'Owner', at('2026-12-01T09:00:00Z'));
      const arrive = at('2026-12-14T15:30:00Z'); // 18:30
      expect(shutOnArrival(svc.hoursAt('mdp_1', arrive), NAIROBI, arrive)).toEqual({ opensAt: at('2026-12-15T04:00:00Z') });
      svc.openLonger('mdp_1', 60, NOON);
      expect(shutOnArrival(svc.hoursAt('mdp_1', arrive), NAIROBI, arrive)).toBeUndefined();
      // Tuesday at the same hour: closed again, by itself.
      const tuesday = at('2026-12-15T15:30:00Z');
      expect(shutOnArrival(svc.hoursAt('mdp_1', tuesday), NAIROBI, tuesday)).toEqual({ opensAt: at('2026-12-16T04:00:00Z') });
    });

    it('refuses a step not on offer and a hub that keeps no hours, before anything is written; and follows its country’s switch', () => {
      const svc = service();
      expect(errorOf(() => svc.openLonger('mdp_1', 30, NOON))?.code).toBe('INVALID_STATE');
      svc.set('mdp_1', { openingHours: week }, 'Owner', at('2026-12-01T09:00:00Z'));
      expect(errorOf(() => svc.openLonger('mdp_1', 30, at('2026-12-14T16:00:00Z')))).toMatchObject({ code: 'INVALID_STATE', text: expect.stringMatching(/cannot be moved/) });
      expect(svc.of('mdp_1')?.openLonger).toBeUndefined();
      useCountryRuleBook(ruleBookOf({ KE: { open_longer: { on: false } } }));
      expect(svc.viewOf('mdp_1', NOON).longer).toBeUndefined();
      expect(errorOf(() => svc.openLonger('mdp_1', 30, NOON))?.text).toMatch(/not offered in your country/);
    });

    it('is its owner’s and a supervisor’s to say, never a clerk’s', () => {
      expect([hubMay('owner', 'openLonger'), hubMay('supervisor', 'openLonger'), hubMay('clerk', 'openLonger'), hubMay(undefined, 'openLonger')]).toEqual([true, true, false, false]);
    });
  });

  it('is kept under who did it, at a shop’s counter and on a hub’s floor: later, or the usual time again', () => {
    for (const handler of ['openLonger', 'hubOpenLonger']) {
      const words = COUNTER_ACTS[handler] as (body: Record<string, unknown>) => string;
      expect([words({ minutes: 60 }), words({ minutes: 0 })]).toEqual(['counterAct.openLonger', 'counterAct.usualClose']);
    }
  });
});
