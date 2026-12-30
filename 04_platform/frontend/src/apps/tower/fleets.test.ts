import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { EMPTY_FLEET_FORM, FLEET_PAPERS, fleetBody, fleetCountries, fleetFormBlocker, fleetStep, fleetSystemWords, fleetsInOrder, fleetsWaitingOnMe, joiningWaiting, papersOf, type FleetForm, type FleetSetupRow } from './fleets';

const papers = (enteredByMe: boolean) => ({ businessRegCertRef: 'med_reg', operatorLicenceRef: 'med_lic', ownerIdRef: 'med_id', proofOfAddressRef: 'med_addr', submittedAt: '2026-10-11T10:00:00.000Z', enteredBy: 'Amina Otieno', enteredByMe });
const row = (over: Partial<FleetSetupRow>): FleetSetupRow => ({
  did: 'did:glos:fleet',
  companyName: 'Kilima Logistics',
  status: 'DRAFT',
  contactPhone: '+254711000201',
  requirements: { businessRegistrationNo: 'BR-1', transportOperatorLicence: 'TOL-1', taxId: 'TAX-1' },
  createdAt: '2026-10-11T09:00:00.000Z',
  ...over,
});

describe('fleetStep — what is next for a fleet, and whose it is', () => {
  it('a fleet just registered needs its papers put on record', () => {
    expect(fleetStep(row({ status: 'DRAFT' }))).toBe('papers');
    // Sent back: the same step again, whatever is left of the last attempt.
    expect(fleetStep(row({ status: 'DRAFT', refused: { reason: 'The licence is last year’s', at: 'x' } }))).toBe('papers');
  });
  it('papers on record wait for a member of staff OTHER than the one who put them there', () => {
    expect(fleetStep(row({ status: 'KYC_PENDING', papers: papers(false) }))).toBe('approve');
    expect(fleetStep(row({ status: 'KYC_PENDING', papers: papers(true) }))).toBe('colleague');
  });
  it('an approved fleet needs its bond recorded, and only then is it active', () => {
    expect(fleetStep(row({ status: 'APPROVED', papers: papers(true) }))).toBe('bond');
    expect(fleetStep(row({ status: 'ACTIVE', papers: papers(true), loginCode: 'FM-ABC123' }))).toBe('active');
    expect(fleetStep(row({ status: 'SUSPENDED' }))).toBe('suspended');
  });
  // 2026-12-07 — W5: a stop by staff leaves the fleet ACTIVE (its office signs in, what is under way is finished) and is its own
  // step, never the closed account's; nothing waits on this reader for it.
  it('a fleet stopped by staff is still active, and stopped — not closed, and not waiting on anybody', () => {
    const stopped = row({ status: 'ACTIVE', papers: papers(false), loginCode: 'FM-ABC123', stopped: { reason: 'Two parcels missing', at: '2026-12-07T08:00:00.000Z', by: 'Brian Mwangi' } });
    expect(fleetStep(stopped)).toBe('stopped');
    expect(fleetsWaitingOnMe([stopped])).toBe(0);
    // A closed account is closed, whatever a stop said before it.
    expect(fleetStep(row({ status: 'SUSPENDED', stopped: { reason: 'x', at: 'y' } }))).toBe('suspended');
  });
});

describe('papersOf — the pictures on record, in the order they were asked for', () => {
  it('lists all four, and none before there are any', () => {
    expect(papersOf(row({ papers: papers(false) }))).toEqual(['med_reg', 'med_lic', 'med_id', 'med_addr']);
    expect(papersOf(row({}))).toEqual([]);
    expect(FLEET_PAPERS.map(([, kind]) => kind)).toEqual(['kyc_registration', 'kyc_licence', 'kyc_id', 'kyc_address']);
  });
});

describe('fleetsInOrder — what waits on this reader first, and an invited fleet before the others', () => {
  it('invited and waiting, then waiting the longest, then the rest as it came', () => {
    const sent = (at: string, enteredByMe = false) => ({ ...papers(enteredByMe), submittedAt: at });
    const rows = [
      row({ did: 'active', status: 'ACTIVE' }),
      row({ did: 'late', status: 'KYC_PENDING', papers: sent('2026-12-20T10:00:00.000Z') }),
      row({ did: 'early', status: 'KYC_PENDING', papers: sent('2026-12-10T10:00:00.000Z') }),
      row({ did: 'invited', status: 'KYC_PENDING', papers: sent('2026-12-28T10:00:00.000Z'), invitedBy: ['Kilimani Tiles'] }),
      // Invited, and not this reader's to move: its papers are still to come, or a colleague looks at them.
      row({ did: 'theirs', status: 'DRAFT', signedUpAt: '2026-12-28T09:00:00.000Z', invitedBy: ['Kilimani Tiles'] }),
      row({ did: 'mine', status: 'KYC_PENDING', papers: sent('2026-12-01T10:00:00.000Z', true) }),
    ];
    expect(fleetsInOrder(rows).map((r) => r.did)).toEqual(['invited', 'early', 'late', 'active', 'theirs', 'mine']);
    // The list as it was read stays as it was.
    expect(rows[0].did).toBe('active');
  });
});

describe('fleetsWaitingOnMe — only what this reader can move', () => {
  it('counts papers to enter, a colleague’s to look at and a bond to record; not one’s own entry, nor a fleet that is through', () => {
    const rows = [
      row({ did: 'a', status: 'DRAFT' }),
      row({ did: 'b', status: 'KYC_PENDING', papers: papers(false) }),
      row({ did: 'c', status: 'KYC_PENDING', papers: papers(true) }),
      row({ did: 'd', status: 'APPROVED' }),
      row({ did: 'e', status: 'ACTIVE' }),
      row({ did: 'f', status: 'SUSPENDED' }),
    ];
    expect(fleetsWaitingOnMe(rows)).toBe(3);
    expect(fleetsWaitingOnMe([])).toBe(0);
  });
  it('is not a zero before it has been read', () => {
    expect(fleetsWaitingOnMe(null)).toBeNull();
  });
  // The user, 2026-10-23: a fleet signs itself up. Sent back, it sends its own papers again: it waits on the fleet.
  it('a fleet that signed itself up and was sent back waits on the fleet, not on us; its papers wait on any one of us', () => {
    const theirs = row({ did: 'g', status: 'DRAFT', signedUpAt: '2026-10-23T09:00:00Z' });
    expect(fleetStep(theirs)).toBe('theirs');
    expect(fleetStep(row({ did: 'h', status: 'KYC_PENDING', signedUpAt: '2026-10-23T09:00:00Z', papers: papers(false) }))).toBe('approve');
    expect(fleetsWaitingOnMe([theirs, row({ did: 'h', status: 'KYC_PENDING', signedUpAt: '2026-10-23T09:00:00Z', papers: papers(false) })])).toBe(1);
  });
});

describe('the form a fleet is registered with', () => {
  const full: FleetForm = { companyName: ' Kilima Logistics ', jurisdiction: 'ke', contactPhone: '+254 711 000 201', ownerFullName: 'Kilima Owner', ownerNationalId: 'ID-1', depotAddress: 'Enterprise Road', businessRegistrationNo: 'BR-1', transportOperatorLicence: 'TOL-1', taxId: 'TAX-1' };
  it('names the first thing still missing, in the order the form is laid out', () => {
    expect(fleetFormBlocker(EMPTY_FLEET_FORM)).toBe('companyName');
    expect(fleetFormBlocker({ ...full, depotAddress: '  ' })).toBe('depotAddress');
    expect(fleetFormBlocker({ ...full, jurisdiction: '' })).toBe('jurisdiction');
    expect(fleetFormBlocker({ ...full, taxId: '' })).toBe('taxId');
    expect(fleetFormBlocker(full)).toBeNull();
  });
  it('sends what was typed, tidied: no stray spaces, the country in capitals, the phone as one number', () => {
    expect(fleetBody(full)).toEqual({
      companyName: 'Kilima Logistics',
      jurisdiction: 'KE',
      contactPhone: '+254711000201',
      ownerFullName: 'Kilima Owner',
      ownerNationalId: 'ID-1',
      depotAddress: 'Enterprise Road',
      requirements: { businessRegistrationNo: 'BR-1', transportOperatorLicence: 'TOL-1', taxId: 'TAX-1' },
    });
  });
  it('2026-12-05 — says the owner’s number is a card or passport from another country only once staff ticked it', () => {
    expect(fleetBody(full, { ownerForeignDocument: true })).toMatchObject({ ownerNationalId: 'ID-1', ownerForeignDocument: true });
    expect(fleetBody(full, { ownerForeignDocument: false })).not.toHaveProperty('ownerForeignDocument');
    expect(fleetBody(full)).not.toHaveProperty('ownerForeignDocument');
  });
});

describe('fleetSystemWords — a fleet’s own system, counted for staff', () => {
  it('says it is not set up, or what became of its messages, and whether it sends where its vehicles are', () => {
    expect(fleetSystemWords({ hasAddress: false, delivered: 0, waiting: 0, givenUp: 0, positions: false }, t)).toBe('No system of its own set up.');
    expect(fleetSystemWords({ hasAddress: true, delivered: 40, waiting: 2, givenUp: 1, positions: false }, t)).toBe('Its system: 40 arrived · 2 waiting · 1 given up.');
    expect(fleetSystemWords({ hasAddress: true, delivered: 40, waiting: 0, givenUp: 0, positions: true }, t)).toBe('Its system: 40 arrived · 0 waiting · 0 given up. Sends where its vehicles are.');
    // Round 12 — its keys, when it holds any that work; a fleet with keys and no address still shows them.
    expect(fleetSystemWords({ hasAddress: false, delivered: 0, waiting: 0, givenUp: 0, positions: false, keys: { live: 1, test: 2 } }, t)).toBe('No system of its own set up. Keys: 1 live, 2 test.');
    expect(fleetSystemWords({ hasAddress: true, delivered: 3, waiting: 0, givenUp: 0, positions: false, keys: { live: 0, test: 0 } }, t)).toBe('Its system: 3 arrived · 0 waiting · 0 given up.');
  });
});

describe('fleetCountries — a fleet is registered where the network is switched on', () => {
  it('offers the countries that are on, and none that are only watched', () => {
    const catalogue = [
      { code: 'KE', name: 'Kenya', level: 'established' },
      { code: 'UG', name: 'Uganda', level: 'matched' },
      { code: 'LV', name: 'Latvia', level: 'observed' },
    ];
    expect(fleetCountries(catalogue)).toEqual([
      { code: 'KE', name: 'Kenya' },
      { code: 'UG', name: 'Uganda' },
    ]);
    expect(fleetCountries(null)).toEqual([]);
  });
});

describe('joiningWaiting — the number beside the screen', () => {
  const fleet = (status: FleetSetupRow['status'], enteredByMe = false): FleetSetupRow => ({
    did: 'did:glos:fleet:' + status + enteredByMe,
    companyName: 'A fleet',
    status,
    contactPhone: '+254700000000',
    requirements: { businessRegistrationNo: 'BR', transportOperatorLicence: 'TOL', taxId: 'TAX' },
    createdAt: '2026-10-11T08:00:00.000Z',
    ...(status === 'DRAFT' ? {} : { papers: { businessRegCertRef: 'a', operatorLicenceRef: 'b', ownerIdRef: 'c', proofOfAddressRef: 'd', submittedAt: '2026-10-11T09:00:00.000Z', enteredByMe } }),
  });
  it('counts shops, drivers, hubs and the fleets this reader can move — and not the fleet waiting on a colleague', () => {
    expect(joiningWaiting([{}, {}], [{}], [fleet('KYC_PENDING'), fleet('KYC_PENDING', true), fleet('ACTIVE')], [{}])).toBe(5);
  });
  it('a hub alone is counted, and nothing read is not a zero', () => {
    expect(joiningWaiting(null, null, null, [{}])).toBe(1);
    expect(joiningWaiting(null, null, null, null)).toBeNull();
  });
  it('a rider’s ID photo waiting to be seen is counted too (round 39)', () => {
    expect(joiningWaiting(null, null, null, null, [{}, {}])).toBe(2);
    expect(joiningWaiting([{}], null, null, null, [{}])).toBe(2);
    expect(joiningWaiting(null, null, null, null, null)).toBeNull();
  });
  it('a badge photo waiting to be compared with the driver’s ID is counted too (2026-12-05)', () => {
    expect(joiningWaiting(null, null, null, null, null, [{}, {}, {}])).toBe(3);
    expect(joiningWaiting([{}], null, null, null, [{}], [{}])).toBe(3);
    expect(joiningWaiting(null, null, null, null, null, null)).toBeNull();
  });
  it('a badge photo a driver said is not them is counted too, until one of us takes it off or puts it back (2026-12-05)', () => {
    expect(joiningWaiting(null, null, null, null, null, null, [{}, {}])).toBe(2);
    expect(joiningWaiting(null, null, null, null, null, [{}], [{}])).toBe(2);
    expect(joiningWaiting([{}], null, null, null, null, [], [{}])).toBe(2);
    expect(joiningWaiting(null, null, null, null, null, null, null)).toBeNull();
  });
  it('a driver whose ID numbers typed at counters were not theirs is counted too, until one of us has looked into it (2026-12-06)', () => {
    expect(joiningWaiting(null, null, null, null, null, null, null, [{}, {}])).toBe(2);
    expect(joiningWaiting(null, null, null, null, null, null, [{}], [{}])).toBe(2);
    expect(joiningWaiting([{}], null, null, null, null, [], [], [{}])).toBe(2);
    expect(joiningWaiting(null, null, null, null, null, null, null, [])).toBe(0);
    expect(joiningWaiting(null, null, null, null, null, null, null, null)).toBeNull();
  });
  it('a shop or hub where the ID numbers typed were not the driver’s for five or more drivers in a day is counted too, until one of us has looked into it (2026-12-06)', () => {
    expect(joiningWaiting(null, null, null, null, null, null, null, null, [{}, {}])).toBe(2);
    expect(joiningWaiting(null, null, null, null, null, null, null, [{}], [{}])).toBe(2);
    expect(joiningWaiting([{}], null, null, null, null, [], [], [], [{}])).toBe(2);
    expect(joiningWaiting(null, null, null, null, null, null, null, null, [])).toBe(0);
    expect(joiningWaiting(null, null, null, null, null, null, null, null, null)).toBeNull();
  });
  it('an approved shop or hub that changed its address is counted too, until one of us has looked at it (2026-12-10)', () => {
    expect(joiningWaiting(null, null, null, null, null, null, null, null, null, [{}, {}])).toBe(2);
    expect(joiningWaiting([{}], null, null, [{}], null, null, null, null, null, [{}])).toBe(3);
    expect(joiningWaiting(null, null, null, null, null, null, null, null, null, [])).toBe(0);
    expect(joiningWaiting(null, null, null, null, null, null, null, null, null, null)).toBeNull();
  });
  it('the ID photo of somebody who sells in a chat is counted too, until one of us has looked at it (2026-12-30)', () => {
    const nobody = [null, null, null, null, null, null, null, null, null, null, null] as const;
    expect(joiningWaiting(...nobody, [{}, {}])).toBe(2);
    expect(joiningWaiting([{}], null, null, null, [{}], null, null, null, null, null, [{}], [{}])).toBe(4);
    expect(joiningWaiting(...nobody, [])).toBe(0);
    expect(joiningWaiting(...nobody, null)).toBeNull();
  });
  it('a fleet alone is enough to be counted: the screen held nothing but shops once', () => {
    expect(joiningWaiting([], [], [fleet('DRAFT')], [])).toBe(1);
    expect(joiningWaiting([], [], [fleet('APPROVED')], [])).toBe(1);
  });
  it('is unknown only while nothing has been read, and counts what HAS been read meanwhile', () => {
    expect(joiningWaiting(null, null, null, null)).toBeNull();
    expect(joiningWaiting(null, null, [fleet('DRAFT')], null)).toBe(1);
    expect(joiningWaiting([], null, null, null)).toBe(0);
  });
});
