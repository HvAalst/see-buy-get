import type { HubArrivalView } from './hub-arrival.types';
import { arrivalShown, byOf, checkInShown, floorHandOf, handOf, nobodyNamed, transferShown } from './hub-floor-shown';
import type { HubTransfer } from './hub-transfer.types';
import type { HubCheckInView } from './pudo.types';

/*
 * 2026-12-08 — A HUB'S FLOOR AS THE HUB READS IT (the staff-names sweep, family B): what was done on its floor, when and how many,
 * with its own people's names — never the name of SeeBuyGet staff who stood in, which staff alone read; the record untouched.
 */
describe('a hub’s floor as the hub reads it', () => {
  const AT = '2026-12-08T10:00:00.000Z';

  describe('who did it, as it is written', () => {
    it('marks staff where an operator is signed in, and nobody else', () => {
      expect(floorHandOf({ role: 'operator', actorName: ' Amina Staff ' }, 'Bulk Hub')).toEqual({ name: 'Amina Staff', byStaff: true });
      expect(floorHandOf({ role: 'mdp', actorName: 'Otieno' }, 'Bulk Hub')).toEqual({ name: 'Otieno' });
      // The hub's own sign-in names nobody: the hub's name, and no mark.
      expect(floorHandOf({ role: 'mdp' }, 'Bulk Hub')).toEqual({ name: 'Bulk Hub' });
      expect(handOf('  Wanjiru ')).toEqual({ name: 'Wanjiru' });
      expect(handOf({ name: 'Amina', byStaff: false })).toEqual({ name: 'Amina' });
      expect(byOf({ name: 'Amina', byStaff: true })).toEqual({ by: 'Amina', byStaff: true });
      expect(byOf('Otieno')).toEqual({ by: 'Otieno' });
    });
  });

  describe('an arrival', () => {
    const view = (byStaff: boolean): HubArrivalView =>
      ({
        arrivalId: 'arr_1',
        mdpId: 'mdp_1',
        hubName: 'Bulk Hub',
        vendorId: 'v_1',
        storeName: 'Bulk Store',
        parcels: [],
        unitKind: 'pallet',
        units: 2,
        expectedOn: '2026-12-08',
        state: 'received',
        createdAt: AT,
        scannedCount: 1,
        received: { at: AT, by: byStaff ? 'Amina Staff' : 'Otieno', ...(byStaff ? { byStaff: true } : {}), units: 2, note: 'Wrap torn' },
        finished: { at: AT, by: byStaff ? 'Amina Staff' : 'Otieno', ...(byStaff ? { byStaff: true } : {}), missing: [] },
        missed: { at: AT, by: byStaff ? 'Amina Staff' : 'Otieno', ...(byStaff ? { byStaff: true } : {}) },
        emptiesBack: { units: 2, at: AT, by: byStaff ? 'Amina Staff' : 'Otieno', ...(byStaff ? { byStaff: true } : {}) },
        withdrawn: { at: AT, by: 'Store Clerk' },
      }) as HubArrivalView;

    it('leaves the name of staff who stood in out of every act, and says staff did it', () => {
      const record = view(true);
      const shown = arrivalShown(record);
      expect(JSON.stringify(shown)).not.toContain('Amina Staff');
      expect(shown.received).toEqual({ at: AT, byStaff: true, units: 2, note: 'Wrap torn' });
      expect(shown.finished).toEqual({ at: AT, byStaff: true, missing: [] });
      expect(shown.missed).toEqual({ at: AT, byStaff: true });
      expect(shown.emptiesBack).toEqual({ units: 2, at: AT, byStaff: true });
      // The record itself is untouched: staff read it whole.
      expect(record.received?.by).toBe('Amina Staff');
    });

    it('keeps the hub’s own people’s names', () => {
      const shown = arrivalShown(view(false));
      expect([shown.received?.by, shown.finished?.by, shown.missed?.by, shown.emptiesBack?.by]).toEqual(['Otieno', 'Otieno', 'Otieno', 'Otieno']);
    });

    it('takes nobody’s name nor side for a reader who needs only what and when', () => {
      expect(nobodyNamed({ at: AT, by: 'Otieno', byStaff: true, units: 2 })).toEqual({ at: AT, units: 2 });
    });
  });

  describe('a handover from another country', () => {
    const transfer = (byStaff: boolean): HubTransfer => ({
      transferId: 'htr_1',
      mdpId: 'mdp_1',
      hubName: 'Sofia Central Hub',
      country: 'BG',
      bagCode: 'BAG-1',
      fromCountry: 'NL',
      parcels: ['P1'],
      released: { driverDid: 'did:driver:ivo', driverName: 'Ivo', badgeId: 'B-1', at: AT },
      received: { by: byStaff ? 'Amina Staff' : 'Petar', ...(byStaff ? { byStaff: true as const } : {}), at: AT, sealKind: 'photo', asClosed: true },
      exceptions: [{ note: 'Corner torn', at: AT, by: byStaff ? 'Amina Staff' : 'Petar', ...(byStaff ? { byStaff: true as const } : {}) }],
      passedOnWhole: false,
      onward: [],
    });

    it('says staff took it over and said what was wrong, never who of staff', () => {
      const record = transfer(true);
      const shown = transferShown(record);
      expect(JSON.stringify(shown)).not.toContain('Amina Staff');
      expect(shown.received).toEqual({ byStaff: true, at: AT, sealKind: 'photo', asClosed: true });
      expect(shown.exceptions).toEqual([{ note: 'Corner torn', at: AT, byStaff: true }]);
      expect(shown.released.driverName).toBe('Ivo');
      expect(record.received.by).toBe('Amina Staff');
    });

    it('keeps the hub’s own person who took it over', () => {
      const shown = transferShown(transfer(false));
      expect(shown.received.by).toBe('Petar');
      expect(shown.exceptions[0].by).toBe('Petar');
    });
  });

  describe('a bag’s check-in', () => {
    const checkIn = (staff: boolean): HubCheckInView => ({
      checkInId: 'ci_1',
      code: 'BAG-1',
      fromPlace: 'Grachten Winkel',
      fromName: 'Closer Person',
      listed: ['P1'],
      scanned: ['P1'],
      extra: [],
      openedAt: AT,
      openedBy: staff ? 'Amina Staff' : 'Otieno',
      ...(staff ? { openedByStaff: true } : {}),
      checkedAt: AT,
      checkedBy: staff ? 'Brian Staff' : 'Wanjiru',
      ...(staff ? { checkedByStaff: true } : {}),
      short: [],
      complete: true,
    });

    it('leaves out staff who received or sorted the bag, and whoever closed it elsewhere — keeps the place', () => {
      const record = checkIn(true);
      const shown = checkInShown(record);
      const text = JSON.stringify(shown);
      for (const name of ['Amina Staff', 'Brian Staff', 'Closer Person']) expect(text).not.toContain(name);
      expect(shown).toMatchObject({ fromPlace: 'Grachten Winkel', openedByStaff: true, checkedByStaff: true, openedAt: AT, checkedAt: AT });
      expect(record.openedBy).toBe('Amina Staff');
    });

    it('keeps the hub’s own people’s names', () => {
      const shown = checkInShown(checkIn(false));
      expect(shown).toMatchObject({ openedBy: 'Otieno', checkedBy: 'Wanjiru', fromPlace: 'Grachten Winkel' });
      expect(shown).not.toHaveProperty('fromName');
    });
  });
});
