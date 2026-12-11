import { Test } from '@nestjs/testing';
import { EntityService } from '../../foundation/entity/entity.service';
import { DidService } from '../../foundation/did/did.service';
import { LedgerService } from '../../foundation/ledger/ledger.service';
import { LEDGER_ADAPTER } from '../../foundation/ledger/ledger.types';
import { InMemoryLedgerAdapter } from '../../foundation/ledger/in-memory-ledger.adapter';
import { EventBus } from '../../foundation/events/event-bus.service';
import { NotificationService } from './notification.service';
import { ClearingMandateService, fingerprintOf, stateOf, type MandateFile, type MandateSigner } from './clearing-mandate.service';

/*
 * 2026-12-11 — THE AUTHORISATION FROM TRADER TO CLEARING AGENT (the clearing-agent plan, part 2): signed by somebody the company
 * record entitles, accepted by the agent, ended by either side, and what an appointment runs under.
 */
describe('the authorisation a trader gives its clearing agent', () => {
  let mandates: ClearingMandateService;
  let entities: EntityService;
  let rung: Array<{ did: string; title: string; tag?: string }>;
  let trader: string;
  let agent: string;
  const NOW = Date.parse('2026-12-11T09:00:00Z');
  const owner: MandateSigner = { name: 'Amina Yusuf', personDid: 'did:sbg:amina', owner: true };
  const booker: MandateSigner = { name: 'Juma Ali', personDid: 'did:sbg:juma', owner: false };
  const ownerTwo: MandateSigner = { name: 'Selam Bekele', personDid: 'did:sbg:selam', owner: true };
  const file: MandateFile = { kind: 'import', id: 'imp_1', code: 'IMP-001', country: 'KE' };
  const reps = (list: Array<{ name: string; signing: string }>) => entities.updateRecord(trader, { representatives: list.map((r) => ({ ...r, role: 'Director' })) }, 'Amina Yusuf');

  beforeEach(async () => {
    rung = [];
    const moduleRef = await Test.createTestingModule({
      providers: [
        ClearingMandateService,
        EntityService,
        DidService,
        LedgerService,
        EventBus,
        { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter },
        { provide: NotificationService, useValue: { notify: (did: string, p: { title: string; tag?: string }) => (rung.push({ did, title: p.title, tag: p.tag }), Promise.resolve({})) } },
      ],
    }).compile();
    mandates = moduleRef.get(ClearingMandateService);
    entities = moduleRef.get(EntityService);
    entities.seed();
    trader = entities.createCompany({ kind: 'partner', jurisdiction: 'ke', name: 'Yukel Trading' }, 'Amina').entityId;
    agent = entities.createCompany({ kind: 'partner', jurisdiction: 'ke', name: 'Mombasa Clearing' }, 'Amina').entityId;
  });

  it('is signed alone by an owner signing as one the record names, with a year by default, and fingerprinted', () => {
    reps([{ name: 'Amina Yusuf', signing: 'alone' }]);
    const m = mandates.create(trader, agent, { representation: 'direct', signAs: 'amina yusuf' }, owner, NOW, file);
    expect(m).toMatchObject({ code: 'AUT-001', scope: 'all', countries: ['KE'], validFrom: '2026-12-11', validUntil: '2027-12-11', signingRule: 'alone' });
    expect(m.signatures).toEqual([expect.objectContaining({ name: 'Amina Yusuf', as: 'Amina Yusuf' })]);
    expect(m.fingerprint).toBe(fingerprintOf(m));
    expect(stateOf(m, NOW)).toBe('awaiting_agent');
    expect(rung.map((r) => r.tag)).toEqual([`mandate:${m.mandateId}:signed`]);
    expect(rung[0].did).toBe(entities.get(agent).did);
  });

  it('refuses whoever is not an owner, a name the record does not list, and an owner who does not declare where none is listed', () => {
    expect(() => mandates.create(trader, agent, { representation: 'direct', declare: true }, booker, NOW, file)).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    expect(() => mandates.create(trader, agent, { representation: 'direct', declare: true }, undefined, NOW, file)).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    expect(() => mandates.create(trader, agent, { representation: 'direct' }, owner, NOW, file)).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    const declared = mandates.create(trader, agent, { representation: 'indirect', declare: true }, owner, NOW, file);
    expect(declared).toMatchObject({ signingRule: 'declared', representation: 'indirect' });
    expect(declared.signatures[0].as).toBeUndefined();
    reps([{ name: 'Otieno Odhiambo', signing: 'alone' }]);
    expect(() => mandates.create(trader, agent, { representation: 'direct', signAs: 'Amina Yusuf' }, owner, NOW, file)).toThrow(expect.objectContaining({ code: 'VALIDATION_FAILED' }));
  });

  it('refuses a last day not after today, or past three years, and a country nobody knows — before anything is written', () => {
    reps([{ name: 'Amina Yusuf', signing: 'alone' }]);
    for (const validUntil of ['2026-12-11', '2026-12-10', '2030-01-01', '11-12-2027']) {
      expect(() => mandates.create(trader, agent, { representation: 'direct', signAs: 'Amina Yusuf', validUntil }, owner, NOW, file)).toThrow(expect.objectContaining({ code: 'VALIDATION_FAILED' }));
    }
    expect(() => mandates.create(trader, agent, { representation: 'direct', signAs: 'Amina Yusuf', countries: ['XX'] }, owner, NOW)).toThrow(expect.objectContaining({ code: 'VALIDATION_FAILED' }));
    expect(() => mandates.create(trader, agent, { representation: 'direct', signAs: 'Amina Yusuf' }, owner, NOW)).toThrow(expect.objectContaining({ code: 'FIELD_REQUIRED' }));
    expect(mandates.listFor(trader, NOW)).toEqual([]);
    expect(rung).toEqual([]);
  });

  it('where two sign jointly, waits for a second person signing as another named, then the agent hears it', () => {
    reps([{ name: 'Amina Yusuf', signing: 'jointly' }, { name: 'Selam Bekele', signing: 'jointly' }]);
    const m = mandates.create(trader, agent, { representation: 'direct', signAs: 'Amina Yusuf' }, owner, NOW, file);
    expect(stateOf(m, NOW)).toBe('awaiting_signature');
    expect(m.fingerprint).toBeUndefined();
    expect(rung.map((r) => r.tag)).toEqual([`mandate:${m.mandateId}:cosign`]);
    expect(() => mandates.cosign(m.mandateId, trader, 'Selam Bekele', owner, NOW)).toThrow(expect.objectContaining({ code: 'VALIDATION_FAILED' }));
    expect(() => mandates.cosign(m.mandateId, trader, 'Amina Yusuf', ownerTwo, NOW)).toThrow(expect.objectContaining({ code: 'VALIDATION_FAILED' }));
    expect(() => mandates.cosign(m.mandateId, agent, 'Selam Bekele', ownerTwo, NOW)).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    const done = mandates.cosign(m.mandateId, trader, 'Selam Bekele', ownerTwo, NOW + 1000);
    expect(done.signatures.map((s) => s.as)).toEqual(['Amina Yusuf', 'Selam Bekele']);
    expect(done.fingerprint).toBe(fingerprintOf(done));
    expect(rung.map((r) => r.tag)).toContain(`mandate:${m.mandateId}:signed`);
    expect(() => mandates.cosign(m.mandateId, trader, 'Selam Bekele', ownerTwo, NOW)).toThrow(expect.objectContaining({ code: 'INVALID_STATE' }));
  });

  it('is accepted by its agent only, and ended by either side: the other hears it, and it covers no new file', () => {
    reps([{ name: 'Amina Yusuf', signing: 'alone' }]);
    const m = mandates.create(trader, agent, { representation: 'direct', signAs: 'Amina Yusuf' }, owner, NOW, file);
    expect(mandates.awaitingAcceptance(agent, NOW).map((x) => x.mandateId)).toEqual([m.mandateId]);
    expect(() => mandates.accept(m.mandateId, trader, 'x', NOW)).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    const accepted = mandates.accept(m.mandateId, agent, 'Mombasa Clearing (Wanjiru)', NOW);
    expect(stateOf(accepted, NOW)).toBe('in_force');
    expect(mandates.awaitingAcceptance(agent, NOW)).toEqual([]);
    expect(rung.at(-1)).toMatchObject({ did: entities.get(trader).did, tag: `mandate:${m.mandateId}:accepted` });
    expect(mandates.covering(trader, agent, file, NOW)?.mandateId).toBe(m.mandateId);
    const ended = mandates.end(m.mandateId, agent, 'Mombasa Clearing (Wanjiru)', 'We no longer clear at Mombasa', NOW);
    expect(ended).toMatchObject({ endedBySide: 'agent', endReason: 'We no longer clear at Mombasa' });
    expect(rung.at(-1)).toMatchObject({ did: entities.get(trader).did, tag: `mandate:${m.mandateId}:ended` });
    expect(mandates.covering(trader, agent, file, NOW)).toBeUndefined();
    expect(() => mandates.accept(m.mandateId, agent, 'x', NOW)).toThrow(expect.objectContaining({ code: 'INVALID_STATE' }));
    expect(() => mandates.end(m.mandateId, entities.createCompany({ kind: 'partner', jurisdiction: 'ke', name: 'Other' }, 'A').entityId, 'x')).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
  });

  it('covers a file only in its countries, while valid, and a one-file authorisation that file alone', () => {
    reps([{ name: 'Amina Yusuf', signing: 'alone' }]);
    const one = mandates.create(trader, agent, { representation: 'direct', signAs: 'Amina Yusuf', scope: 'file', validUntil: '2027-01-31' }, owner, NOW, file);
    expect(one).toMatchObject({ scope: 'file', file: { kind: 'import', id: 'imp_1', code: 'IMP-001' } });
    expect(mandates.covering(trader, agent, file, NOW)?.mandateId).toBe(one.mandateId);
    expect(mandates.covering(trader, agent, { ...file, id: 'imp_2' }, NOW)).toBeUndefined();
    expect(mandates.covering(trader, agent, { ...file, country: 'UG' }, NOW)).toBeUndefined();
    expect(mandates.covering(trader, agent, file, Date.parse('2027-02-01T09:00:00Z'))).toBeUndefined();
    expect(stateOf(one, Date.parse('2027-02-01T09:00:00Z'))).toBe('expired');
  });

  it('tells both companies before it ends, 30 days and 7 days before, once each — not where a newer one already covers past it', () => {
    reps([{ name: 'Amina Yusuf', signing: 'alone' }]);
    const m = mandates.create(trader, agent, { representation: 'direct', signAs: 'Amina Yusuf', validUntil: '2027-03-31' }, owner, NOW, file);
    expect(mandates.warnRunningOut(NOW)).toBe(0); // not yet accepted, and far off
    mandates.accept(m.mandateId, agent, 'Mombasa Clearing (Wanjiru)', NOW);
    rung = [];
    const day = (d: string) => Date.parse(`${d}T09:00:00Z`);
    expect(mandates.warnRunningOut(day('2027-02-28'))).toBe(0); // 31 days left
    expect(mandates.warnRunningOut(day('2027-03-01'))).toBe(1); // 30 days left
    expect(rung.map((r) => [r.did, r.tag])).toEqual([
      [entities.get(trader).did, `mandate:${m.mandateId}:runsOut:30`],
      [entities.get(agent).did, `mandate:${m.mandateId}:runsOut:30`],
    ]);
    expect(rung[0].title).toContain('Authorisation AUT-001 ends on');
    expect(mandates.warnRunningOut(day('2027-03-02'))).toBe(0); // told once
    expect(mandates.warnRunningOut(day('2027-03-24'))).toBe(1); // 7 days left
    expect(mandates.warnRunningOut(day('2027-03-25'))).toBe(0);
    expect(mandates.warnRunningOut(day('2027-04-01'))).toBe(0); // ended: nothing more to say

    // A newer one between the same two, covering the same countries past it: nobody needs telling.
    const next = mandates.create(trader, agent, { representation: 'direct', signAs: 'Amina Yusuf', validUntil: '2027-06-30' }, owner, NOW, { ...file, id: 'imp_9' });
    mandates.accept(next.mandateId, agent, 'Mombasa Clearing (Wanjiru)', NOW);
    rung = [];
    const later = mandates.create(trader, agent, { representation: 'direct', signAs: 'Amina Yusuf', validUntil: '2027-12-31' }, owner, NOW, { ...file, id: 'imp_10' });
    mandates.accept(later.mandateId, agent, 'Mombasa Clearing (Wanjiru)', NOW);
    rung = [];
    expect(mandates.warnRunningOut(day('2027-06-01'))).toBe(0);
    expect(rung).toEqual([]);
  });

  it('is what an appointment runs under: the one covering it, or signed in the same act, or refused by name', () => {
    expect(() => mandates.forAppointment(trader, agent, file, undefined, owner, NOW)).toThrow(expect.objectContaining({ code: 'FIELD_REQUIRED' }));
    reps([{ name: 'Amina Yusuf', signing: 'jointly' }, { name: 'Selam Bekele', signing: 'jointly' }]);
    expect(() => mandates.forAppointment(trader, agent, file, { representation: 'direct', signAs: 'Amina Yusuf' }, owner, NOW)).toThrow(expect.objectContaining({ code: 'INVALID_STATE' }));
    expect(mandates.listFor(trader, NOW)).toEqual([]);
    reps([{ name: 'Amina Yusuf', signing: 'alone' }]);
    const signed = mandates.forAppointment(trader, agent, file, { representation: 'direct', signAs: 'Amina Yusuf' }, owner, NOW);
    expect(signed.signedAt).toBeDefined();
    expect(mandates.forAppointment(trader, agent, { ...file, id: 'imp_2', code: 'IMP-002' }, undefined, undefined, NOW).mandateId).toBe(signed.mandateId);
  });

  it('is checked by its fingerprint without the names of the people who signed', () => {
    reps([{ name: 'Amina Yusuf', signing: 'alone' }]);
    const m = mandates.create(trader, agent, { representation: 'direct', signAs: 'Amina Yusuf' }, owner, NOW, file);
    const check = mandates.check(m.fingerprint!.toUpperCase(), NOW);
    expect(check).toMatchObject({ found: true, code: 'AUT-001', traderName: 'Yukel Trading', agentName: 'Mombasa Clearing', state: 'awaiting_agent' });
    expect(JSON.stringify(check)).not.toContain('Amina');
    expect(mandates.check('0'.repeat(64))).toEqual({ found: false });
    expect(mandates.check('not-a-fingerprint')).toEqual({ found: false });
  });
});
