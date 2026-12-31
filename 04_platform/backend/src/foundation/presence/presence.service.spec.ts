import { Test } from '@nestjs/testing';
import { PresenceService } from './presence.service';
import { testerCodeMatches } from './tester-code';
import { LEVEL_DEFAULTS, PRESENCE_CAPABILITIES, PRESENCE_LEVELS } from './presence.types';
import { EntityService } from '../entity/entity.service';
import { DidService } from '../did/did.service';
import { LedgerService } from '../ledger/ledger.service';
import { LEDGER_ADAPTER } from '../ledger/ledger.types';
import { InMemoryLedgerAdapter } from '../ledger/in-memory-ledger.adapter';
import { EventBus } from '../events/event-bus.service';
import { said } from '../../modules/pudo/notice-words/say';

/**
 * HOW ESTABLISHED WE ARE, COUNTRY BY COUNTRY.
 *
 * Everything here guards one idea: the network can match, carry and PROVE in a country where it cannot
 * spend a shilling, and the difference must be impossible to blur. The failures worth writing tests
 * against are all the same failure wearing different clothes — a country quietly inheriting permissions
 * it was never granted:
 *
 *   - an unknown country falling back to the home sister's capabilities;
 *   - "established" being claimed by setting a flag, with no company behind it;
 *   - a cover limit surviving into a country where no provision can pay it;
 *   - goods taken in under nobody's promise at all.
 */
describe('presence', () => {
  let presence: PresenceService;
  let entities: EntityService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [PresenceService, EntityService, DidService, LedgerService, EventBus, { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter }],
    }).compile();
    entities = moduleRef.get(EntityService);
    entities.seed();
    presence = moduleRef.get(PresenceService);
  });

  describe('a country nobody recorded', () => {
    it('is OBSERVED, and may do nothing at all', () => {
      const zm = presence.resolve('ZM');
      expect(zm.level).toBe('observed');
      expect(zm.recorded).toBe(false);
      expect(Object.values(zm.capabilities).every((v) => v === false)).toBe(true);
    });

    it('never inherits the home sister, however the question is asked', () => {
      // The whole design in one assertion. A default that happens to be generous is how a shop in a
      // country we have never heard of ends up taking money on our behalf.
      expect(presence.resolve(undefined).level).toBe('observed');
      expect(presence.resolve('').capabilities.merchantOfRecord).toBe(false);
      expect(presence.can('XX', 'takeIn')).toBe(false);
    });
  });

  describe('a country with a sister', () => {
    it('is ESTABLISHED without anybody saying so', () => {
      // Derived, not declared: the company existing IS the fact. Kenya has a sister in the seed.
      const ke = presence.resolve('KE');
      expect(ke.level).toBe('established');
      expect(ke.hasEntity).toBe(true);
      expect(ke.capabilities.merchantOfRecord).toBe(true);
      expect(ke.capabilities.claims).toBe(true);
    });

    it('is found whatever case the country arrives in', () => {
      expect(presence.resolve('ke').level).toBe('established');
    });
  });

  describe('setting a standing', () => {
    it('refuses ESTABLISHED where no company transacts', () => {
      // This flag must never be the thing that creates a Merchant of Record, a float and a claims
      // provision out of nothing.
      expect(() => presence.set({ jurisdiction: 'ZM', level: 'established', by: 'A. Mwangi' })).toThrow(/cannot be established/i);
    });

    it('records who decided it and why', () => {
      const zm = presence.set({ jurisdiction: 'ZM', level: 'matched', note: 'Carrier-led entry, no company yet', by: 'A. Mwangi' });
      expect(zm.level).toBe('matched');
      expect(zm.setBy).toBe('A. Mwangi');
      expect(zm.note).toBe('Carrier-led entry, no company yet');
      expect(zm.setAt).toBeTruthy();
    });

    it('grants MATCHED the custody rails and not one capability that touches money', () => {
      const zm = presence.set({ jurisdiction: 'ZM', level: 'matched' });
      expect(zm.capabilities.takeIn).toBe(true);
      expect(zm.capabilities.merchantOfRecord).toBe(false);
      expect(zm.capabilities.holdFloat).toBe(false);
      expect(zm.capabilities.cashOnDelivery).toBe(false);
      expect(zm.capabilities.claims).toBe(false);
      expect(zm.capabilities.payouts).toBe(false);
    });

    it('lets one capability move on its own, up or down', () => {
      // They arrive on different days: a country can pay local suppliers long before it collects tax,
      // and a country with a company can still be barred from holding float.
      const zm = presence.set({ jurisdiction: 'ZM', level: 'matched', overrides: { payouts: true } });
      expect(zm.capabilities.payouts).toBe(true);
      expect(zm.capabilities.merchantOfRecord).toBe(false);

      const ke = presence.set({ jurisdiction: 'KE', level: 'established', overrides: { holdFloat: false } });
      expect(ke.capabilities.holdFloat).toBe(false);
      expect(ke.capabilities.merchantOfRecord).toBe(true);
    });

    it('refuses an override for a capability that does not exist', () => {
      // A silent no-op on a permission is how somebody believes they granted something they did not.
      expect(() => presence.set({ jurisdiction: 'ZM', level: 'matched', overrides: { flying: true } as never })).toThrow(/unknown capability/i);
    });

    it('keeps only the exceptions, so a later level change still moves everything else', () => {
      presence.set({ jurisdiction: 'ZM', level: 'matched', overrides: { payouts: true } });
      // (Partnered now needs a real partner company — CA7 — so the level change here is a lowering.)
      const moved = presence.set({ jurisdiction: 'ZM', level: 'observed' });
      expect(moved.capabilities.payouts).toBe(false); // the override was not carried forward silently
    });
  });

  describe('who answers for goods taken in', () => {
    it('says OURS where a sister is on the hook', () => {
      expect(presence.takeInPromise('KE')).toBe('ours');
    });

    it('says NONE where goods may not be taken in at all', () => {
      expect(presence.takeInPromise('ZM')).toBe('none'); // unrecorded → observed
    });

    it('says THEIRS where goods may move but no sister can answer', () => {
      presence.set({ jurisdiction: 'ZM', level: 'matched' });
      expect(presence.takeInPromise('ZM')).toBe('theirs');
    });

    it('2026-12-26 — a partner’s country while the partner is on hold: nothing new is taken in, said as a hold; what is under way goes on, and its level stands', () => {
      const partner = entities.createCompany({ kind: 'partner', jurisdiction: 'UG', name: 'Kampala Courier Ltd' }, 'Amina');
      entities.activate(partner.entityId, 'Brian');
      presence.set({ jurisdiction: 'UG', level: 'partnered' });
      expect(presence.takeInPromise('UG')).toBe('theirs');
      const before = presence.resolve('UG');

      entities.setHold(partner.entityId, { reason: 'Its cash was not handed over' }, { name: 'Amina', byStaff: true });
      expect(presence.takeInPromise('UG')).toBe('none');
      expect(presence.takeInPromise('UG', 'KE')).toBe('none'); // nor under the promise of whoever pays abroad: the partner does the work
      expect(() => presence.requireTakeIn('UG', false)).toThrow(expect.objectContaining({ code: 'FORBIDDEN', params: { reason: 'on_hold' } }));
      expect(() => presence.requireTakeIn('UG', true)).not.toThrow();
      const held = presence.resolve('UG');
      expect(held.heldSince).toBeTruthy();
      expect(held).toMatchObject({ level: 'partnered', capabilities: before.capabilities });
      // Its neighbours are not on hold with it.
      expect(presence.takeInPromise('KE')).toBe('ours');

      entities.setHold(partner.entityId, undefined, { name: 'Brian', byStaff: true });
      expect(presence.takeInPromise('UG')).toBe('theirs');
      expect(presence.resolve('UG').heldSince).toBeUndefined();
    });

    it('says OURS when the PAYER sits where a sister already carries it', () => {
      // The journey decides, not the shop. A Kenyan buyer's parcel is our sister's promise even where
      // it is handed over, and the foreign leg is a service we purchased.
      presence.set({ jurisdiction: 'ZM', level: 'matched' });
      expect(presence.takeInPromise('ZM', 'KE')).toBe('ours');
    });

    it('never lets a paying country conjure a take-in where take-in is refused', () => {
      // Somebody abroad being willing to pay does not make a counter we are not allowed to use legal.
      expect(presence.takeInPromise('ZM', 'KE')).toBe('none');
    });
  });

  describe('cover', () => {
    it('is zero by construction where no provision can pay an award', () => {
      presence.set({ jurisdiction: 'ZM', level: 'matched' });
      expect(presence.coverCeiling('ZM', 5000)).toBe(0);
      expect(presence.coverCeiling('KE', 5000)).toBe(5000);
    });
  });

  describe('the operator’s map', () => {
    it('lists every country with a company and every country on record', () => {
      presence.set({ jurisdiction: 'ZM', level: 'matched' });
      const map = presence.list();
      expect(map.map((p) => p.jurisdiction)).toEqual(expect.arrayContaining(['KE', 'ET', 'ZM']));
      expect(map.find((p) => p.jurisdiction === 'KE')?.level).toBe('established');
      expect(map.find((p) => p.jurisdiction === 'ZM')?.level).toBe('matched');
    });

    it('B1 — is not moved by a CUSTOMER: a shipper signing up from a country is not us preparing it, nor our partner there', async () => {
      // A business used to be recorded as a `partner`, so an importer in a country answered `partnerFor` and could
      // stand in for the company that partners us there.
      const moduleRef = await Test.createTestingModule({
        providers: [PresenceService, EntityService, DidService, LedgerService, EventBus, { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter }],
      }).compile();
      const entities = moduleRef.get(EntityService);
      entities.seed();
      const map = moduleRef.get(PresenceService);
      entities.createBusiness({ name: 'Accra Shippers', jurisdiction: 'GH', profile: { activities: ['shipper'], registrationNo: 'CS-1', createdBy: 'Ama', createdByPersonDid: 'did:glos:ama' } });
      expect(map.list().map((p) => p.jurisdiction)).not.toContain('GH');
      expect(() => map.set({ jurisdiction: 'GH', level: 'partnered', by: 'A. Mwangi' })).toThrow();
    });
  });

  describe('CA1 — only a country that exists', () => {
    it('refuses two letters that are not a country', () => {
      expect(() => presence.set({ jurisdiction: 'ZZ', level: 'matched' })).toThrow(/not a country in the catalogue/);
      expect(() => presence.propose({ jurisdiction: 'ZZ', level: 'matched', by: 'Amina' })).toThrow(/not a country in the catalogue/);
    });
  });

  /**
   * COMING (the user, 2026-10-25: "can preregister before a country goes live"): sign-ups and nothing else, in a country
   * that has not opened. Never again once it has: "not open yet" would hold back work under a sentence that is not true.
   */
  describe('a country taking sign-ups before it opens', () => {
    it('takes sign-ups, texts codes and moves nothing — and asks a second person, as any gain does', () => {
      const { proposal } = presence.propose({ jurisdiction: 'ZM', level: 'coming', note: 'Lusaka partners signing up', by: 'Amina' });
      expect(proposal).toMatchObject({ status: 'pending', gains: ['signUp'] });
      presence.approve(proposal!.proposalId, 'Brian');
      expect(presence.resolve('ZM')).toMatchObject({ level: 'coming', capabilities: { signUp: true, takeIn: false, merchantOfRecord: false, payouts: false } });
      expect(presence.resolve('ZM').openedAt).toBeUndefined();
    });

    it('refuses a country that has opened — and one that opened and was lowered since', () => {
      presence.set({ jurisdiction: 'ZM', level: 'matched' });
      const opened = presence.resolve('ZM').openedAt;
      expect(opened).toBeDefined();
      expect(() => presence.propose({ jurisdiction: 'ZM', level: 'coming', by: 'Amina' })).toThrow(/Zambia has opened already.*lower it to observed/);
      // Lowered, it remembers the day it opened: still not "coming".
      presence.set({ jurisdiction: 'ZM', level: 'observed' });
      expect(presence.resolve('ZM').openedAt).toBe(opened);
      expect(() => presence.set({ jurisdiction: 'ZM', level: 'coming' })).toThrow(/has opened already/);
      // A country with a company of ours is open without anybody recording it.
      expect(() => presence.propose({ jurisdiction: 'KE', level: 'coming', by: 'Amina' })).toThrow(/Kenya has opened already/);
    });
  });

  describe('2026-12-26 — a country whose lawyer answers first (sanctions)', () => {
    it('is not raised by one person nor confirmed by another while the answer is out — and may always be lowered', () => {
      let waits = false;
      presence.askLawyerFirst((c) => waits && c === 'RU');
      const { proposal } = presence.propose({ jurisdiction: 'RU', level: 'coming', by: 'Amina' });
      waits = true;
      // Put forward before anybody asked the lawyer: it is not confirmed either.
      expect(() => presence.approve(proposal!.proposalId, 'Brian')).toThrow(/A lawyer answers first for Russia/);
      expect(presence.resolve('RU').level).toBe('observed');
      presence.decline(proposal!.proposalId, 'Brian', 'Waits for the lawyer');
      expect(() => presence.propose({ jurisdiction: 'RU', level: 'coming', by: 'Amina' })).toThrow(/A lawyer answers first for Russia/);
      // Every other country as before.
      expect(presence.propose({ jurisdiction: 'ZM', level: 'coming', by: 'Amina' }).proposal).toBeDefined();
      waits = false;
      const again = presence.propose({ jurisdiction: 'RU', level: 'coming', by: 'Amina' }).proposal!;
      presence.approve(again.proposalId, 'Brian');
      waits = true;
      expect(presence.propose({ jurisdiction: 'RU', level: 'observed', by: 'Amina' }).applied?.level).toBe('observed');
    });
  });

  describe('CA2 — two people switch a country on', () => {
    const DAY = 86_400_000;

    it('holds a change that raises a country until a DIFFERENT person approves it', () => {
      const { proposal, applied } = presence.propose({ jurisdiction: 'ZM', level: 'matched', note: 'Lusaka partners ready', by: 'Amina' });
      expect(applied).toBeUndefined();
      expect(proposal).toMatchObject({ jurisdiction: 'ZM', status: 'pending', proposedBy: 'Amina', gains: ['takeIn', 'signUp'] });
      // Nothing behaves differently yet.
      expect(presence.resolve('ZM').level).toBe('observed');

      // The proposer cannot second their own change — not even by changing the case of their name.
      expect(() => presence.approve(proposal!.proposalId, ' amina ')).toThrow(/different person must approve/);
      expect(() => presence.approve(proposal!.proposalId, '')).toThrow(/Say who you are/);

      const { presence: after } = presence.approve(proposal!.proposalId, 'Brian');
      expect(after).toMatchObject({ level: 'matched', setBy: 'Amina', approvedBy: 'Brian' });
      expect(() => presence.approve(proposal!.proposalId, 'Chege')).toThrow(/already approved/);
    });

    it('tells the two apart by ACCOUNT: two colleagues with one name can second each other, and one account cannot second itself', () => {
      const { proposal } = presence.propose({ jurisdiction: 'ZM', level: 'matched', by: 'Sam Otieno', byKey: 'operator:opr_1' });
      const id = proposal!.proposalId;
      // The same account, whatever name is typed beside it.
      expect(() => presence.approve(id, 'Somebody Else', undefined, 'operator:opr_1')).toThrow(/different person must approve/);
      expect(presence.resolve('ZM').level).toBe('observed');
      // What a screen asks before it offers "Approve".
      expect(presence.proposedByReader(id, { name: 'Somebody Else', key: 'operator:opr_1' })).toBe(true);
      expect(presence.proposedByReader(id, { name: 'Sam Otieno', key: 'operator:opr_2' })).toBe(false);
      expect(presence.proposedByReader('pp_nobody', { name: 'Sam Otieno', key: 'operator:opr_1' })).toBe(false);
      // The account is kept beside the proposal, never on it: every member of staff reads a proposal whole.
      expect(JSON.stringify(presence.listProposals())).not.toContain('opr_1');
      // Another account with the very same name is another person.
      expect(presence.approve(id, 'Sam Otieno', undefined, 'operator:opr_2').presence).toMatchObject({ level: 'matched', setBy: 'Sam Otieno', approvedBy: 'Sam Otieno' });
    });

    it('goes by the name where there is no account to go by: typed on a laptop, or proposed before accounts were kept', () => {
      const old = presence.propose({ jurisdiction: 'ZM', level: 'matched', by: 'Amina' }).proposal!;
      expect(() => presence.approve(old.proposalId, ' amina ', undefined, 'operator:opr_9')).toThrow(/different person must approve/);
      expect(presence.proposedByReader(old.proposalId, { name: 'AMINA' })).toBe(true);
      expect(presence.proposedByReader(old.proposalId, { name: '' })).toBe(false);
      presence.decline(old.proposalId, 'Brian', 'asked again below');
      // A name typed beside the shared key is not an account: the same name under a staff sign-in is the same person.
      const typed = presence.propose({ jurisdiction: 'ZM', level: 'matched', by: 'Brian', byKey: 'typed:Brian' }).proposal!;
      expect(() => presence.approve(typed.proposalId, 'brian', undefined, 'operator:opr_3')).toThrow(/different person must approve/);
      expect(() => presence.approve(typed.proposalId, 'BRIAN', undefined, 'typed:BRIAN')).toThrow(/different person must approve/);
      expect(presence.approve(typed.proposalId, 'Chege', undefined, 'operator:opr_3').presence.approvedBy).toBe('Chege');
    });

    it('applies a lowering at once, by one named person — refusing is the safe direction', () => {
      presence.set({ jurisdiction: 'ZM', level: 'matched' });
      const { applied, proposal } = presence.propose({ jurisdiction: 'ZM', level: 'observed', note: 'Regulator letter', by: 'Amina' });
      expect(proposal).toBeUndefined();
      expect(applied).toMatchObject({ level: 'observed', setBy: 'Amina' });
      expect(applied?.approvedBy).toBeUndefined();
    });

    it('allows one waiting change per country, and a decline needs a reason that is kept', () => {
      const { proposal } = presence.propose({ jurisdiction: 'ZM', level: 'matched', by: 'Amina' });
      expect(() => presence.propose({ jurisdiction: 'ZM', level: 'matched', overrides: { payouts: true }, by: 'Brian' })).toThrow(/already waiting for a second person/);
      expect(() => presence.decline(proposal!.proposalId, 'Brian')).toThrow(/Say why/);
      expect(presence.decline(proposal!.proposalId, 'Brian', 'Not before the rate book has kwacha')).toMatchObject({ status: 'declined', reason: 'Not before the rate book has kwacha' });
      expect(presence.resolve('ZM').level).toBe('observed');
    });

    it('expires a change nobody decided, and keeps that on the record', () => {
      const t0 = Date.parse('2026-09-13T08:00:00Z');
      const { proposal } = presence.propose({ jurisdiction: 'ZM', level: 'matched', by: 'Amina' }, t0);
      const later = t0 + 8 * DAY;
      expect(() => presence.approve(proposal!.proposalId, 'Brian', later)).toThrow(/already expired/);
      expect(presence.listProposals(later)[0]).toMatchObject({ status: 'expired' });
      // …and a fresh proposal may be made once the old one has lapsed.
      expect(presence.propose({ jurisdiction: 'ZM', level: 'matched', by: 'Amina' }, later).proposal?.status).toBe('pending');
    });

    it('still refuses to establish a country no company transacts in, even with two people', () => {
      expect(() => presence.propose({ jurisdiction: 'ZM', level: 'established', by: 'Amina' })).toThrow(/cannot be established/);
    });
  });

  /** 2026-11-13 — TEST MODE (the owner: "only allow specific Mobile numbers before fully open to the public"; T1–T5). */
  describe('a country in test mode', () => {
    const TESTER = '+260971234567';
    const STRANGER = '+260961234567';
    const hash = (phone: string) => presence.testersOf('ZM').testers.find((t) => t.ending === phone.slice(-3))?.phoneHash;

    it('keeps a test list by the number’s fingerprint — never the number — and logs every change with a name', () => {
      const added = presence.addTester('ZM', { phone: '+260 97-123 4567', name: 'Chanda', role: 'shop' }, 'Amina');
      expect(added).toMatchObject({ ending: '567', name: 'Chanda', role: 'shop', addedBy: 'Amina' });
      expect(JSON.stringify(presence.testersOf('ZM'))).not.toContain('971234567');
      // Said again: one entry, its name and role changed.
      presence.addTester('ZM', { phone: TESTER, name: 'Chanda M.', role: 'driver' }, 'Brian');
      expect(presence.testersOf('ZM').testers).toEqual([expect.objectContaining({ name: 'Chanda M.', role: 'driver' })]);
      presence.removeTester('ZM', added.phoneHash, 'Brian');
      expect(presence.testersOf('ZM').testers).toEqual([]);
      expect(presence.testersOf('ZM').log.map((l) => l.said)).toEqual(['removed Chanda M. (…567)', 'added Chanda M. (…567, driver)', 'added Chanda (…567, shop)']);
      expect(() => presence.addTester('ZM', { phone: '0971234567', name: 'X', role: 'shop' }, 'Amina')).toThrow(/country code/);
      expect(() => presence.addTester('ZM', { phone: TESTER, name: ' ', role: 'shop' }, 'Amina')).toThrow(/Say who the tester is/);
      expect(() => presence.addTester('ZM', { phone: TESTER, name: 'X', role: 'pilot' }, 'Amina')).toThrow(/tests one of/);
      expect(() => presence.addTester('XX', { phone: TESTER, name: 'X', role: 'shop' }, 'Amina')).toThrow(/not a country in the catalogue/);
      expect(() => presence.removeTester('ZM', 'nobody', 'Amina')).toThrow(/No such tester/);
    });

    it('makes a tester a sign-in code: shown once, kept only as a fingerprint, 72 hours, gone with the tester', () => {
      const added = presence.addTester('ZM', { phone: TESTER, name: 'Chanda', role: 'shop' }, 'Amina');
      const made = presence.issueTesterCode('ZM', added.phoneHash, 'Amina', Date.parse('2026-12-20T10:00:00Z'));
      expect(made.code).toMatch(/^\d{6}$/);
      expect(made.until).toBe('2026-12-23T10:00:00.000Z');
      const held = presence.testerCodeFor(TESTER, Date.parse('2026-12-22T10:00:00Z'));
      expect(held && testerCodeMatches(held, made.code)).toBe(true);
      expect(held && testerCodeMatches(held, made.code === '000000' ? '000001' : '000000')).toBe(false);
      expect(JSON.stringify(held)).not.toContain(made.code);
      // The list says a code waits, never which; the log says who made one, never the code.
      expect(presence.testersOf('ZM').log[0].said).toBe('made a sign-in code for Chanda (…567)');
      expect(JSON.stringify(presence.testersOf('ZM'))).not.toContain(made.code);
      // Run out after 72 hours.
      expect(presence.testerCodeFor(TESTER, Date.parse('2026-12-23T10:00:01Z'))).toBeUndefined();
      // Asked again, the new one replaces the old; taken off the list, the code goes with them.
      const first = presence.issueTesterCode('ZM', added.phoneHash, 'Amina');
      const second = presence.issueTesterCode('ZM', added.phoneHash, 'Brian');
      const now = presence.testerCodeFor(TESTER)!;
      expect(testerCodeMatches(now, second.code)).toBe(true);
      if (first.code !== second.code) expect(testerCodeMatches(now, first.code)).toBe(false);
      presence.removeTester('ZM', added.phoneHash, 'Brian');
      // Put straight back on the list, the old code does not come back with them.
      const back = presence.addTester('ZM', { phone: TESTER, name: 'Chanda', role: 'shop' }, 'Amina');
      expect(presence.testerCodeFor(TESTER)).toBeUndefined();
      presence.removeTester('ZM', back.phoneHash, 'Brian');
      // Only for somebody on the list, and with a name.
      expect(() => presence.issueTesterCode('ZM', added.phoneHash, 'Amina')).toThrow(/No such tester/);
      const again = presence.addTester('ZM', { phone: TESTER, name: 'Chanda', role: 'shop' }, 'Amina');
      // Put back on the list, the old code does not come back with them.
      expect(presence.testerCodeFor(TESTER)).toBeUndefined();
      expect(() => presence.issueTesterCode('ZM', again.phoneHash, ' ')).toThrow();
      presence.issueTesterCode('ZM', again.phoneHash, 'Amina');
      expect(presence.testerCodeFor(TESTER)).not.toHaveProperty('forAccount');
      // 2026-12-23 — made for a number that has its account, it says so to the door that takes it.
      presence.issueTesterCode('ZM', again.phoneHash, 'Amina', Date.now(), true);
      expect(presence.testerCodeFor(TESTER)?.forAccount).toBe(true);
      presence.dropTesterCode(TESTER);
      expect(presence.testerCodeFor(TESTER)).toBeUndefined();
    });

    it('needs goods to move: testers only is refused on a country taking sign-ups only', () => {
      expect(() => presence.set({ jurisdiction: 'ZM', level: 'coming', testersOnly: true })).toThrow();
      presence.set({ jurisdiction: 'ZM', level: 'matched', testersOnly: true });
      expect(presence.resolve('ZM')).toMatchObject({ testersOnly: true, testers: 0 });
      // Lowered to where nothing moves, there is nothing left to test.
      presence.set({ jurisdiction: 'ZM', level: 'observed' });
      expect(presence.testing('ZM')).toBe(false);
    });

    it('refuses a number not on the list, by its country — and lets a tester through', () => {
      presence.set({ jurisdiction: 'ZM', level: 'matched', testersOnly: true });
      presence.addTester('ZM', { phone: TESTER, name: 'Chanda', role: 'shop' }, 'Amina');
      expect(presence.testingWithout(STRANGER)).toBe('ZM');
      expect(presence.testingWithout(TESTER)).toBeUndefined();
      // A number of a country not being tested is no business of the list.
      expect(presence.testingWithout('+254712345678')).toBeUndefined();
      expect(() => presence.requireTester('ZM', STRANGER, said('refuse.presence.what.signingAShopUp'))).toThrow(/being tested in Zambia and opens to everyone soon: signing a shop up/);
      expect(() => presence.requireTester('ZM', undefined, said('refuse.presence.what.sending'))).toThrow(/being tested in Zambia/);
      expect(() => presence.requireTester('ZM', TESTER, said('refuse.presence.what.signingAShopUp'))).not.toThrow();
      expect(() => presence.requireTester('KE', STRANGER, said('refuse.presence.what.signingAShopUp'))).not.toThrow();
      expect(presence.closedTo('ZM', hash(TESTER))).toBe(false);
      expect(presence.closedTo('ZM', 'someone-else')).toBe(true);
      expect(presence.closedTo('KE', 'someone-else')).toBe(false);
    });

    it('switching it on is the safe direction — one person; lifting the list opens the country — two', () => {
      presence.set({ jurisdiction: 'ZM', level: 'matched' });
      presence.addTester('ZM', { phone: TESTER, name: 'Chanda', role: 'shop' }, 'Amina');
      const on = presence.propose({ jurisdiction: 'ZM', level: 'matched', testersOnly: true, by: 'Amina' });
      expect(on.proposal).toBeUndefined();
      expect(on.applied?.testersOnly).toBe(true);
      // A change that says nothing of it leaves it as it is.
      presence.propose({ jurisdiction: 'ZM', level: 'matched', note: 'just a note', by: 'Amina' });
      expect(presence.testing('ZM')).toBe(true);
      const off = presence.propose({ jurisdiction: 'ZM', level: 'matched', testersOnly: false, by: 'Amina' });
      expect(off.applied).toBeUndefined();
      expect(off.proposal).toMatchObject({ opensToPublic: true, testersOnly: false, gains: [] });
      expect(presence.testing('ZM')).toBe(true);
      expect(() => presence.approve(off.proposal!.proposalId, 'Amina')).toThrow(/different person must approve/);
      presence.approve(off.proposal!.proposalId, 'Brian');
      expect(presence.testing('ZM')).toBe(false);
    });

    it('a raise that keeps testers only carries it through the second person', () => {
      presence.addTester('ZM', { phone: TESTER, name: 'Chanda', role: 'shop' }, 'Amina');
      const { proposal } = presence.propose({ jurisdiction: 'ZM', level: 'matched', testersOnly: true, by: 'Amina' });
      expect(proposal).toMatchObject({ testersOnly: true, gains: ['takeIn', 'signUp'] });
      expect(proposal?.opensToPublic).toBeFalsy();
      presence.approve(proposal!.proposalId, 'Brian');
      expect(presence.resolve('ZM')).toMatchObject({ level: 'matched', testersOnly: true });
    });

    it('2026-12-31 — kept to its testers with nobody on the list is refused, in words: it would be open to nobody at all', () => {
      expect(() => presence.propose({ jurisdiction: 'ZM', level: 'matched', testersOnly: true, by: 'Amina' })).toThrow(/Zambia has nobody on its test list yet/);
      expect(presence.listProposals().some((p) => p.jurisdiction === 'ZM' && p.status === 'pending')).toBe(false);
      // Nor is one approved whose last tester was taken off the list since it was asked for.
      const added = presence.addTester('ZM', { phone: TESTER, name: 'Chanda', role: 'shop' }, 'Amina');
      const { proposal } = presence.propose({ jurisdiction: 'ZM', level: 'matched', testersOnly: true, by: 'Amina' });
      presence.removeTester('ZM', added.phoneHash, 'Amina');
      expect(() => presence.approve(proposal!.proposalId, 'Brian')).toThrow(/Zambia has nobody on its test list yet/);
      presence.decline(proposal!.proposalId, 'Brian', 'nobody to test');
      // Testing already, a change that keeps it so is not held up by a list that was emptied since.
      presence.set({ jurisdiction: 'ZM', level: 'matched', testersOnly: true });
      expect(presence.propose({ jurisdiction: 'ZM', level: 'matched', note: 'just a note', by: 'Amina' }).applied?.testersOnly).toBe(true);
    });

    it('2026-12-31 — says what somebody switched off itself, so that a paper that lapsed is never taken for a decision', () => {
      presence.set({ jurisdiction: 'ZM', level: 'matched', overrides: { signUp: false } });
      expect(presence.resolve('ZM').overrides).toEqual({ signUp: false });
      presence.set({ jurisdiction: 'ZM', level: 'matched' });
      expect(presence.resolve('ZM').overrides).toBeUndefined();
    });
  });

  /**
   * CL5 — the first of the two gates on holding a photograph of an official document.
   *
   * The whole point of it is the DEFAULT, so that is what is asserted: not one level opens it, including
   * the one that opens everything else. Being established in a country answers whether we may transact
   * in it; whether its law lets us keep a photograph of one of its documents is a different question,
   * asked of a lawyer, about that country.
   */
  describe('holding a photograph of an official document', () => {
    it('is off at EVERY level, including established', () => {
      for (const level of PRESENCE_LEVELS) {
        expect(LEVEL_DEFAULTS[level].fieldEvidence).toBe(false);
      }
      // And it is a real capability, not a field somebody forgot to add to the list.
      expect([...PRESENCE_CAPABILITIES]).toContain('fieldEvidence');
    });

    it('opens only by a deliberate override, and says why when it is shut', () => {
      // KE is established in this fixture and still may not hold one.
      expect(presence.can('KE', 'fieldEvidence')).toBe(false);
      expect(() => presence.require('KE', 'fieldEvidence')).toThrow(/photographs of official documents/);

      presence.set({ jurisdiction: 'KE', level: 'established', overrides: { fieldEvidence: true }, by: 'Amina', note: 'Counsel confirmed 2026-09-20' });
      expect(presence.can('KE', 'fieldEvidence')).toBe(true);
      // One country's answer is not another's.
      expect(presence.can('ET', 'fieldEvidence')).toBe(false);
    });
  });
});
