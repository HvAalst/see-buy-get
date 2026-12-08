import type { DepotArrival } from './depot-arrival.service';
import type { DepotRegister, DepotVisit, EmptyDepot, GateMove, YardProfile } from './empty-depot.service';
import { arrivalShown, entryShown, gateBookShown, handShown, profileShown, registerShown, visitShown, yardReaderOf } from './yard-shown';

/*
 * 2026-12-08 — A YARD AS EACH READER READS IT (the staff-names sweep, family D, yards): staff whole; the yard its own people's
 * names and never a name of SeeBuyGet staff; anybody else (another company, a fleet, a haulier) no person's name at all. The side
 * stays with each record, and the record itself is never changed.
 */
describe('a yard as each reader reads it', () => {
  const AT = '2026-12-08T10:00:00.000Z';

  describe('who is reading', () => {
    it('staff by the sign-in; the yard by its own company; anybody else otherwise', () => {
      expect(yardReaderOf({ role: 'operator' }, 'ent_yard', undefined)).toBe('staff');
      // Staff stay staff even where a company is named beside them.
      expect(yardReaderOf({ role: 'operator' }, 'ent_yard', 'ent_yard')).toBe('staff');
      expect(yardReaderOf({ role: 'entity_admin' }, 'ent_yard', 'ent_yard')).toBe('yard');
      expect(yardReaderOf({ role: 'business' }, 'ent_yard', 'ent_haulier')).toBe('other');
      expect(yardReaderOf({ role: 'fleet_manager' }, 'ent_yard', 'did:fleet')).toBe('other');
      // No company on the sign-in is nobody's yard.
      expect(yardReaderOf({ role: 'business' }, 'ent_yard', undefined)).toBe('other');
      expect(yardReaderOf(undefined, 'ent_yard', undefined)).toBe('other');
    });
  });

  const visit = (over: Partial<DepotVisit> = {}): DepotVisit => ({ byId: 'ent_haulier', byName: 'Kilindini Hauliers', found: 'nothing', at: AT, answeredAt: AT, answeredBy: 'Gate', ...over });
  const entry = (over: Partial<EmptyDepot & { visits: DepotVisit[]; profile: YardProfile }> = {}) => ({
    entityId: 'ent_yard',
    placeLabel: 'Athi River empty yard',
    country: 'KE',
    saidAt: AT,
    saidBy: 'Gate',
    confirmedAt: AT,
    confirmedBy: 'Gate',
    visits: [visit()],
    profile: { lines: ['Maersk'], services: [], lifting: [], trade: [], saidAt: AT, saidBy: 'Gate' },
    saidCount: 1,
    ...over,
  });

  describe('an entry in the finder', () => {
    it('staff read it whole', () => {
      const staffDid = entry({ saidBy: 'Amina Staff', saidByStaff: true });
      expect(entryShown(staffDid, 'staff')).toEqual(staffDid);
    });

    it('the yard reads its own people by name, and never a name of staff', () => {
      const own = entryShown(entry(), 'yard');
      expect(own).toMatchObject({ saidBy: 'Gate', confirmedBy: 'Gate', visits: [expect.objectContaining({ answeredBy: 'Gate' })], profile: { saidBy: 'Gate' } });
      const bySt = entryShown(
        entry({
          saidBy: 'Amina Staff',
          saidByStaff: true,
          confirmedBy: 'Amina Staff',
          confirmedByStaff: true,
          closedAt: AT,
          closedBy: 'Amina Staff',
          closedByStaff: true,
          visits: [visit({ answeredBy: 'Amina Staff', answeredByStaff: true })],
          profile: { lines: [], services: [], lifting: [], trade: [], saidAt: AT, saidBy: 'Amina Staff', saidByStaff: true },
        }),
        'yard',
      );
      expect(JSON.stringify(bySt)).not.toContain('Amina Staff');
      // The side stays, so the screen says "SeeBuyGet staff" in its reader's language; the dates stay.
      expect(bySt).toMatchObject({ saidByStaff: true, confirmedByStaff: true, closedByStaff: true, saidAt: AT, confirmedAt: AT, closedAt: AT });
      expect(bySt.visits?.[0]).toMatchObject({ answeredByStaff: true, answeredAt: AT });
      expect(bySt.profile).toMatchObject({ saidByStaff: true, lines: [] });
    });

    it('anybody else reads no person’s name at all — the yard’s people are not theirs — and the visiting company’s name stays', () => {
      const other = entryShown(entry({ closedAt: AT, closedBy: 'Gate' }), 'other');
      expect(JSON.stringify(other)).not.toContain('Gate');
      expect(other).not.toHaveProperty('saidBy');
      expect(other).not.toHaveProperty('confirmedBy');
      expect(other).not.toHaveProperty('closedBy');
      expect(other.visits?.[0]).not.toHaveProperty('answeredBy');
      expect(other.profile).not.toHaveProperty('saidBy');
      expect(other).toMatchObject({ placeLabel: 'Athi River empty yard', saidAt: AT, confirmedAt: AT, saidCount: 1, visits: [{ byName: 'Kilindini Hauliers', answeredAt: AT }] });
      const staffDid = entryShown(entry({ saidBy: 'Amina Staff', saidByStaff: true }), 'other');
      expect(staffDid).toMatchObject({ saidByStaff: true });
      expect(JSON.stringify(staffDid)).not.toContain('Amina Staff');
    });

    it('is a copy: the record keeps every name', () => {
      const record = entry({ saidBy: 'Amina Staff', saidByStaff: true });
      entryShown(record, 'other');
      entryShown(record, 'yard');
      expect(record.saidBy).toBe('Amina Staff');
      expect(record.visits[0].answeredBy).toBe('Gate');
      expect(record.profile.saidBy).toBe('Gate');
    });

    it('an entry with no accounts and no offer is shown without inventing either', () => {
      const bare: EmptyDepot = { entityId: 'ent_yard', placeLabel: 'Juja', country: 'KE', saidAt: AT, saidBy: 'Gate' };
      expect(entryShown(bare, 'other')).toEqual({ entityId: 'ent_yard', placeLabel: 'Juja', country: 'KE', saidAt: AT });
      expect(entryShown(bare, 'yard')).toEqual(bare);
    });
  });

  describe('the register and the gate book (the yard and staff read them)', () => {
    const move = (over: Partial<GateMove> = {}): GateMove => ({ id: 'gm_1', dir: 'in', containerNo: 'CSQU3054383', at: AT, by: 'Gate', condition: 'sound', photoRefs: [], ...over });
    const register = (staff: boolean): DepotRegister => ({
      entityId: 'ent_yard',
      placeLabel: 'Athi River empty yard',
      country: 'KE',
      closed: false,
      said: [
        { containerNo: 'CSQU3054383', at: AT, by: 'Gate' },
        { containerNo: 'TGHU7654320', at: AT, by: 'Amina Staff', ...(staff ? { byStaff: true as const } : {}) },
      ],
      derived: [],
      inbound: [],
      inBoth: 0,
      stock: [],
      gate: [move(), move({ id: 'gm_2', by: 'Amina Staff', ...(staff ? { byStaff: true as const } : {}) })],
      profile: { lines: [], services: [], lifting: [], trade: [], saidAt: AT, saidBy: 'Amina Staff', ...(staff ? { saidByStaff: true as const } : {}) },
      basis: 'b',
      status: 'confirmed',
      visits: [visit({ answeredBy: 'Amina Staff', ...(staff ? { answeredByStaff: true as const } : {}) })],
      answered90: 1,
      confirmedAt: AT,
      confirmedBy: 'Amina Staff',
      ...(staff ? { confirmedByStaff: true as const } : {}),
    });

    it('the yard reads its own people and "SeeBuyGet staff" where staff stood in; staff read it whole', () => {
      const r = registerShown(register(true), 'yard');
      expect(JSON.stringify(r)).not.toContain('Amina Staff');
      expect(r.said.map((s) => [s.containerNo, s.by, s.byStaff])).toEqual([
        ['CSQU3054383', 'Gate', undefined],
        ['TGHU7654320', undefined, true],
      ]);
      expect(r.gate.map((m) => [m.id, m.by, m.byStaff])).toEqual([
        ['gm_1', 'Gate', undefined],
        ['gm_2', undefined, true],
      ]);
      expect(r).toMatchObject({ confirmedByStaff: true, confirmedAt: AT, profile: { saidByStaff: true }, visits: [{ answeredByStaff: true }] });
      expect(r).not.toHaveProperty('confirmedBy');
      expect(registerShown(register(true), 'staff')).toEqual(register(true));
    });

    it('an unmarked name is the yard’s own, and stays for the yard (nothing is backfilled)', () => {
      const r = registerShown(register(false), 'yard');
      expect(r.said[1].by).toBe('Amina Staff');
      expect(r.confirmedBy).toBe('Amina Staff');
    });

    it('the gate book, one month of it', () => {
      const book = { month: '2026-12', months: ['2026-12'], moves: [move(), move({ id: 'gm_2', by: 'Amina Staff', byStaff: true })] };
      const shown = gateBookShown(book, 'yard');
      expect(shown.moves.map((m) => m.by)).toEqual(['Gate', undefined]);
      expect(shown.moves[1].byStaff).toBe(true);
      expect(shown).toMatchObject({ month: '2026-12', months: ['2026-12'] });
      expect(gateBookShown(book, 'staff')).toEqual(book);
      expect(book.moves[1].by).toBe('Amina Staff');
    });

    it('one hand, one visit, one offer at a time', () => {
      expect(handShown({ by: 'Amina Staff', byStaff: true as const }, 'yard')).toEqual({ byStaff: true });
      expect(handShown({ by: 'Gate' }, 'other')).toEqual({});
      expect(visitShown(visit(), 'yard')).toMatchObject({ answeredBy: 'Gate' });
      expect(profileShown({ lines: [], services: [], lifting: [], trade: [], saidAt: AT, saidBy: 'Gate' }, 'other')).not.toHaveProperty('saidBy');
    });
  });

  describe('a visit announced to a yard', () => {
    const arrival = (over: Partial<DepotArrival> = {}): DepotArrival => ({
      id: 'arr_1',
      yardId: 'ent_yard',
      yardLabel: 'Athi River empty yard',
      byId: 'ent_haulier',
      byName: 'Naivasha Hauliers',
      purpose: 'collect',
      truckPlate: 'KCA 123X',
      at: AT,
      state: 'accepted',
      askedAt: AT,
      answeredAt: AT,
      answeredBy: 'Gate',
      ...over,
    });

    it('the haulier reads the answer and when, never who at the yard gave it, nor who of staff', () => {
      expect(arrivalShown(arrival(), 'other')).not.toHaveProperty('answeredBy');
      const staffDid = arrivalShown(arrival({ answeredBy: 'Amina Staff', answeredByStaff: true }), 'other');
      expect(staffDid).toMatchObject({ state: 'accepted', answeredAt: AT, answeredByStaff: true, byName: 'Naivasha Hauliers' });
      expect(JSON.stringify(staffDid)).not.toContain('Amina Staff');
    });

    it('the yard reads its own people, and not staff; staff read it whole', () => {
      expect(arrivalShown(arrival(), 'yard')).toMatchObject({ answeredBy: 'Gate' });
      expect(arrivalShown(arrival({ answeredBy: 'Amina Staff', answeredByStaff: true }), 'yard')).not.toHaveProperty('answeredBy');
      expect(arrivalShown(arrival({ answeredBy: 'Amina Staff', answeredByStaff: true }), 'staff')).toMatchObject({ answeredBy: 'Amina Staff' });
      // An announced visit not yet answered carries no name to take out.
      expect(arrivalShown(arrival({ state: 'asked', answeredAt: undefined, answeredBy: undefined }), 'other')).toMatchObject({ state: 'asked' });
    });
  });
});
