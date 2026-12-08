import { CHECK_IN_EXTRA_MOST, HubCheckInService } from './hub-check-in.service';
import type { BagClosure } from './bag-closure.types';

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

  it('refuses a bag with no open check-in at this hub', () => {
    const b = bag();
    svc.open('MDP-1', b, ['P1'], closure, 'Otieno');
    expect(() => svc.scan('MDP-2', b.code, 'P1', 'x')).toThrow();
    expect(() => svc.openFor('MDP-1', 'NO-SUCH')).toThrow();
  });
});
