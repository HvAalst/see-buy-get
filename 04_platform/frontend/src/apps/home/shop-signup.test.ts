import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { addressCountry, addressLine, EMPTY_JOIN, fromAddressForNow, placedFromAddressMay, signupBody, stepBlocker, stepsFor, zoneFromAddress, type JoinForm, type RoleSpec } from './logic';
import { en } from '../../shared/i18n/catalogs/en';
import { enHome } from '../../shared/i18n/catalogs/en.home';
import { interpolate, type MessageKey } from '../../shared/i18n';
import type { AddressFormat } from '../../shared/account/address';

/*
 * 2026-11-03 — THE SHOP SIGN-UP (the owner: "the shop sign up is asking for id number, but not yet the upload. same for
 * trading license … we should take the same measures as business, skip, but pending. photo or pdf for both docs"; and "A
 * country like the Netherlands should be checked at first step … It would trigger the address field besides the map …
 * An address would be better in that case").
 */
const words = { ...en, ...enHome } as Record<string, string>;
const t = (key: MessageKey, params?: Record<string, string | number>) => (params ? interpolate(words[key] ?? key, params) : (words[key] ?? key));
const shop = { id: 'pudo', kind: 'signup' } as unknown as RoleSpec;
const hub = { id: 'mdp', kind: 'signup' } as unknown as RoleSpec;
const NL: AddressFormat = { country: 'NL', fields: [{ key: 'street', required: true }, { key: 'number', required: true }, { key: 'postcode', required: true }, { key: 'town', required: true }] } as AddressFormat;
const KE: AddressFormat = { country: 'KE', fields: [{ key: 'line', required: false }, { key: 'area', required: false }, { key: 'town', required: true }] } as AddressFormat;
const form = (over: Partial<JoinForm>): JoinForm => ({ ...EMPTY_JOIN, country: 'NL', location: { lat: 52.37, lng: 4.9 }, ...over });

describe('a shop’s papers, after its account is made', () => {
  it('are a step of their own after the email, skippable, and all three to send', () => {
    expect(stepsFor('signup', false, true)).toEqual(['phone', 'code', 'about', 'where', 'login', 'papers', 'done']);
    expect(stepsFor('signup')).not.toContain('papers');
    expect(stepBlocker(shop, 'papers', form({}), t)).toMatch(/skip for now/);
    expect(stepBlocker(shop, 'papers', form({ shopPapers: { idCopyRef: 'med_1', tradingLicenceRef: 'med_2', shopPhotoRef: 'med_3' } }), t)).toBeNull();
    const screen = readFileSync('src/apps/home/screens/JoinScreen.tsx', 'utf8');
    // The ID and the licence take a photo or a PDF; the shop's front a photo.
    expect(screen).toMatch(/<PhotoField id="shop-id" document /);
    expect(screen).toMatch(/<PhotoField id="shop-licence-paper" document /);
    expect(screen).toMatch(/actions\.sendShopPapers\(true\)/);
    expect(readFileSync('src/shared/ui/PhotoField.tsx', 'utf8')).toMatch(/accept="image\/\*,application\/pdf"/);
  });
});

describe('a shop’s place, in its country’s way', () => {
  it('asks the address where the country writes it with a postcode, and not the area', () => {
    expect(addressCountry(NL)).toBe(true);
    expect(addressCountry(KE)).toBe(false);
    expect(stepBlocker(shop, 'where', form({ addressFormat: NL }), t)).toMatch(/address/);
    const full = { country: 'NL', street: 'Keizersgracht', number: '123', postcode: '1015 CJ', town: 'Amsterdam' };
    expect(stepBlocker(shop, 'where', form({ addressFormat: NL, address: full }), t)).toBeNull();
    // Kenya keeps the area, as before.
    expect(stepBlocker(shop, 'where', form({ country: 'KE', addressFormat: KE, zone: '' }), t)).toMatch(/area/);
    expect(addressLine(full, NL)).toBe('Keizersgracht, 123, 1015 CJ, Amsterdam');
    expect(zoneFromAddress(full)).toBe('1015');
    const body = signupBody(shop, form({ addressFormat: NL, address: full, displayName: 'Hoek', email: 'a@b.nl', password: 'x'.repeat(10) }), 'm') as { profile: { agent: { zone: string; physicalAddress?: string } } };
    expect(body.profile.agent).toMatchObject({ zone: '1015', physicalAddress: 'Keizersgracht, 123, 1015 CJ, Amsterdam' });
  });
});

/*
 * 2026-12-09 (w5-hub) — A SHOP DROPS ITS OWN PIN AT SIGN-UP. Approval waits for the shop's own pin (AgentService.decideKyc); a shop
 * that signs itself up drops it on the "Where are you?" step, and the server keeps it as the shop's own (locatedBy 'pin',
 * first-day-from-zero.e2e-spec.ts). The map opens where the phone is (the lesson: a pin map opens where you are), else on the
 * country, else the whole world; with no position from the phone the pin is dropped by hand, never set for them.
 */
describe('a shop’s own pin, dropped at sign-up', () => {
  const full = { country: 'NL', street: 'Keizersgracht', number: '123', postcode: '1015 CJ', town: 'Amsterdam' };

  it('is asked before the step goes on — in a country written with a postcode as well as one written by area', () => {
    expect(stepBlocker(shop, 'where', form({ location: null, addressFormat: NL, address: full }), t)).toBe(t('home.block.location'));
    expect(stepBlocker(shop, 'where', form({ location: null, country: 'KE', addressFormat: KE, zone: 'Z-A' }), t)).toBe(t('home.block.location'));
    expect(stepBlocker(shop, 'where', form({ country: 'KE', addressFormat: KE, zone: 'Z-A' }), t)).toBeNull();
  });

  it('is sent with the sign-up as the shop’s location', () => {
    const pin = { lat: -1.2841, lng: 36.8233 };
    const body = signupBody(shop, form({ country: 'KE', addressFormat: KE, zone: 'Z-A', location: pin, displayName: 'Duka', email: 'a@b.ke', password: 'x'.repeat(10) }), 'm') as { profile: { agent: { location?: unknown } } };
    expect(body.profile.agent.location).toEqual(pin);
  });

  it('is dropped on a map that opens where the phone is, the world where nothing is known, and is never set by hand for them', () => {
    const screen = readFileSync('src/apps/home/screens/JoinScreen.tsx', 'utf8');
    const where = screen.slice(screen.indexOf('function WhereStep('), screen.indexOf('/* ------------------------------------------------------------------ login -- */'));
    // The step asks the phone itself, so the map does not ask a second time; a pin dropped by hand is the one kept.
    expect(where).toMatch(/useWhereYouAre\(f, country,/);
    expect(where).toMatch(/onDrop=\{\(location\) => actions\.setForm\(\{ location \}\)\}/);
    expect(where).toMatch(/findHere=\{false\}/);
    expect(screen).toMatch(/void currentPosition\(10_000\)/);
    // Nothing known: the whole world, never one country's city for everybody.
    expect(screen).toMatch(/const WORLD = \{ point: \{ lat: 15, lng: 15 \}, zoom: 2 \};/);
  });
});

/*
 * 2026-12-09 (w6-hub) — THIN DATA: A SHOP WITH NO MAP OR POSITION HERE GOES ON FROM ITS TYPED ADDRESS (offline-first: a sign-up is
 * never held on a map tile). Only where the map cannot be shown or the phone gave no position; the server places it by its address
 * search, never by a hand-set point; its approval waits for its own pin, dropped later from the Shop app.
 */
describe('a shop with no map or position here', () => {
  const nairobi = { country: 'KE', line: 'Moi Avenue 12', area: '', town: 'Nairobi' };
  const thin = (over: Partial<JoinForm> = {}) => form({ country: 'KE', addressFormat: KE, zone: 'Z-A', location: null, noPinHere: true, address: nairobi, ...over });

  it('goes on from its typed address — only a shop or a hub, only with no pin, only where the step found no map or position', () => {
    expect(fromAddressForNow(shop, thin())).toBe(true);
    expect(fromAddressForNow(shop, thin({ location: { lat: -1.28, lng: 36.82 } }))).toBe(false);
    expect(fromAddressForNow(shop, thin({ noPinHere: false }))).toBe(false);
    // 2026-12-09 (w6-hub round 2) — a hub too (a second path carries the first one's protections); nobody else drops a pin to be sent to.
    expect(fromAddressForNow(hub, thin())).toBe(true);
    expect([placedFromAddressMay(shop), placedFromAddressMay(hub), placedFromAddressMay({ id: 'vendor' }), placedFromAddressMay({ id: 'driver' }), placedFromAddressMay({ id: 'fleet' })]).toEqual([true, true, false, false, false]);
    expect(stepBlocker(shop, 'where', thin(), t)).toBeNull();
    // A shop that sees the map and its position still drops its pin.
    expect(stepBlocker(shop, 'where', thin({ noPinHere: false }), t)).toBe(t('home.block.location'));
  });

  it('is held until its address is typed in full, in its country’s own parts', () => {
    expect(stepBlocker(shop, 'where', thin({ address: { ...nairobi, town: '' } }), t)).toBe(t('home.block.addressNoPin'));
    expect(stepBlocker(shop, 'where', thin({ address: { country: 'KE' } as JoinForm['address'] }), t)).toBe(t('home.block.addressNoPin'));
    // The address's parts not known here (the format did not load): nothing to check it by, so it waits.
    expect(stepBlocker(shop, 'where', thin({ addressFormat: null }), t)).toBe(t('home.block.addressNoPin'));
  });

  it('sends its typed address and no pin — the server places it — and its pin and its address where it has both', () => {
    const body = (f: JoinForm) => (signupBody(shop, { ...f, displayName: 'Duka', email: 'a@b.ke', password: 'x'.repeat(10) }, 'm') as { profile: { agent: Record<string, unknown> } }).profile.agent;
    const noPin = body(thin());
    expect(noPin).not.toHaveProperty('location');
    expect(noPin.physicalAddress).toBe('Moi Avenue 12, Nairobi');
    expect(noPin.landmark).toBe('Moi Avenue 12, Nairobi');
    const both = body(thin({ location: { lat: -1.28, lng: 36.82 }, noPinHere: false }));
    expect([both.location, both.physicalAddress, both.landmark]).toEqual([{ lat: -1.28, lng: 36.82 }, 'Moi Avenue 12, Nairobi', 'Pin dropped on the map']);
  });

  it('is said on the step, and set by the step from the map and the phone — never a hand-set point', () => {
    const screen = readFileSync('src/apps/home/screens/JoinScreen.tsx', 'utf8');
    const where = screen.slice(screen.indexOf('function WhereStep('), screen.indexOf('/* ------------------------------------------------------------------ login -- */'));
    expect(where).toMatch(/onCannotShow=\{setNoMap\}/);
    expect(where).toMatch(/const noPinHere = placedFromAddressMay\(role\) && \(noMap \|\| here\.fix === 'off'\);/);
    expect(where).toMatch(/fromAddressForNow\(role, f\) \? \(\s*<Note tone="info" icon="pin" title=\{t\(role\.id === 'mdp' \? 'home\.join\.where\.fromAddressHub' : 'home\.join\.where\.fromAddress'\)\} \/>/);
    // Its address finding no place at the end of the sign-up takes it back to where the address is typed: a shop's or a hub's.
    expect(readFileSync('src/apps/home/useHomeApp.ts', 'utf8')).toMatch(/r\.error\.code === 'NOT_FOUND' && \(r\.error\.params\?\.field === 'physicalAddress' \|\| r\.error\.params\?\.field === 'address'\)/);
  });
});

/*
 * 2026-12-09 (w6-hub round 2) — A HUB WITH NO MAP OR POSITION HERE GOES ON FROM ITS TYPED ADDRESS, as a shop does, under the same
 * hold: the server places it by its address search (never a stand-in point), and its approval waits for its own pin, dropped from
 * the Hub app's settings.
 */
describe('a hub with no map or position here', () => {
  const nairobi = { country: 'KE', line: 'Moi Avenue 12', area: '', town: 'Nairobi' };
  const thin = (over: Partial<JoinForm> = {}) => form({ country: 'KE', addressFormat: KE, zone: 'Z-A', location: null, noPinHere: true, address: nairobi, ...over });
  const body = (f: JoinForm) => (signupBody(hub, { ...f, displayName: 'Ghala', email: 'a@b.ke', password: 'x'.repeat(10) }, 'm') as { profile: { mdp: Record<string, unknown> } }).profile.mdp;

  it('goes on once its address is typed in full, said as a hub’s', () => {
    expect(stepBlocker(hub, 'where', thin(), t)).toBeNull();
    expect(stepBlocker(hub, 'where', thin({ address: { ...nairobi, town: '' } }), t)).toBe(t('home.block.addressNoPinHub'));
    expect(stepBlocker(hub, 'where', thin({ noPinHere: false }), t)).toBe(t('home.block.location'));
  });

  it('sends its typed address and no pin; its pin and its typed address where it has both; the landmark where nothing is typed', () => {
    const noPin = body(thin());
    expect(noPin).not.toHaveProperty('location');
    expect(noPin.address).toBe('Moi Avenue 12, Nairobi');
    const both = body(thin({ location: { lat: -1.28, lng: 36.82 }, noPinHere: false }));
    expect([both.location, both.address]).toEqual([{ lat: -1.28, lng: 36.82 }, 'Moi Avenue 12, Nairobi']);
    const landmark = body(thin({ location: { lat: -1.28, lng: 36.82 }, noPinHere: false, address: { country: 'KE' } as JoinForm['address'], landmark: ' Behind the bus park ' }));
    expect(landmark.address).toBe('Behind the bus park');
  });
});
