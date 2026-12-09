import { CHECK_IN_EXTRA_MOST, CHECK_IN_KEPT_DAYS, HubCheckInService, type BagCheckIn } from './hub-check-in.service';
import type { BagClosure } from './bag-closure.types';
import type { PersistentMap } from '../../foundation/store/persistent-map';

const closure = { closureId: 'c1', toteId: 't1', code: 'BAG-1', kind: 'seal', number: 'S-123', photoRef: 'p', parcels: ['P1', 'P2', 'P3'], closedAt: '2026-12-08T08:00:00Z', closedBy: { did: 'did:shop:1', name: 'Amina', place: 'Duka One' }, hash: 'h' } as BagClosure;

describe('a bag checked in parcel by parcel (hub plan part 4, D4)', () => {
  let svc: HubCheckInService;
  let n = 0;
  const bag = () => ({ code: `BAG-${++n}`, toteId: `t${n}` });
  beforeEach(() => {
    svc = new HubCheckInService();
  });

  it('opens with the bag’s list, its seal and who closed it', () => {
    const b = bag();
    const c = svc.open('MDP-1', b, ['P1', 'P2'], closure, 'Otieno');
    expect(c).toMatchObject({ mdpId: 'MDP-1', code: b.code, sealNumber: 'S-123', closedWith: 'seal', closedBy: { did: 'did:shop:1', place: 'Duka One' }, listed: ['P1', 'P2'], scanned: [], extra: [] });
    expect(svc.of('MDP-1').open.map((x) => x.checkInId)).toContain(c.checkInId);
    expect(svc.of('MDP-2').open.map((x) => x.checkInId)).not.toContain(c.checkInId);
  });

  it('counts a listed parcel once, records one not listed as extra, and closes with what is short', () => {
    const b = bag();
    svc.open('MDP-1', b, ['P1', 'P2', 'P3'], closure, 'Otieno');
    expect(svc.scan('MDP-1', b.code, 'p1', 'Otieno').found).toBe('listed');
    expect(svc.scan('MDP-1', b.code, 'P1', 'Otieno').found).toBe('again');
    expect(svc.scan('MDP-1', b.code, 'X9', 'Otieno').found).toBe('extra');
    expect(svc.scan('MDP-1', b.code, 'X9', 'Otieno').found).toBe('again');
    const closed = svc.close('MDP-1', b.code, 'Otieno');
    expect(closed).toMatchObject({ scanned: ['P1'], extra: ['X9'], short: ['P2', 'P3'], closedByName: 'Otieno' });
    expect(closed.complete).toBeUndefined();
    // Closed: no longer open, scanned or closed again.
    expect(() => svc.scan('MDP-1', b.code, 'P2', 'Otieno')).toThrow();
    expect(() => svc.close('MDP-1', b.code, 'Otieno')).toThrow();
    expect(svc.of('MDP-1').closed[0].checkInId).toBe(closed.checkInId);
  });

  it('closes by itself once every listed parcel is out and nothing extra — a sort counts as taking it out', () => {
    const b = bag();
    svc.open('MDP-1', b, ['P1', 'P2'], closure, 'Otieno');
    svc.scan('MDP-1', b.code, 'P1', 'Otieno');
    expect(svc.sorted('MDP-1', 'P2', 'Wanjiru')).toMatchObject({ complete: true, short: [], closedByName: 'Wanjiru' });
    // A parcel sorted at another hub, or listed in no open check-in, counts nothing.
    expect(svc.sorted('MDP-2', 'P1', 'x')).toBeUndefined();
  });

  it('keeps SeeBuyGet staff who received or sorted a bag marked as staff, and the hub’s own people unmarked (the staff-names sweep, 2026-12-08)', () => {
    const b = bag();
    const opened = svc.open('MDP-1', b, ['P1'], closure, { name: 'Amina Staff', byStaff: true });
    expect(opened).toMatchObject({ openedBy: 'Amina Staff', openedByStaff: true });
    expect(svc.sorted('MDP-1', 'P1', { name: 'Brian Staff', byStaff: true })).toMatchObject({ complete: true, closedByName: 'Brian Staff', closedByStaff: true });
    const own = bag();
    const theirs = svc.open('MDP-1', own, ['P2'], closure, 'Otieno');
    expect(theirs.openedByStaff).toBeUndefined();
    expect(svc.close('MDP-1', own.code, 'Wanjiru').closedByStaff).toBeUndefined();
  });

  it('keeps the driver who carried the bag, to be told of what is short (the owner on L82, 2026-12-08); none where nobody carried it', () => {
    const b = bag();
    expect(svc.open('MDP-1', b, ['P1'], closure, 'Otieno', Date.now(), 'did:driver:juma').carriedBy).toBe('did:driver:juma');
    expect(svc.close('MDP-1', b.code, 'Otieno')).toMatchObject({ carriedBy: 'did:driver:juma', short: ['P1'] });
    expect(svc.open('MDP-1', bag(), ['P2'], closure, 'Otieno')).not.toHaveProperty('carriedBy');
  });

  it('never closes by itself with an extra parcel in it: the hub closes it, and the closer is told', () => {
    const b = bag();
    svc.open('MDP-1', b, ['P1'], closure, 'Otieno');
    svc.scan('MDP-1', b.code, 'X1', 'Otieno');
    svc.sorted('MDP-1', 'P1', 'Otieno');
    expect(svc.openFor('MDP-1', b.code).closedAt).toBeUndefined();
  });

  it('records at most CHECK_IN_EXTRA_MOST parcels not on the list: a wrong bag scanned wholesale is refused past that', () => {
    const b = bag();
    svc.open('MDP-1', b, ['P1'], closure, 'Otieno');
    for (let i = 0; i < CHECK_IN_EXTRA_MOST; i += 1) svc.scan('MDP-1', b.code, `X${i}`, 'Otieno');
    expect(() => svc.scan('MDP-1', b.code, 'X-ONE-MORE', 'Otieno')).toThrow();
    // A listed parcel still counts.
    expect(svc.scan('MDP-1', b.code, 'P1', 'Otieno').found).toBe('listed');
  });

  it('lets a check-in go CHECK_IN_KEPT_DAYS after it closed, a day at a time and never by reading them all again — never an open one; past its age it is read as gone at once (the weaknesses of 12-09, B)', () => {
    const DAY = 86_400_000;
    const T0 = Date.parse('2026-10-01T10:00:00Z');
    const store = (svc as unknown as { checkIns: PersistentMap<string, BagCheckIn> }).checkIns;
    const old = bag();
    svc.open('MDP-1', old, ['P1'], closure, 'Otieno', T0); // the first let-go after a start reads them all, once
    const oldC = svc.close('MDP-1', old.code, 'Otieno', T0);
    const young = bag();
    svc.open('MDP-1', young, ['P2'], closure, 'Otieno', T0 + 5 * DAY);
    const youngC = svc.close('MDP-1', young.code, 'Otieno', T0 + 5 * DAY);
    const open = bag();
    svc.open('MDP-1', open, ['P3'], closure, 'Otieno', T0);
    const everyRead = jest.spyOn(store, 'values');
    // A minute past its age, no bag opened since: read as gone already — off the hub's list, nothing there to see to.
    const past = T0 + CHECK_IN_KEPT_DAYS * DAY + 60_000;
    expect(svc.loose('MDP-1', undefined, past).map((l) => l.checkIn.checkInId)).toEqual([youngC.checkInId]);
    expect(() => svc.seeTo('MDP-1', oldC.checkInId, 'P1', 'Wanjiru', past)).toThrow();
    expect(svc.sorted('MDP-1', 'P1', 'Wanjiru', past)).toBeUndefined();
    expect(store.get(oldC.checkInId)?.found).toBeUndefined();
    // Let go on a later day, as a bag is opened: only the days come past the age are read.
    svc.open('MDP-1', bag(), ['P4'], closure, 'Otieno', T0 + (CHECK_IN_KEPT_DAYS + 1) * DAY);
    expect(store.has(oldC.checkInId)).toBe(false);
    expect(store.has(youngC.checkInId)).toBe(true);
    expect(svc.openFor('MDP-1', open.code).listed).toEqual(['P3']);
    expect(everyRead).not.toHaveBeenCalled();
    everyRead.mockRestore();
  });

  it('refuses a bag with no open check-in at this hub', () => {
    const b = bag();
    svc.open('MDP-1', b, ['P1'], closure, 'Otieno');
    expect(() => svc.scan('MDP-2', b.code, 'P1', 'x')).toThrow();
    expect(() => svc.openFor('MDP-1', 'NO-SUCH')).toThrow();
  });
});
