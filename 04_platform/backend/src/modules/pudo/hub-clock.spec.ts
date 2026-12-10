import 'reflect-metadata';
import { readFileSync } from 'fs';
import { AT_THE_COUNTER_KEY } from '../../foundation/auth/at-the-counter';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { GlosError } from '../../foundation/http/glos-error';
import { HubSpaceController } from './hub-space.controller';
import { MdpService } from './mdp.service';
import { join } from 'path';
import { CLEARLY_NEARER, clockPlaceOf, hubClockChoices, hubClockOf, hubClockReading, isHubClockChoice, kmBetween } from './hub-clock';
import { HubClockSweeper } from './hub-clock.sweeper';
import { ZONE_PLACES } from './hub-clock.points';

/*
 * 2026-12-10 — A HUB'S CLOCK FROM ITS PIN, where its country keeps more than one (hub-clock.ts). One clock: that one, pin or none.
 * Several: the zone whose own place lies clearly nearest the pin; between two clocks, or with no pin, none — never a guess. And every
 * hub path reads its clock that one way (the board, its cut-offs, its arrivals, its contact card, its day).
 */
const NOW = Date.parse('2026-12-10T09:00:00.000Z');

describe("a hub's clock", () => {
  it('a country with one clock: that clock, wherever the pin, and with none', () => {
    expect(hubClockOf('KE', { lat: -1.03, lng: 37.07 }, NOW)).toBe('Africa/Nairobi');
    expect(hubClockOf('KE', undefined, NOW)).toBe('Africa/Nairobi');
    expect(hubClockOf('NL', { lat: 52.37, lng: 4.9 }, NOW)).toBe('Europe/Amsterdam');
  });

  it('the Congo: Kinshasa’s clock in the west, Lubumbashi’s in the east; Kisangani, between the two, none', () => {
    expect(hubClockOf('CD', { lat: -4.32, lng: 15.31 }, NOW)).toBe('Africa/Kinshasa');
    expect(hubClockOf('CD', { lat: 0.05, lng: 18.26 }, NOW)).toBe('Africa/Kinshasa'); // Mbandaka
    expect(hubClockOf('CD', { lat: -1.68, lng: 29.22 }, NOW)).toBe('Africa/Lubumbashi'); // Goma
    expect(hubClockOf('CD', { lat: -11.66, lng: 27.48 }, NOW)).toBe('Africa/Lubumbashi');
    expect(hubClockOf('CD', { lat: 0.52, lng: 25.19 }, NOW)).toBeUndefined(); // Kisangani: not clearly nearer either
  });

  it('Spain: the mainland and Ceuta keep one clock, the Canary Islands another', () => {
    expect(hubClockOf('ES', { lat: 40.42, lng: -3.7 }, NOW)).toBe('Europe/Madrid');
    // Ceuta keeps its own zone's name: the same clock as Madrid's.
    expect(hubClockOf('ES', { lat: 35.89, lng: -5.32 }, NOW)).toBe('Africa/Ceuta');
    expect(hubClockOf('ES', { lat: 28.12, lng: -15.43 }, NOW)).toBe('Atlantic/Canary');
  });

  it('several clocks and no pin, a pin at 0,0, or a pin that is not one: none', () => {
    expect(hubClockOf('CD', undefined, NOW)).toBeUndefined();
    expect(hubClockOf('CD', { lat: 0, lng: 0 }, NOW)).toBeUndefined();
    expect(hubClockOf('CD', { lat: Number.NaN, lng: 20 }, NOW)).toBeUndefined();
    expect(hubClockOf('ZZ', { lat: -1, lng: 37 }, NOW)).toBeUndefined();
  });

  it('“clearly nearer” is three quarters of the distance, measured on the earth', () => {
    expect(CLEARLY_NEARER).toBe(0.75);
    expect(Math.round(kmBetween({ lat: -4.32, lng: 15.31 }, { lat: -11.66, lng: 27.48 }))).toBeGreaterThan(1500);
    expect(ZONE_PLACES.CD.map(([z]) => z)).toEqual(['Africa/Kinshasa', 'Africa/Lubumbashi']);
  });

  it('2026-12-10: the owner’s choice is read first — pin or none — while it is one of the hub’s country’s clocks', () => {
    // Kinshasa’s pin, Lubumbashi chosen: the owner’s word holds.
    expect(hubClockReading('CD', { lat: -4.32, lng: 15.31 }, NOW, 'Africa/Lubumbashi')).toEqual({ zone: 'Africa/Lubumbashi', from: 'owner' });
    // Kisangani, between the two clocks: the pin says none, the owner says one.
    expect(hubClockReading('CD', { lat: 0.52, lng: 25.19 }, NOW)).toEqual({});
    expect(hubClockReading('CD', { lat: 0.52, lng: 25.19 }, NOW, 'Africa/Kinshasa')).toEqual({ zone: 'Africa/Kinshasa', from: 'owner' });
    expect(hubClockOf('CD', undefined, NOW, 'Africa/Lubumbashi')).toBe('Africa/Lubumbashi');
    // The Canary Islands chosen for a hub in Spain: its own country’s.
    expect(hubClockOf('ES', { lat: 40.42, lng: -3.7 }, NOW, 'Atlantic/Canary')).toBe('Atlantic/Canary');
  });

  it('2026-12-10: a choice not of the hub’s country is no choice: the pin, or the country’s one clock, as before', () => {
    expect(hubClockReading('CD', { lat: -4.32, lng: 15.31 }, NOW, 'Europe/Madrid')).toEqual({ zone: 'Africa/Kinshasa', from: 'pin' });
    expect(hubClockReading('CD', { lat: 0.52, lng: 25.19 }, NOW, 'Africa/Nairobi')).toEqual({});
    expect(hubClockReading('KE', { lat: -1.03, lng: 37.07 }, NOW, 'Africa/Kinshasa')).toEqual({ zone: 'Africa/Nairobi', from: 'country' });
    expect(hubClockOf('CD', undefined, NOW, 'Not/AZone')).toBeUndefined();
    expect(isHubClockChoice('CD', 'Africa/Kinshasa', NOW)).toBe(true);
    expect(isHubClockChoice('CD', 'Europe/Madrid', NOW)).toBe(false);
    expect(isHubClockChoice('KE', 'Africa/Nairobi', NOW)).toBe(false); // one clock: nothing to choose
    expect(isHubClockChoice('CD', undefined, NOW)).toBe(false);
  });

  it('2026-12-10: the clocks a hub’s owner chooses from: its country’s places where it keeps several; none where it keeps one', () => {
    expect(hubClockChoices('CD', NOW)).toEqual(['Africa/Kinshasa', 'Africa/Lubumbashi']);
    expect(hubClockChoices('ES', NOW)).toEqual(['Europe/Madrid', 'Africa/Ceuta', 'Atlantic/Canary']);
    expect(hubClockChoices('cd', NOW)).toEqual(['Africa/Kinshasa', 'Africa/Lubumbashi']);
    for (const one of ['KE', 'NL', 'BG', 'ET', 'TZ', 'UG']) expect({ one, choices: hubClockChoices(one, NOW) }).toEqual({ one, choices: [] });
    expect(hubClockChoices(undefined, NOW)).toEqual([]);
    expect(hubClockChoices('ZZ', NOW)).toEqual([]);
  });

  it('every hub path reads its clock the one way: none counts its country’s clocks by itself', () => {
    for (const file of ['mdp.service.ts', 'hub-arrival.service.ts', 'hub-contact.service.ts', 'inbound.service.ts']) {
      const src = readFileSync(join(__dirname, file), 'utf8');
      expect({ file, countsCountryClocks: /clocksOfCountry\(/.test(src) }).toEqual({ file, countsCountryClocks: false });
    }
    expect(readFileSync(join(__dirname, 'mdp.service.ts'), 'utf8')).toMatch(/return hubClockOf\(this\.countryOf\(mdp\), mdp\.location, now, mdp\.timeZone\);/);
    // 2026-12-10 — a freight place’s clock from its drop point’s pin, the same way (gap 4): the receiver’s day, and the window on the carrier’s clock.
    expect(readFileSync(join(__dirname, 'inbound.service.ts'), 'utf8')).toMatch(/return hubClockOf\(country, f\.destLocation, now\);/);
    const dispatch = readFileSync(join(__dirname, 'dispatch.service.ts'), 'utf8');
    expect(dispatch).toMatch(/const door = f\.destCountry \? hubClockOf\(f\.destCountry, f\.destLocation, now\) : undefined;/);
    expect(/clocksOfCountry\(/.test(dispatch)).toBe(false);
  });
});

/*
 * 2026-12-10 — THE DOOR THE HUB'S OWNER CHOOSES ITS CLOCK AT (PUT sbg/mdps/:id/clock), and the service behind it, with stand-ins: its
 * owner's alone — a supervisor and a clerk are refused (at the guard too: the door has no counter mark), staff and another hub too;
 * a clock not of its country is refused and nothing is kept.
 */
describe('the hub’s owner chooses its clock', () => {
  const KIS = 'did:glos:kisangani';
  const hub: { mdpId: string; did: string; country: string; location: { lat: number; lng: number }; timeZone?: string } = { mdpId: 'mdp_kis', did: KIS, country: 'CD', location: { lat: 0.52, lng: 25.19 } };
  const saved: string[] = [];
  // MdpService's own setHubClock, run on a stand-in of what it reads.
  const inner = {
    require: (id: string) => {
      if (id !== hub.mdpId) throw new GlosError('NOT_FOUND', 'no hub');
      return hub;
    },
    countryOf: (m: { country: string }) => m.country,
    mdps: { set: (id: string) => saved.push(id) },
    cutOffsOf: (id: string, now: number) => ({ mdpId: id, ...hubClockReading(hub.country, hub.location, now, hub.timeZone), required: false, missing: false, stops: [] }),
  };
  const setHubClock = (id: string, zone: string) => (MdpService.prototype.setHubClock as (this: unknown, id: string, zone: string, now: number) => unknown).call(inner, id, zone, NOW);
  const hands: Record<string, 'owner' | 'supervisor' | 'clerk'> = { owner: 'owner', 'shopstaff:ssm_boss': 'supervisor', 'shopstaff:ssm_clerk': 'clerk' };
  const people = { hubHandOf: (a: IntrospectionResult) => (a.did === KIS ? hands[a.revocationKey ?? 'owner'] : a.did ? 'owner' : undefined) };
  const controller = new HubSpaceController({ require: inner.require, setHubClock } as never, {} as never, {} as never, people as never);
  const owner: IntrospectionResult = { active: true, role: 'mdp', did: KIS };
  const refusal = (fn: () => unknown): [string | undefined, string | undefined] => {
    try {
      fn();
    } catch (e) {
      return [(e as GlosError).code, (e as Error).message];
    }
    return [undefined, undefined];
  };

  beforeEach(() => {
    delete hub.timeZone;
    saved.length = 0;
  });

  it('its owner chooses one of its country’s clocks: kept on the hub, and its cut-offs answered on it', () => {
    expect(controller.setClock('mdp_kis', { timeZone: 'Africa/Lubumbashi' }, owner)).toMatchObject({ mdpId: 'mdp_kis', zone: 'Africa/Lubumbashi', from: 'owner' });
    expect(hub.timeZone).toBe('Africa/Lubumbashi');
    expect(saved).toEqual(['mdp_kis']);
    // Chosen again: the other one.
    controller.setClock('mdp_kis', { timeZone: ' Africa/Kinshasa ' }, owner);
    expect(hub.timeZone).toBe('Africa/Kinshasa');
  });

  it('a clock not of its country, or no clock, is refused, and nothing is kept', () => {
    for (const zone of ['Europe/Madrid', 'Africa/Nairobi', 'Not/AZone', '']) {
      expect([zone, ...refusal(() => controller.setClock('mdp_kis', { timeZone: zone }, owner))]).toEqual([zone, 'VALIDATION_FAILED', 'That clock is not one kept in the hub’s country. Choose one from the list.']);
    }
    expect(hub.timeZone).toBeUndefined();
    expect(saved).toEqual([]);
  });

  it('a supervisor, a clerk, SeeBuyGet staff and another hub are refused, by name; nothing is kept', () => {
    const boss: IntrospectionResult = { ...owner, revocationKey: 'shopstaff:ssm_boss' };
    const clerk: IntrospectionResult = { ...owner, revocationKey: 'shopstaff:ssm_clerk' };
    expect(refusal(() => controller.setClock('mdp_kis', { timeZone: 'Africa/Kinshasa' }, boss))).toEqual(['FORBIDDEN', 'Only the hub’s owner chooses its clock.']);
    expect(refusal(() => controller.setClock('mdp_kis', { timeZone: 'Africa/Kinshasa' }, clerk))).toEqual(['FORBIDDEN', 'Only the hub’s owner chooses its clock.']);
    expect(refusal(() => controller.setClock('mdp_kis', { timeZone: 'Africa/Kinshasa' }, { active: true, role: 'operator', did: 'did:glos:ops1' }))).toEqual(['FORBIDDEN', 'The hub’s owner chooses its clock: SeeBuyGet staff read it and change nothing']);
    expect(refusal(() => controller.setClock('mdp_kis', { timeZone: 'Africa/Kinshasa' }, { active: true, role: 'mdp', did: 'did:glos:elsewhere' }))[0]).toBe('FORBIDDEN');
    expect(hub.timeZone).toBeUndefined();
    expect(saved).toEqual([]);
  });

  it('the door has no counter mark: the hub’s people are refused at the guard before it is reached', () => {
    const h = (HubSpaceController.prototype as unknown as Record<string, object>).setClock;
    expect(Reflect.getMetadata(AT_THE_COUNTER_KEY, h)).toBeUndefined();
  });
});

/*
 * 2026-12-10 — A CHOICE NO LONGER ITS COUNTRY'S (gap 3; the coordinator): MdpService.tellLostClocks, run on stand-ins, and the
 * sweeper over it. Each hub whose owner's chosen clock is no longer one of its country's is told once for that choice; a choice that
 * is valid again lets the mark go; a new choice (setHubClock) lets it go too, and a later loss is told again.
 */
describe('a hub whose chosen clock is no longer its country’s is told, once for that choice', () => {
  type Hub = { mdpId: string; did: string; country: string; timeZone?: string; clockLostTold?: string };
  const make = (hubs: Hub[]) => {
    const told: Array<{ event: string; payload: unknown }> = [];
    const saved: string[] = [];
    const inner = {
      list: () => hubs,
      require: (id: string) => hubs.find((h) => h.mdpId === id)!,
      countryOf: (m: Hub) => m.country,
      mdps: { set: (id: string) => saved.push(id) },
      events: { publish: (event: string, payload: unknown) => (told.push({ event, payload }), Promise.resolve()) },
      cutOffsOf: (id: string) => ({ mdpId: id }),
    };
    const tell = () => (MdpService.prototype.tellLostClocks as (this: unknown, now: number) => string[]).call(inner, NOW);
    const choose = (id: string, zone: string) => (MdpService.prototype.setHubClock as (this: unknown, id: string, zone: string, now: number) => unknown).call(inner, id, zone, NOW);
    return { told, saved, tell, choose, inner };
  };

  it('a choice its country no longer keeps: its owner told once, by the hub’s account, with the clock named', () => {
    const lost: Hub = { mdpId: 'mdp_kis', did: 'did:glos:kis', country: 'CD', timeZone: 'Africa/Nairobi' };
    const kept: Hub = { mdpId: 'mdp_lub', did: 'did:glos:lub', country: 'CD', timeZone: 'Africa/Lubumbashi' };
    const none: Hub = { mdpId: 'mdp_nai', did: 'did:glos:nai', country: 'KE' };
    const { told, saved, tell } = make([lost, kept, none]);
    expect(tell()).toEqual(['mdp_kis']);
    expect(told).toEqual([{ event: 'pudo.hub_clock_lost', payload: { did: 'did:glos:kis', mdpId: 'mdp_kis', zone: 'Africa/Nairobi' } }]);
    expect(lost.clockLostTold).toBe('Africa/Nairobi');
    expect(saved).toEqual(['mdp_kis']);
    // Not again for the same choice.
    expect(tell()).toEqual([]);
    expect(told).toHaveLength(1);
    // The choice is not taken away: the owner chooses again.
    expect(lost.timeZone).toBe('Africa/Nairobi');
  });

  it('a choice valid again lets the mark go; lost once more, it is told once more', () => {
    const hub: Hub = { mdpId: 'mdp_kis', did: 'did:glos:kis', country: 'KE', timeZone: 'Africa/Kinshasa' };
    const { told, tell } = make([hub]);
    expect(tell()).toEqual(['mdp_kis']);
    hub.country = 'CD';
    expect(tell()).toEqual([]);
    expect(hub.clockLostTold).toBeUndefined();
    hub.country = 'KE';
    expect(tell()).toEqual(['mdp_kis']);
    expect(told).toHaveLength(2);
  });

  it('its owner chooses again: the mark goes with the old choice, and a later loss is told', () => {
    const hub: Hub = { mdpId: 'mdp_kis', did: 'did:glos:kis', country: 'CD', timeZone: 'Africa/Nairobi' };
    const { told, tell, choose } = make([hub]);
    expect(tell()).toEqual(['mdp_kis']);
    choose('mdp_kis', 'Africa/Kinshasa');
    expect(hub.timeZone).toBe('Africa/Kinshasa');
    expect(hub.clockLostTold).toBeUndefined();
    expect(tell()).toEqual([]);
    hub.country = 'KE';
    expect(tell()).toEqual(['mdp_kis']);
    expect(told.map((t) => (t.payload as { zone: string }).zone)).toEqual(['Africa/Nairobi', 'Africa/Kinshasa']);
  });

  it('the sweeper asks the service, and a fault in one look is not a fault of the server', () => {
    const asked: number[] = [];
    const sweeper = new HubClockSweeper({ tellLostClocks: (now: number) => (asked.push(now), ['mdp_kis']) } as never);
    expect(sweeper.sweep(NOW)).toEqual(['mdp_kis']);
    expect(asked).toEqual([NOW]);
    const broken = new HubClockSweeper({ tellLostClocks: () => { throw new Error('down'); } } as never);
    expect(broken.sweep(NOW)).toEqual([]);
  });

  it('the place said in the notice: the clock’s own place, words spaced', () => {
    expect(clockPlaceOf('Africa/Lubumbashi')).toBe('Lubumbashi');
    expect(clockPlaceOf('America/Argentina/Buenos_Aires')).toBe('Buenos Aires');
  });
});
