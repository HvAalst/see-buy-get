import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n'; // English is the base catalog, so the real `t` yields the English literals
import { setCriminalRecordAsked } from '../../shared/criminalRecordAsked';
import type { AddressFormat } from '../../shared/account/address';
import {
  fixVerdict,
  joinPins,
  EMPTY_JOIN,
  ROLES,
  bodyWords,
  codeLooksValid,
  joiningCountry,
  emptyRunPct,
  isThin,
  km,
  joinSpoken,
  marketShape,
  marketWhere,
  marketWork,
  measuredPct,
  nextStep,
  normalizePhone,
  phoneLooksValid,
  prevStep,
  roleById,
  roleMeta,
  servedPct,
  needsLicence,
  onlyJoinable,
  pickedClasses,
  pickedVehicle,
  SELLER,
  sellerSignupBody,
  firstStep,
  madeAtThePin,
  notBegun,
  readyLine,
  roleFor,
  signupBody,
  stepName,
  stepBlocker,
  vehicleClassFor,
  stepsFor,
  driverSendsPapers,
  fleetSignupBody,
  fleetSignupWords,
  type JoinForm,
  type RoleSpec,
} from './logic';

const role = (id: string): RoleSpec => roleById(id)!;

const filled = (over: Partial<JoinForm> = {}): JoinForm => ({
  ...EMPTY_JOIN,
  phone: '+254700111222',
  code: '123456',
  email: 'me@example.com',
  password: 'hunter22',
  displayName: 'Mama Sarah Shop',
  fullName: 'Sarah Njeri',
  nationalId: 'NID-10417',
  location: { lat: -1.28, lng: 36.82 },
  zone: 'Z-A',
  country: 'KE',
  androidVersion: '13',
  reliablePower: 'yes',
  tradingLicence: 'TL-2026-0042',
  openFrom: '07:30',
  openTo: '19:00',
  recordClear: true,
  // Every sign-up agrees to the terms of use, the data notice and the cookie statement (2026-10-25).
  agreement: { versions: { terms: 1, privacy: 1, cookies: 1 }, country: 'KE' },
  ...over,
});

describe('roles', () => {
  it('every role names an app path and a join kind', () => {
    expect(ROLES.length).toBe(5);
    for (const r of ROLES) {
      expect(r.app).toMatch(/^\/[a-z]+\/$/);
      expect(['signup', 'driver', 'vendor', 'fleet']).toContain(r.kind);
      expect(roleMeta(r, t).promise.length).toBeGreaterThan(0);
    }
    // The roles made with an email and a password (/auth/signup). A driver signs up with a PIN now (drivers/signups).
    expect(ROLES.filter((r) => r.kind === 'signup').map((r) => r.id)).toEqual(['pudo', 'mdp']);
  });
});

describe('phone + code', () => {
  it('accepts real international shapes and rejects junk', () => {
    expect(phoneLooksValid('+254 700 111 222')).toBe(true);
    expect(phoneLooksValid('0712345678')).toBe(true);
    expect(phoneLooksValid('(020) 123-4567')).toBe(true);
    expect(phoneLooksValid('12345')).toBe(false);
    expect(phoneLooksValid('not a phone')).toBe(false);
    expect(normalizePhone('+254 700-111 (222)')).toBe('+254700111222');
  });

  it('the OTP is 6 digits, as the server sends it', () => {
    expect(codeLooksValid('1234')).toBe(false);
    expect(codeLooksValid('12345')).toBe(false);
    expect(codeLooksValid(' 123456 ')).toBe(true);
    expect(codeLooksValid('12')).toBe(false);
    expect(codeLooksValid('12a4')).toBe(false);
  });
});

describe('wizard steps', () => {
  it('a vendor checks its number first (round 40), skips the where step, and still says how it signs in', () => {
    // A store is registered WITH its email and password: a signing secret is never its way in. Its sign-in works only on
    // its own phones and browsers, each confirmed by a code to its number, so the number is checked first.
    expect(stepsFor('vendor')).toEqual(['phone', 'code', 'about', 'login', 'done']);
    expect(nextStep('vendor', 'code')).toBe('about');
    expect(nextStep('vendor', 'about')).toBe('login');
    expect(stepsFor('signup')[0]).toBe('phone');
  });

  it('next/prev stay inside the sequence', () => {
    expect(nextStep('signup', 'phone')).toBe('code');
    expect(prevStep('signup', 'phone')).toBe('phone');
    expect(nextStep('signup', 'done')).toBe('done');
    expect(prevStep('signup', 'login')).toBe('where');
  });
});

/*
 * 2026-12-30 — SELLING IN CHATS (the owner: "make it accessible for social sellers"): the same Store, a second way in. Asked first, and a
 * driver's way with no place and no papers.
 */
describe('a seller in chats', () => {
  it('is a store that is asked how it sells, and no sixth tile', () => {
    expect(ROLES).not.toContain(SELLER);
    expect(ROLES.map((r) => firstStep(r))).toEqual(ROLES.map((r) => (r.id === 'vendor' ? 'how' : 'phone')));
    expect(firstStep(SELLER)).toBe('how');
    expect([roleFor('vendor', 'chat'), roleFor('vendor', 'web'), roleFor('vendor', ''), roleFor('vendor')]).toEqual([SELLER, role('vendor'), role('vendor'), role('vendor')]);
    // How a store sells says nothing of anybody else.
    expect([roleFor('driver', 'chat'), roleFor('astronaut', 'chat')]).toEqual([role('driver'), undefined]);
    expect([...ROLES, SELLER].filter(madeAtThePin).map((r) => r.kind)).toEqual(['driver', 'seller']);
    expect((['how', 'phone', 'code', 'about', 'pin'] as const).map(notBegun)).toEqual([true, true, false, false, false]);
  });

  it('gives a number, its code, a name and a PIN, in that order — never called an online store', () => {
    expect(stepsFor('seller')).toEqual(['phone', 'code', 'about', 'pin', 'done']);
    expect([nextStep('seller', 'code'), nextStep('seller', 'about'), nextStep('seller', 'pin'), prevStep('seller', 'pin'), prevStep('seller', 'about')]).toEqual(['about', 'pin', 'done', 'about', 'code']);
    expect(stepName(SELLER, 'about', t)).toBe(t('home.join.steps.sellerName'));
    expect([roleMeta(SELLER, t).label, roleMeta(SELLER, t).appNoun]).toEqual([t('home.role.seller.label'), roleMeta(role('vendor'), t).appNoun]);
    expect(readyLine(SELLER, t)).toBe(t('home.join.ready.seller'));
    expect(joinSpoken(SELLER, 'how', t)).toBe(t('home.join.spoken.how'));
    expect(joinSpoken(SELLER, 'about', t)).toBe(t('home.join.spoken.sellerName'));
  });

  it('is asked for a name of two letters at least, a PIN nobody guesses and a yes to the texts — and sends no more than that', () => {
    const f = filled({ displayName: '  Hana Shoes ', phone: '+254 712 000 123', country: 'ke', pin: '48261' });
    expect(stepBlocker(SELLER, 'about', { ...f, displayName: ' H ' }, t)).toBe(t('home.block.nameSeller'));
    expect(stepBlocker(SELLER, 'about', { ...f, country: '' }, t)).toBe(t('home.block.country'));
    // Neither an address nor an ID number stands in the way: a web shop is asked for its address here.
    expect(stepBlocker(SELLER, 'about', { ...f, nationalId: '' }, t)).toBeNull();
    expect(stepBlocker(SELLER, 'pin', { ...f, pin: '12345' }, t)).toBe(t('account.pin.guessable'));
    expect(stepBlocker(SELLER, 'pin', { ...f, agreement: null }, t)).toBe(t('agreement.needed'));
    expect(stepBlocker(SELLER, 'pin', f, t)).toBeNull();
    expect(sellerSignupBody(f)).toEqual({ phone: '+254712000123', name: 'Hana Shoes', country: 'KE', agreement: f.agreement });
    expect(sellerSignupBody({ ...f, country: '', agreement: null })).toEqual({ phone: '+254712000123', name: 'Hana Shoes' });
  });
});

describe('stepBlocker', () => {
  it('walks a shop through in order', () => {
    const shop = role('pudo');
    // The country first, then the number — a country we do not reach is said on this first step.
    expect(stepBlocker(shop, 'phone', EMPTY_JOIN, t)).toBe(t('home.block.country'));
    expect(stepBlocker(shop, 'phone', { ...EMPTY_JOIN, country: 'NL' }, t, ['NL'])).toBe(t('home.block.countryNotActive'));
    expect(stepBlocker(shop, 'phone', { ...EMPTY_JOIN, country: 'KE' }, t, ['NL'])).toContain('phone');
    expect(stepBlocker(shop, 'phone', filled(), t)).toBeNull();
    expect(stepBlocker(shop, 'about', { ...filled(), displayName: '' }, t)).toContain('shop');
    expect(stepBlocker(shop, 'about', { ...filled(), fullName: '' }, t)).toContain('full name');
    // The requirements: asked, and a requirement not met said on the step, not refused at the end.
    expect(stepBlocker(shop, 'about', filled(), t)).toBeNull();
    expect(stepBlocker(shop, 'about', { ...filled(), androidVersion: '' }, t)).toBe(t('home.block.android'));
    expect(stepBlocker(shop, 'about', { ...filled(), androidVersion: 'older' }, t)).toBe(t('home.block.androidOld'));
    expect(stepBlocker(shop, 'about', { ...filled(), reliablePower: 'no' }, t)).toBe(t('home.block.powerNo'));
    expect(stepBlocker(shop, 'about', { ...filled(), tradingLicence: ' ' }, t)).toBe(t('home.block.tradingLicence'));
    // 2026-12-15 (E6) — at least 8 hours a day (the sign-up's hours are every day's): 7 hours 59 minutes is not enough, 8 is.
    expect(stepBlocker(shop, 'about', { ...filled(), openFrom: '09:00', openTo: '16:59' }, t)).toBe(t('home.block.hours'));
    expect(stepBlocker(shop, 'about', { ...filled(), openFrom: '09:00', openTo: '17:00' }, t)).toBeNull();
    // 2026-12-15 (E5) — a clean record only where the law of the shop's country asks it of a shop: nowhere by default.
    expect(stepBlocker(shop, 'about', { ...filled(), recordClear: false }, t)).toBeNull();
    setCriminalRecordAsked([{ country: 'KE', who: ['shop'] }]);
    try {
      expect(stepBlocker(shop, 'about', { ...filled(), recordClear: false }, t)).toBe(t('home.block.record'));
      // Another country's law is its own.
      expect(stepBlocker(shop, 'about', { ...filled({ country: 'UG' }), recordClear: false }, t)).toBeNull();
    } finally {
      setCriminalRecordAsked([]);
    }
    // Only a shop is asked: a driver's form is not held to a shop's requirements.
    expect(stepBlocker(role('driver'), 'about', { ...filled(), androidVersion: '', vehicleClass: 'bike', vehiclePlate: 'KMA 1', vehicleEnergy: 'pedal' }, t)).toBeNull();
    // The country comes first on this step: it decides which company contracts them, and it narrows the
    // areas offered below it. A wizard that never asked is how a shop in Addis ended up billed by Nairobi.
    expect(stepBlocker(shop, 'where', { ...filled(), country: '' }, t)).toContain('country');
    expect(stepBlocker(shop, 'where', { ...filled(), location: null }, t)).toContain('map');
    expect(stepBlocker(shop, 'where', filled(), t)).toBeNull();
    // 2026-11-12 — the owner: a courier is asked for a zone, a zip or a postal code — never "area"; a shop as before.
    expect(stepBlocker(shop, 'where', { ...filled(), zone: '' }, t)).toBe(t('home.block.zone'));
    expect(stepBlocker(role('driver'), 'where', { ...filled(), zone: '' }, t)).toBe(t('home.block.zoneDriver'));
    expect(t('home.block.zoneDriver')).toMatch(/zone, zip or postal code/);
    // Eight, for a shop as for everybody: seven is one short.
    expect(stepBlocker(shop, 'login', { ...filled(), password: '1234567' }, t)).toContain('8 characters');
    expect(stepBlocker(shop, 'login', filled(), t)).toBeNull();
    // Where the account is made, nobody goes on without agreeing (2026-10-25).
    expect(stepBlocker(shop, 'login', filled({ agreement: null }), t)).toBe(t('agreement.needed'));
  });

  it('a driver must say what they drive; a hub needs no personal ID', () => {
    expect(stepBlocker(role('driver'), 'about', { ...filled(), licenceClasses: [] }, t)).toContain('what you drive');
    expect(stepBlocker(role('mdp'), 'about', { ...filled(), fullName: '', nationalId: '' }, t)).toBeNull();
  });

  it('a hub in the Netherlands, asked its address and not its area, sends the area its postcode names, and its town (2026-12-31)', () => {
    const body = (f: ReturnType<typeof filled>) => (signupBody(role('mdp'), f, 'x') as { profile: { mdp: Record<string, unknown> } }).profile.mdp;
    const address = { ...filled().address, street: 'Leusderweg', number: '30', postcode: '3817 EF', town: 'Amersfoort' };
    expect(body(filled({ zone: '', address, country: 'NL' } as Partial<JoinForm>))).toMatchObject({ zones: ['3817'], town: 'Amersfoort' });
    // Where the area is asked, it is what they typed.
    expect(body(filled({ zone: ' Westlands ' }))).toMatchObject({ zones: ['Westlands'] });
  });

  it('a hub owner declares a clean record only where the law of the hub’s country asks it of a hub (E5)', () => {
    const hub = role('mdp');
    const body = (f: ReturnType<typeof filled>) => (signupBody(hub, f, 'x') as { profile: { mdp: Record<string, unknown> } }).profile.mdp;
    expect(stepBlocker(hub, 'about', filled({ recordClear: false }), t)).toBeNull();
    expect(body(filled())).not.toHaveProperty('criminalRecordClear');
    // A shop's law is a shop's: a hub is not asked what the law asks of a shop.
    setCriminalRecordAsked([{ country: 'KE', who: ['shop', 'driver'] }]);
    try {
      expect(stepBlocker(hub, 'about', filled({ recordClear: false }), t)).toBeNull();
      setCriminalRecordAsked([{ country: 'KE', who: ['hub'] }]);
      expect(stepBlocker(hub, 'about', filled({ recordClear: false }), t)).toBe(t('home.block.recordHub'));
      expect(stepBlocker(hub, 'about', filled(), t)).toBeNull();
      expect(body(filled())).toMatchObject({ criminalRecordClear: true });
    } finally {
      setCriminalRecordAsked([]);
    }
  });

  /*
   * THE FRONT DOOR USED TO REFUSE EVERY COURIER ABOVE A MOTORCYCLE.
   *
   * It asked what somebody drives and never asked for the licence the network requires to put them behind
   * it, so `drivers.register` answered LICENCE_REQUIRED and the only conclusion available to the person
   * refused was that they had to come in through a fleet — which is exactly what the user reported.
   */
  it('lets a bicycle courier through with no licence paperwork at all; a motorcycle is driven on a licence (2026-10-30)', () => {
    const rider = { ...filled(), licenceClasses: ['bike'], vehicleClass: 'bike', vehiclePlate: 'BCY-1', vehicleEnergy: 'pedal' };
    expect(needsLicence(['bike'])).toBe(false);
    expect(needsLicence(['motorcycle'])).toBe(true);
    expect(stepBlocker(role('driver'), 'about', rider, t)).toBeNull();
  });

  it('has a driver on a motorcycle or larger photograph their ID and licence after the PIN, and sends them with the sign-up', () => {
    // The owner, 2026-10-30: "I didn't see the picture upload of a drivers licence during sign up, now we can't confirm".
    expect(driverSendsPapers('driver', { licenceClasses: ['motorcycle'] })).toBe(true);
    expect(driverSendsPapers('driver', { licenceClasses: ['bike', 'van'] })).toBe(true);
    expect(driverSendsPapers('driver', { licenceClasses: ['bike'] })).toBe(false);
    expect(driverSendsPapers('fleet', { licenceClasses: ['van'] })).toBe(false);
    expect(stepsFor('driver', true)).toEqual(['phone', 'code', 'about', 'where', 'pin', 'papers', 'done']);
    expect(stepsFor('driver')).toEqual(['phone', 'code', 'about', 'where', 'pin', 'done']);
    expect([nextStep('driver', 'pin', true), prevStep('driver', 'papers', true)]).toEqual(['papers', 'pin']);

    const moto = filled({ licenceClasses: ['motorcycle'], vehicleClass: 'motorcycle', vehiclePlate: 'KMC 1', vehicleEnergy: 'petrol', licenceNumber: 'DL-1', licenceExpiresAt: '2031-01-31' });
    expect(stepBlocker(role('driver'), 'papers', moto, t)).toBe(t('home.block.driverPapers'));
    expect(stepBlocker(role('driver'), 'papers', { ...moto, driverPapers: { idCopyRef: 'med_id', licenceCopyRef: '' } }, t)).toBe(t('home.block.driverPapers'));
    const sent = { ...moto, driverPapers: { idCopyRef: 'med_id', licenceCopyRef: 'med_lic' } };
    expect(stepBlocker(role('driver'), 'papers', sent, t)).toBeNull();
    const kycOf = (form: JoinForm) => (signupBody(role('driver'), form, 'x') as { profile: { kyc?: unknown } }).profile.kyc;
    expect(kycOf(sent)).toEqual({ idCopyRef: 'med_id', licenceCopyRef: 'med_lic' });
    // A bicycle rider sends none, whatever the form still holds; and none is sent before both are taken.
    expect(kycOf({ ...sent, licenceClasses: ['bike'], vehicleClass: 'bike' })).toBeUndefined();
    expect(kycOf(moto)).toBeUndefined();
    expect(joinSpoken(role('driver'), 'papers', t)).toBe(t('home.join.spoken.driverPapers'));
  });

  it('asks a van or truck courier for the licence the network will demand anyway', () => {
    expect(needsLicence(['van'])).toBe(true);
    // Mixed: one heavy class among light ones still needs it — the registry is decided by the heaviest.
    expect(needsLicence(['bike', 'van'])).toBe(true);
    const base = { ...filled(), licenceClasses: ['van'], vehicleClass: 'van', vehiclePlate: 'KDD 1', vehicleEnergy: 'diesel' };
    expect(stepBlocker(role('driver'), 'about', base, t)).toContain('licence number');
    expect(stepBlocker(role('driver'), 'about', { ...base, licenceNumber: 'DL-9' }, t)).toContain('runs out');
    // An expiry already past is refused HERE, not after the account is otherwise built.
    expect(stepBlocker(role('driver'), 'about', { ...base, licenceNumber: 'DL-9', licenceExpiresAt: '2020-01-01' }, t)).toContain('already run out');
    expect(stepBlocker(role('driver'), 'about', { ...base, licenceNumber: 'DL-9', licenceExpiresAt: '2099-01-01' }, t)).toBeNull();
  });

  it('will not let a courier join with no vehicle, because this door only makes self-employed ones', () => {
    const base = { ...filled(), licenceClasses: ['bike'], vehicleClass: 'bike' };
    expect(stepBlocker(role('driver'), 'about', { ...base, vehiclePlate: '' }, t)).toContain('number plate');
    // Owning a class you had not ticked is not an error — it is a reason to be cleared for it, so saying
    // so here grants the licence class rather than sending somebody back up the form.
    expect(pickedVehicle({ ...EMPTY_JOIN, licenceClasses: ['bike'], vehicleClass: 'bike' }, 'truck')).toMatchObject({
      licenceClasses: ['bike', 'truck'],
      vehicleClass: 'truck',
    });
    // And a truck is not registrable without its kind.
    const trucker = { ...filled(), licenceClasses: ['truck'], vehicleClass: 'truck', vehiclePlate: 'T-1', vehicleEnergy: 'diesel', licenceNumber: 'DL-9', licenceExpiresAt: '2099-01-01' };
    expect(stepBlocker(role('driver'), 'about', trucker, t)).toContain('kind of truck');
    expect(stepBlocker(role('driver'), 'about', { ...trucker, truckSubtype: 'flatbed' }, t)).toBeNull();
    // 2026-11-03 — and what it runs on: asked, only what fits, and a fuel that no longer fits dropped with the class.
    expect(stepBlocker(role('driver'), 'about', { ...trucker, truckSubtype: 'flatbed', vehicleEnergy: '' }, t)).toBe('Say what the vehicle runs on');
    expect(stepBlocker(role('driver'), 'about', { ...base, vehiclePlate: 'B-1', vehicleEnergy: 'diesel' }, t)).toBe('Say whether the bike is pedalled or electric');
    expect(pickedVehicle({ ...EMPTY_JOIN, licenceClasses: ['bike'], vehicleClass: 'bike', vehicleEnergy: 'pedal' }, 'van')).toMatchObject({ vehicleClass: 'van', vehicleEnergy: '' });
    expect(pickedVehicle({ ...EMPTY_JOIN, licenceClasses: ['bike'], vehicleClass: 'bike', vehicleEnergy: 'electric' }, 'van')).not.toHaveProperty('vehicleEnergy');
  });

  it('DERIVES the vehicle from a single licence class, without waiting for a tap nobody knew to make', () => {
    /*
     * The bug a driver hit the day this shipped. The vehicle was only ever set by tapping a chip, so a
     * courier who accepted the default — or ticked one class and moved on — had no vehicle chosen, and
     * Continue stayed dead with the reason printed at the foot of a long form against a second row of
     * chips that looked like a repeat of the first.
     */
    expect(vehicleClassFor({ licenceClasses: ['van'], vehicleClass: '' })).toBe('van');
    expect(stepBlocker(role('driver'), 'about', { ...filled(), licenceClasses: ['bike'], vehicleClass: '', vehiclePlate: 'B-1', vehicleEnergy: 'pedal' }, t)).toBeNull();
    // With two, there is a real choice and it must be made.
    expect(vehicleClassFor({ licenceClasses: ['van', 'truck'], vehicleClass: '' })).toBe('');
    // An answer already given survives — deriving never overrides somebody's own choice.
    expect(vehicleClassFor({ licenceClasses: ['van', 'truck'], vehicleClass: 'truck' })).toBe('truck');
    // And one that stopped being valid is dropped rather than quietly sent to the server.
    expect(vehicleClassFor({ licenceClasses: ['van'], vehicleClass: 'truck' })).toBe('van');
  });

  it('keeps the vehicle honest about the licence as the classes are tapped', () => {
    // One class to choose from is not a choice worth making somebody make.
    expect(pickedClasses({ ...EMPTY_JOIN, licenceClasses: [] }, 'van')).toMatchObject({ licenceClasses: ['van'], vehicleClass: 'van' });
    // Taking away the class the vehicle named clears the vehicle rather than leaving a pair the server refuses.
    expect(pickedClasses({ ...EMPTY_JOIN, licenceClasses: ['van', 'truck'], vehicleClass: 'truck' }, 'truck')).toMatchObject({ licenceClasses: ['van'], vehicleClass: 'van' });
    // A class that is not the vehicle's is added without disturbing it.
    expect(pickedClasses({ ...EMPTY_JOIN, licenceClasses: ['van', 'bike'], vehicleClass: 'van' }, 'car')).toMatchObject({ vehicleClass: 'van' });
    // A sub-type never survives the truck it described: dropping the truck clears both.
    expect(pickedClasses({ ...EMPTY_JOIN, licenceClasses: ['truck'], vehicleClass: 'truck', truckSubtype: 'tipper' }, 'truck')).toMatchObject({ vehicleClass: '', truckSubtype: '' });
    // But it survives a class being ADDED alongside — the vehicle is still that truck.
    expect(pickedClasses({ ...EMPTY_JOIN, licenceClasses: ['truck'], vehicleClass: 'truck', truckSubtype: 'tipper' }, 'van').truckSubtype).toBeUndefined();
  });

  it('SENDS the licence and the vehicle, which is the half that was missing', () => {
    const body = signupBody(role('driver'), filled({
      licenceClasses: ['van'], licenceNumber: 'DL-9', licenceExpiresAt: '2099-01-01', vehicleClass: 'van', vehiclePlate: ' kdd 1 ', vehicleEnergy: 'diesel',
    }), 'x') as { profile: { driver: Record<string, unknown>; vehicle: Record<string, unknown> } };
    expect(body.profile.driver.licenceNumber).toBe('DL-9');
    expect(body.profile.driver.licenceExpiresAt).toBe('2099-01-01');
    expect(body.profile.vehicle).toEqual({ plate: 'kdd 1', vehicleClass: 'van', energy: 'diesel' });
  });

  it('sends NO licence fields for a rider who needs none — an empty string is not "no licence"', () => {
    const body = signupBody(role('driver'), filled({ licenceClasses: ['bike'], vehicleClass: 'bike', vehiclePlate: 'B-1', vehicleEnergy: 'pedal' }), 'x') as {
      profile: { driver: Record<string, unknown> };
    };
    expect(body.profile.driver.licenceNumber).toBeUndefined();
    expect(body.profile.driver.licenceExpiresAt).toBeUndefined();
    // 2026-11-03 — what the bicycle runs on goes with it.
    expect((body.profile as unknown as { vehicle: { energy?: string } }).vehicle.energy).toBe('pedal');
  });

  /*
   * EVERY COUNTRY IS ON THE LIST, and the three states are the reason it can be.
   *
   * The list used to hold only the countries goods may be taken in — nine of two hundred and forty-three.
   * A driver in the Netherlands could not find their own and concluded the product could only be joined
   * through a fleet, which is the honest reading of a country that is simply absent. Absence teaches
   * nobody anything; a country you can pick and be answered about teaches you exactly where you stand.
   */
  it('refuses a country the network does not reach, at the country step rather than at the end', () => {
    const where = { ...filled(), country: 'NL' };
    // Offered, and refused here — with the reason on screen beside it, not by the server after sign-up.
    expect(stepBlocker(role('pudo'), 'where', where, t, ['NL', 'FR'])).toContain('do not reach that country');
    // A country we DO reach passes, whether or not a company of ours settles money there.
    expect(stepBlocker(role('pudo'), 'where', where, t, ['FR'])).toBeNull();
    // And with nothing said about reach at all, nothing is refused — the caller decides.
    expect(stepBlocker(role('pudo'), 'where', where, t)).toBeNull();
  });

  it('preselects a country only when there is genuinely one to join, not when the list is short', () => {
    const atlas = [
      { country: 'KE', joinable: true },
      { country: 'NL', joinable: false },
      { country: 'FR', joinable: false },
    ];
    expect(onlyJoinable(atlas)).toBe('KE');
    // Two open ones is a real question and must be asked.
    expect(onlyJoinable([...atlas, { country: 'ET', joinable: true }])).toBe('');
    // None open must never silently choose one somebody cannot register in.
    expect(onlyJoinable([{ country: 'NL', joinable: false }])).toBe('');
    // An older payload with no flag at all is treated as joinable — the field is additive.
    expect(onlyJoinable([{ country: 'KE' }])).toBe('KE');
  });

  it('a store needs its name, the country that will invoice it and the address its papers carry', () => {
    // A store never reaches the 'where' step, so its country is asked on this one — and it is not optional:
    // registering where the network has no company is refused, and the form should say so, not the server.
    expect(stepBlocker(role('vendor'), 'about', EMPTY_JOIN, t)).toContain('Name your store');
    expect(stepBlocker(role('vendor'), 'about', { ...EMPTY_JOIN, displayName: 'Nairobi Threads' }, t)).toContain('country');
    // 2026-12-24 — and its address, in its country's own parts: before they are known, and while a part it asks for is empty.
    const store = { ...EMPTY_JOIN, displayName: 'Nairobi Threads', country: 'NL' };
    const addressFormat: AddressFormat = { country: 'NL', fields: [{ key: 'street', required: true }, { key: 'number', required: true }, { key: 'addition', required: false }, { key: 'postcode', required: true }, { key: 'town', required: true }] };
    expect(stepBlocker(role('vendor'), 'about', store, t)).toBe(t('home.block.addressStore'));
    expect(stepBlocker(role('vendor'), 'about', { ...store, addressFormat }, t)).toBe(t('home.block.addressStore'));
    const address = { country: 'NL', street: 'Kerkstraat', number: '12', postcode: '1017 GA' };
    expect(stepBlocker(role('vendor'), 'about', { ...store, addressFormat, address }, t)).toBe(t('home.block.addressStore'));
    expect(stepBlocker(role('vendor'), 'about', { ...store, addressFormat, address: { ...address, town: 'Amsterdam' } }, t)).toBeNull();
    // Where no part is required (a landmark is how it is written there), something is still said.
    const loose: AddressFormat = { country: 'KE', fields: [{ key: 'building', required: false }, { key: 'area', required: false }] };
    expect(stepBlocker(role('vendor'), 'about', { ...store, addressFormat: loose, address: { country: 'KE' } }, t)).toBe(t('home.block.addressStore'));
    expect(stepBlocker(role('vendor'), 'about', { ...store, addressFormat: loose, address: { country: 'KE', building: 'Biashara House' } }, t)).toBeNull();
  });

  it('a store’s account is an email and a password of at least eight characters', () => {
    const store = { ...EMPTY_JOIN, displayName: 'Nairobi Threads', country: 'KE', email: 'orders@threads.example', agreement: { versions: { terms: 1, privacy: 1, cookies: 1 }, country: 'KE' } };
    expect(stepBlocker(role('vendor'), 'login', { ...store, email: 'orders' }, t)).toContain('email');
    // Seven is enough for nobody: the server's floor is eight wherever a password is chosen.
    expect(stepBlocker(role('vendor'), 'login', { ...store, password: '1234567' }, t)).toContain('8 characters');
    expect(stepBlocker(role('vendor'), 'login', { ...store, password: '12345678' }, t)).toBeNull();
  });
});

describe('signupBody', () => {
  it('a shop carries the Golden Record, the pin and workable defaults', () => {
    const body = signupBody(role('pudo'), filled(), 'dev-marker') as {
      role: string;
      phone: string;
      profile: { agent: Record<string, unknown> };
    };
    expect(body.role).toBe('pudo');
    expect(body.phone).toBe('+254700111222');
    const a = body.profile.agent;
    expect(a.shopName).toBe('Mama Sarah Shop');
    expect(a.mobile).toBe('+254700111222'); // the verified number, not a second entry
    expect(a.deviceImei).toBe('dev-marker');
    expect(a.location).toEqual({ lat: -1.28, lng: 36.82 });
    expect(a.shelf).toEqual({ rows: 4, cols: 5 });
    expect(Object.keys(a.openingHours as object)).toHaveLength(7);
    expect((a.openingHours as Record<string, unknown>).sun).toEqual({ open: '07:30', close: '19:00' });
    // The applicant's own answers — never filled in for them.
    // 2026-12-15 (E5) — the declared record only where the law of the shop's country asks it.
    expect(a.requirements).toEqual({ androidVersion: 13, reliablePower: true, tradingLicence: 'TL-2026-0042' });
    setCriminalRecordAsked([{ country: 'KE', who: ['shop'] }]);
    try {
      expect((signupBody(role('pudo'), filled(), 'x') as { profile: { agent: { requirements: unknown } } }).profile.agent.requirements).toMatchObject({ criminalRecordClear: true });
    } finally {
      setCriminalRecordAsked([]);
    }
    expect(a.country).toBe('KE'); // which company contracts this shop — never inferred from the pin
  });

  it('sends the country every role is contracted through, normalised', () => {
    const shop = signupBody(role('pudo'), filled({ country: 'et' }), 'x') as { profile: { agent: { country: string } } };
    expect(shop.profile.agent.country).toBe('ET');

    // A hub stands in one country even when it serves zones across a border.
    const hub = signupBody(role('mdp'), filled({ country: 'et' }), 'x') as { profile: { mdp: { country: string } } };
    // 2026-11-12 — signed up through a hub-list row's invitation: its code goes with the hub's details.
    expect((signupBody(role('mdp'), filled({ country: 'ke', inviteCode: 'K7QW3M' }), 'x') as { profile: { mdp: { inviteCode?: string } } }).profile.mdp.inviteCode).toBe('K7QW3M');
    expect((signupBody(role('mdp'), filled({ country: 'ke' }), 'x') as { profile: { mdp: { inviteCode?: string } } }).profile.mdp.inviteCode).toBeUndefined();
    expect(hub.profile.mdp.country).toBe('ET');

    // An INDEPENDENT courier is contracted by a sister and says which; a fleet-attached one carries no
    // jurisdiction at all by design, and the backend drops this for them.
    const driver = signupBody(role('driver'), filled({ country: 'et' }), 'x') as { profile: { driver: { jurisdiction: string } } };
    expect(driver.profile.driver.jurisdiction).toBe('ET');
  });

  it('2026-12-05 — a number said to be a card or passport from another country is sent as said, by a shop or a driver; else nothing', () => {
    const said = filled({ country: 'nl', foreignDocument: true });
    expect((signupBody(role('pudo'), said, 'x') as { profile: { agent: Record<string, unknown> } }).profile.agent.foreignDocument).toBe(true);
    expect((signupBody(role('driver'), said, 'x') as { profile: { driver: Record<string, unknown> } }).profile.driver.foreignDocument).toBe(true);
    expect((signupBody(role('pudo'), filled(), 'x') as { profile: { agent: Record<string, unknown> } }).profile.agent).not.toHaveProperty('foreignDocument');
    expect((signupBody(role('driver'), filled(), 'x') as { profile: { driver: Record<string, unknown> } }).profile.driver).not.toHaveProperty('foreignDocument');
  });

  it('a driver sends licence classes and a home zone; a hub sends its zone list', () => {
    const d = signupBody(role('driver'), filled({ licenceClasses: ['bike', 'van'] }), 'x') as {
      profile: { driver: Record<string, unknown> };
    };
    expect(d.profile.driver.licenceClasses).toEqual(['bike', 'van']);
    expect(d.profile.driver.homeZone).toBe('Z-A');

    const m = signupBody(role('mdp'), filled(), 'x') as { profile: { mdp: Record<string, unknown> } };
    expect(m.profile.mdp.zones).toEqual(['Z-A']);
    expect(m.profile.mdp.location).toEqual({ lat: -1.28, lng: 36.82 });
  });

  it('a landmark is optional — the pin is the address', () => {
    const body = signupBody(role('pudo'), filled({ landmark: '' }), 'x') as { profile: { agent: { landmark: string } } };
    expect(body.profile.agent.landmark).toContain('Pin');
  });
});

describe('speaking', () => {
  it('every step has a spoken line', () => {
    for (const step of stepsFor('signup')) {
      expect(joinSpoken(role('pudo'), step, t).length).toBeGreaterThan(0);
    }
  });
});

describe('reading the public market (FB3b)', () => {
  const row = (over: Partial<Parameters<typeof marketWork>[0]> & { area?: string; destArea?: string } = {}) => ({
    weightKg: 400,
    bodyDerived: { body: 'flatbed', basis: 'measured' as const },
    ...over,
  });

  it('names the body in words a reader outside the trade would use', () => {
    expect(bodyWords('flatbed', t)).toBe('Open flatbed');
    expect(bodyWords('skeletal', t)).toBe('Container chassis');
    // A body added to the catalogue but not yet to the catalog still renders as something readable.
    expect(bodyWords('quantum_hauler', t)).toBe('quantum hauler');
    expect(bodyWords(undefined, t)).toBe('Truck');
  });

  it('leads a row with the BODY, because that is the question the page answers', () => {
    expect(marketWork(row(), t)).toBe('Open flatbed · 400 kg');
  });

  it('says out loud when a body was guessed from weight alone', () => {
    // An investment thesis built on a derivation nobody measured deserves to know it was a derivation.
    const guessed = marketWork(row({ bodyDerived: { body: 'flatbed', basis: 'weight-only' } }), t);
    expect(guessed).toContain('worked out from the weight alone');
  });

  it('gives the corridor in TOWNS, and degrades rather than inventing one', () => {
    expect(marketWhere({ area: 'Thika', destArea: 'Mombasa' }, t)).toBe('Thika → Mombasa');
    expect(marketWhere({ area: 'Thika' }, t)).toBe('From Thika');
    expect(marketWhere({ destArea: 'Mombasa' }, t)).toBe('To Mombasa');
    expect(marketWhere({}, t)).toBe('Away from any town we know');
  });

  it('counts DISTINCT bodies — the shape of demand, which a list read top to bottom never shows', () => {
    const shape = marketShape([
      { bodyDerived: { body: 'flatbed' } },
      { bodyDerived: { body: 'box' } },
      { bodyDerived: { body: 'flatbed' } },
      { bodyDerived: { body: 'flatbed' } },
    ]);
    expect(shape.total).toBe(4);
    expect(shape.bodies).toEqual([
      { body: 'flatbed', n: 3 },
      { body: 'box', n: 1 },
    ]);
  });

  it('orders equal counts stably, so two reads of one market do not disagree', () => {
    const shape = marketShape([{ bodyDerived: { body: 'tipper' } }, { bodyDerived: { body: 'box' } }]);
    expect(shape.bodies.map((b) => b.body)).toEqual(['box', 'tipper']);
  });

  it('counts a load with no derived body in the total but not against any body', () => {
    // Dropping it from the total would understate the market; inventing a body for it would misstate its shape.
    const shape = marketShape([{ bodyDerived: { body: 'flatbed' } }, {}]);
    expect(shape.total).toBe(2);
    expect(shape.bodies).toEqual([{ body: 'flatbed', n: 1 }]);
  });
});

describe('reading the market series (FB4)', () => {
  const body = (over: Partial<{ offeredLoads: number; offeredKm: number; offeredMeasured: number; movedLoads: number; movedKm: number; deadheadKm: number }> = {}) => ({
    offeredLoads: 10,
    offeredKm: 1000,
    offeredMeasured: 10,
    movedLoads: 8,
    movedKm: 800,
    deadheadKm: 200,
    ...over,
  });

  it('rounds kilometres to something a person can read off a screen and repeat', () => {
    expect(km(48213.7)).toBe((48214).toLocaleString());
    expect(km(0)).toBe('0');
    expect(km(undefined)).toBe('0');
  });

  it('says what share of the work asked for actually moved', () => {
    expect(servedPct(body({ offeredKm: 1000, movedKm: 250 }))).toBe(25);
  });

  it('refuses to compute a share of nothing', () => {
    // 0 km moved out of 0 km offered is not "0% served" — it is no market, and a zero there would invent a
    // shortfall out of an empty row.
    expect(servedPct(body({ offeredKm: 0, movedKm: 0 }))).toBeNull();
    expect(servedPct(body({ offeredKm: 0, movedKm: 40 }))).toBeNull();
  });

  it('marks a handful of loads as too few to read as a market', () => {
    // The rateBand rule applied to bodies: a median of one vehicle is not a market, and a percentage off two
    // loads says less than nothing because it looks like a measurement.
    expect(isThin(body({ offeredLoads: 1, movedLoads: 1 }))).toBe(true);
    expect(isThin(body({ offeredLoads: 3, movedLoads: 2 }))).toBe(false); // 5 is the floor
    expect(isThin(body({ offeredLoads: 10, movedLoads: 8 }))).toBe(false);
  });

  it('reports how much of the series rests on a MEASURED body rather than a guess', () => {
    expect(measuredPct({ offeredLoads: 10 }, [{ offeredMeasured: 5 }, { offeredMeasured: 2 }])).toBe(70);
    expect(measuredPct({ offeredLoads: 4 }, [{ offeredMeasured: 4 }])).toBe(100);
    // No loads, no claim to qualify.
    expect(measuredPct({ offeredLoads: 0 }, [])).toBeNull();
  });

  it('reports the empty-run share out of every kilometre TURNED, not just the loaded ones', () => {
    // 800 loaded + 200 empty = 1000 turned, of which a fifth was empty.
    expect(emptyRunPct({ movedKm: 800, deadheadKm: 200 })).toBe(20);
    expect(emptyRunPct({ movedKm: 0, deadheadKm: 0 })).toBeNull();
    // All deadhead and nothing delivered is a real, and damning, 100%.
    expect(emptyRunPct({ movedKm: 0, deadheadKm: 120 })).toBe(100);
  });
});

/* The user, 2026-10-23: "the fleet app register is impossible. It gives a help page while it should give a clear sign up
   form that can be checked by sbg staff." A fleet joins here now, like everybody else. */
describe('a fleet signs itself up', () => {
  const fleet = (over: Partial<JoinForm> = {}): JoinForm =>
    filled({
      pin: '48261',
      displayName: 'Kilima Logistics Ltd',
      fullName: 'Wanjiru Kilima',
      nationalId: 'ID-77041',
      businessRegistrationNo: 'BR-1',
      operatorLicence: 'TOL-1',
      taxId: 'P051',
      contactEmail: 'office@kilima.example',
      zone: '',
      landmark: 'Enterprise Road',
      papers: { businessRegCertRef: 'm1', operatorLicenceRef: 'm2', ownerIdRef: 'm3', proofOfAddressRef: 'm4' },
      ...over,
    });

  it('is a form like the others: the code, a PIN, the company, the depot, the papers — and no email-and-password step', () => {
    expect(role('fleet').kind).toBe('fleet');
    expect(stepsFor('fleet')).toEqual(['phone', 'code', 'pin', 'about', 'where', 'papers', 'done']);
    expect(nextStep('fleet', 'code')).toBe('pin');
  });

  it('says the next thing to type, in the order the form asks it', () => {
    const r = role('fleet');
    expect(stepBlocker(r, 'pin', fleet({ pin: '482' }), t)).toBe(t('home.block.pin'));
    expect(stepBlocker(r, 'pin', fleet(), t)).toBeNull();
    expect(stepBlocker(r, 'pin', fleet({ agreement: null }), t)).toBe(t('agreement.needed'));
    expect(stepBlocker(r, 'about', fleet({ displayName: '' }), t)).toBe(t('home.block.nameFleet'));
    expect(stepBlocker(r, 'about', fleet({ operatorLicence: ' ' }), t)).toBe(t('home.block.operatorLicence'));
    expect(stepBlocker(r, 'about', fleet({ contactEmail: 'office' }), t)).toBe(t('home.block.contactEmail'));
    expect(stepBlocker(r, 'about', fleet(), t)).toBeNull();
    // A depot is a pin and a country; the network's delivery areas are a shop's question, not a fleet's.
    expect(stepBlocker(r, 'where', fleet(), t)).toBeNull();
    expect(stepBlocker(r, 'where', fleet({ location: null }), t)).toBe(t('home.block.location'));
    expect(stepBlocker(r, 'papers', fleet({ papers: { ...fleet().papers, ownerIdRef: '' } }), t)).toBe(t('home.block.papers'));
    expect(stepBlocker(r, 'papers', fleet(), t)).toBeNull();
  });

  it('sends what a member of staff would have typed into the console, and the four papers', () => {
    const here = { versions: { terms: 1, privacy: 1, cookies: 1, 'terms@KE': 1 }, country: 'KE' };
    expect(fleetSignupBody(fleet({ phone: '+254 700 111 222', country: 'ke', tradingName: '', agreementHere: here }))).toEqual({
      phone: '+254700111222',
      companyName: 'Kilima Logistics Ltd',
      jurisdiction: 'KE',
      contactEmail: 'office@kilima.example',
      ownerFullName: 'Wanjiru Kilima',
      ownerNationalId: 'ID-77041',
      depotAddress: 'Enterprise Road',
      location: { lat: -1.28, lng: 36.82 },
      requirements: { businessRegistrationNo: 'BR-1', transportOperatorLicence: 'TOL-1', taxId: 'P051' },
      papers: { businessRegCertRef: 'm1', operatorLicenceRef: 'm2', ownerIdRef: 'm3', proofOfAddressRef: 'm4' },
      // What the fleet's country asked that the person's agreement at the PIN did not cover: Kenya's own, here.
      agreement: here,
    });
    // Covered by what they agreed to already: nothing is sent, and nothing is asked.
    expect(fleetSignupBody(fleet({ agreementHere: 'covered' }))).not.toHaveProperty('agreement');
    expect(fleetSignupBody(fleet({ agreementHere: null }))).not.toHaveProperty('agreement');
    // 2026-12-05 — the owner's number said to be a card or passport from another country (never a BSN): sent as said.
    expect(fleetSignupBody(fleet({ foreignDocument: true }))).toMatchObject({ ownerForeignDocument: true });
    expect(fleetSignupBody(fleet())).not.toHaveProperty('ownerForeignDocument');
  });

  it('says where a sign-up stands in words, and a sent-back one says so', () => {
    expect(fleetSignupWords('DRAFT', true)).toBe('home.fleet.status.refused');
    expect(fleetSignupWords('KYC_PENDING', false)).toBe('home.fleet.status.pending');
    expect(fleetSignupWords('ACTIVE', false)).toBe('home.fleet.status.active');
  });
});

/* The user, 2026-10-23: drivers choose their PIN in the sign-up — the Driver app opens with the phone and a PIN, and the
   email and password this form used to ask for were never asked for again. */
describe('a driver signs up with their PIN', () => {
  it('says how they sign in last, with a PIN, and has no email-and-password step', () => {
    expect(role('driver').kind).toBe('driver');
    expect(stepsFor('driver')).toEqual(['phone', 'code', 'about', 'where', 'pin', 'done']);
    expect(stepsFor('driver')).not.toContain('login');
    expect(nextStep('driver', 'where')).toBe('pin');
    expect(stepBlocker(role('driver'), 'pin', filled({ pin: '1234' }), t)).toBe(t('home.block.pin'));
    expect(stepBlocker(role('driver'), 'pin', filled({ pin: '48261' }), t)).toBeNull();
    expect(stepBlocker(role('driver'), 'pin', filled({ pin: '48261', agreement: null }), t)).toBe(t('agreement.needed'));
  });

  it('still sends the profile the driver door has always taken', () => {
    const body = signupBody(role('driver'), filled({ licenceClasses: ['bike'], vehicleClass: 'bike', vehiclePlate: 'BK 1', vehicleEnergy: 'pedal' }), 'm') as { profile: { driver: { licenceClasses: string[] }; vehicle: { plate: string } } };
    expect(body.profile.driver.licenceClasses).toEqual(['bike']);
    expect(body.profile.vehicle.plate).toBe('BK 1');
  });
});

describe('the vehicle a courier never tapped', () => {
  it('is sent as the class the step worked out, not as an empty one the server refuses', () => {
    const body = signupBody(role('driver'), filled({ licenceClasses: ['bike'], vehicleClass: '', vehiclePlate: 'BK 2', vehicleEnergy: 'pedal' }), 'm') as { profile: { vehicle: { vehicleClass: string } } };
    expect(body.profile.vehicle.vehicleClass).toBe('bike');
  });
});

describe('the country somebody signs up in, for their map', () => {
  it('is the one chosen, else the phone’s — a Dutch number is not shown Nairobi', () => {
    expect(joiningCountry({ phone: '+31653000000' })).toBe('NL');
    expect(joiningCountry({ phone: '+254712000000' })).toBe('KE');
    expect(joiningCountry({ country: 'ug', phone: '+31653000000' })).toBe('UG');
    expect(joiningCountry({ phone: '0712000000' })).toBe('');
    expect(joiningCountry({})).toBe('');
  });
});

describe('the sign-up map starts where the phone is (the owner, 2026-11-12: "it should be geo aware")', () => {
  it('takes a position in the country being joined, or where no country keeps zones; never one in another country', () => {
    expect(fixVerdict({ country: 'NL' }, 'NL')).toBe('here');
    expect(fixVerdict({ country: 'nl' }, 'NL')).toBe('here');
    expect(fixVerdict({}, 'NL')).toBe('here');
    expect(fixVerdict(null, 'KE')).toBe('here');
    expect(fixVerdict({ country: 'NL' }, 'KE')).toBe('elsewhere');
    expect(fixVerdict({ country: 'NL' }, '')).toBe('here');
  });
  it('shows the joined country’s shops only — one with no country said is the network’s home’s', () => {
    const points = [
      { did: 'a', location: { lat: 52.37, lng: 4.9 }, country: 'NL' },
      { did: 'b', location: { lat: -1.28, lng: 36.82 } },
      { did: 'c', location: { lat: -1.3, lng: 36.8 }, country: 'KE' },
      { did: 'd', country: 'NL' },
    ];
    expect(joinPins(points, 'NL', 'KE').map((p) => p.did)).toEqual(['a']);
    expect(joinPins(points, 'KE', 'KE').map((p) => p.did)).toEqual(['b', 'c']);
    expect(joinPins(points, '', 'KE').map((p) => p.did)).toEqual(['a', 'b', 'c']);
  });
});
