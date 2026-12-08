import type { PostedFreightRow } from './dispatch.types';
import type { PartnerStatementView } from './partner-statement.service';
import type { Corridor, ParcelScan } from './pudo.types';
import { corridorShown, loadReaderOf, postedRowShown, scanShown, statementShown } from './load-shown';
import { PartnerAppController } from './partner-app.controller';
import { SbgController } from './pudo.controller';
import { said } from './notice-words/say';

/*
 * 2026-12-08 — A LOAD, A PARCEL'S STEPS, A LINE AND A PARTNER'S WEEK AS EACH READER READS THEM (the staff-names sweep, family D,
 * group 4): staff whole; everybody else without the name of the SeeBuyGet staff who decided, answered, called off, released,
 * published or marked paid — the sender's own person's name kept where its own person answered. The record is never changed.
 */
describe('a load, a parcel’s steps, a line and a partner’s week as each reader reads them', () => {
  const AT = '2026-12-08T10:00:00.000Z';

  it('staff by the sign-in; anybody else is a party', () => {
    expect(loadReaderOf({ role: 'operator' })).toBe('staff');
    expect(loadReaderOf({ role: 'business' })).toBe('party');
    expect(loadReaderOf({ role: 'agent' })).toBe('party');
    expect(loadReaderOf(undefined)).toBe('party');
  });

  describe('a posted load', () => {
    const row = (answer: { by?: string; byStaff?: boolean }): PostedFreightRow =>
      ({
        freightId: 'frt_1',
        code: 'FRT-1',
        claim: { state: 'resolved', kind: 'short', description: 'Two boxes short', raisedBy: 'did:shop:q', raisedAt: AT, decision: 'rejected', award: 0, note: 'The note is the report', decidedBy: 'Ops One', decidedAt: AT, by: 'sender' },
        reservations: { note: 'Two sacks torn', at: AT, answer: { agreed: false, note: 'Whole at loading', at: AT, ...answer } },
      }) as unknown as PostedFreightRow;

    it('the sender reads the claim’s decision, when and why — never who of staff decided it', () => {
      const r = row({ by: 'Wanjiku' });
      const shown = postedRowShown(r, 'party');
      expect(shown.claim).toMatchObject({ decision: 'rejected', note: 'The note is the report', decidedAt: AT, by: 'sender' });
      expect(shown.claim).not.toHaveProperty('decidedBy');
      // The record is never changed.
      expect(r.claim!.decidedBy).toBe('Ops One');
    });

    it('its own person who answered the reservations by name; SeeBuyGet staff who answered for it by side alone', () => {
      expect(postedRowShown(row({ by: 'Wanjiku' }), 'party').reservations!.answer).toMatchObject({ by: 'Wanjiku' });
      const r = row({ by: 'Ops One', byStaff: true });
      const shown = postedRowShown(r, 'party');
      expect(shown.reservations!.answer).toEqual({ agreed: false, note: 'Whole at loading', at: AT, byStaff: true });
      expect(shown.reservations).toMatchObject({ note: 'Two sacks torn', at: AT });
      expect(JSON.stringify(shown)).not.toContain('Ops One');
      expect(r.reservations!.answer!.by).toBe('Ops One');
    });

    it('staff read it whole; a load with no claim and no reservations is left as it is', () => {
      const r = row({ by: 'Ops One', byStaff: true });
      expect(postedRowShown(r, 'staff')).toBe(r);
      const bare = { freightId: 'frt_2', code: 'FRT-2' } as unknown as PostedFreightRow;
      expect(postedRowShown(bare, 'party')).toEqual(bare);
      expect(postedRowShown(bare, 'party')).not.toHaveProperty('claim');
      expect(postedRowShown(bare, 'party')).not.toHaveProperty('reservations');
    });
  });

  it('a parcel’s step as a store or a shop reads it: when, what and the note — never who took it', () => {
    const scan: ParcelScan = { at: AT, status: 'Voided', by: 'Ops One', note: 'cancelled · the sender asked', anchorTxId: 'tx_1', receivedAt: AT };
    expect(scanShown(scan)).toEqual({ at: AT, status: 'Voided', note: 'cancelled · the sender asked', anchorTxId: 'tx_1', receivedAt: AT });
    expect(scan.by).toBe('Ops One');
  });

  it('a line: who of staff published it is staff’s alone', () => {
    const line = { corridorId: 'cor_1', name: 'A → B', originZone: 'A', destZone: 'B', vehicleType: 'bus', schedule: 'daily 08:00', status: 'active', publishedBy: 'Ops One', publishedAt: AT } as Corridor;
    expect(corridorShown(line, 'staff')).toBe(line);
    const shown = corridorShown(line, 'party');
    expect(shown).not.toHaveProperty('publishedBy');
    expect(shown).toMatchObject({ status: 'active', publishedAt: AT });
    expect(line.publishedBy).toBe('Ops One');
    const proposed = { ...line, status: 'proposed', publishedBy: undefined, publishedAt: undefined } as Corridor;
    expect(corridorShown(proposed, 'party')).toBe(proposed);
  });

  it('a partner’s week: paid, when and the reference — never who of staff marked it paid', () => {
    const week = { statementId: 'st_1', weekStart: '2026-11-30', amount: 40, currency: 'EUR', paidAt: AT, paidBy: 'Amina', paidReference: 'NL12INGB-0042' } as PartnerStatementView;
    const shown = statementShown(week);
    expect(shown).not.toHaveProperty('paidBy');
    expect(shown).toMatchObject({ paidAt: AT, paidReference: 'NL12INGB-0042' });
    expect(week.paidBy).toBe('Amina');
    const open = { statementId: 'st_2', weekStart: '2026-12-07', amount: 10, currency: 'EUR' } as PartnerStatementView;
    expect(statementShown(open)).toBe(open);
  });

  describe('at the doors', () => {
    it('the partner’s own door gives its weeks without who of staff marked them paid', () => {
      const week = { statementId: 'st_1', weekStart: '2026-11-30', amount: 40, currency: 'EUR', paidAt: AT, paidBy: 'Amina', paidReference: 'NL12INGB-0042' } as PartnerStatementView;
      const door = Object.create(PartnerAppController.prototype) as { myStatements: (actor: unknown) => { statements: PartnerStatementView[]; unpaid: Record<string, number> }; members: unknown; statements: unknown };
      door.members = { requireMember: () => ({ entity: { entityId: 'ent_partner' } }) };
      door.statements = { statementsOf: () => ({ statements: [week], unpaid: { EUR: 0 } }) };
      const mine = door.myStatements({ role: 'partner' });
      expect(mine.statements).toEqual([{ statementId: 'st_1', weekStart: '2026-11-30', amount: 40, currency: 'EUR', paidAt: AT, paidReference: 'NL12INGB-0042' }]);
      expect(mine.unpaid).toEqual({ EUR: 0 });
      expect(JSON.stringify(mine)).not.toContain('Amina');
    });

    it('a fleet’s office reads why it is not offered in its own language — "SeeBuyGet staff stopped …" never English built on the server', () => {
      const door = Object.create(SbgController.prototype) as Record<string, unknown> & {
        carrierPapers: (did: string, actor: unknown, req?: unknown) => { notOffered: string[] };
        fleetDepartures: (did: string, actor: unknown, req?: unknown) => { notOffered?: string[] };
      };
      door.assertFleetSelf = () => undefined;
      door.managers = {
        get: () => ({ did: 'did:fleet:a', papers: {} }),
        papersOf: () => [],
        enforcedFor: () => [],
        coverOf: () => undefined,
        tradingBlocks: () => ['SeeBuyGet staff stopped Alpha Haulage'],
        tradingBlocksSaid: () => [said('refuse.fleetManager.block.stopped', { company: 'Alpha Haulage' })],
      };
      door.departures = { pricingCurrency: () => ({ currency: 'KES', assumed: false }), forFleet: () => [] };
      const sw = { headers: { 'x-sbg-lang': 'sw' } };
      const office = { role: 'fleet_manager', did: 'did:fleet:a' };
      expect(door.carrierPapers('did:fleet:a', office, sw).notOffered).toEqual(['Wafanyakazi wa SeeBuyGet wameisimamisha Alpha Haulage']);
      expect(door.fleetDepartures('did:fleet:a', office, sw).notOffered).toEqual(['Wafanyakazi wa SeeBuyGet wameisimamisha Alpha Haulage']);
      // Asked in English, or in no language: the English it always said.
      expect(door.carrierPapers('did:fleet:a', office).notOffered).toEqual(['SeeBuyGet staff stopped Alpha Haulage']);
      expect(door.fleetDepartures('did:fleet:a', office, { headers: { 'x-sbg-lang': 'en' } }).notOffered).toEqual(['SeeBuyGet staff stopped Alpha Haulage']);
    });
  });
});
