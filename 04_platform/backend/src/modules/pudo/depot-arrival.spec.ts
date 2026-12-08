import { ARRIVAL_AHEAD_DAYS, DepotArrivalService } from './depot-arrival.service';
import type { EmptyDepot, EmptyDepotService } from './empty-depot.service';
import type { EntityService } from '../../foundation/entity/entity.service';
import type { NotificationService } from './notification.service';

/**
 * 2026-12-02 — a professional yard, part 3: a haulier announces a visit, the yard accepts or declines, the gate ticks
 * it off. What these tests defend: nothing is written before it can be refused, the yard answers once, a visit belongs
 * to whoever announced it, and no box moves because a visit was ticked off.
 */
describe('a visit announced to a yard', () => {
  const T0 = Date.parse('2026-12-02T08:00:00Z');
  const HOUR = 3_600_000;
  const DAY = 24 * HOUR;
  let arrivals: DepotArrivalService;
  let yards: Record<string, EmptyDepot>;
  let told: Array<{ to: string; kind: string; title: string; body: string; link?: string }>;
  const haulier = { id: 'ent_haulier', name: 'Kilindini Hauliers' };
  const fleet = { id: 'did:glos:fleet:rift', name: 'Rift Valley Hauliers' };
  const coming = (over: Record<string, unknown> = {}) => ({ purpose: 'collect', typeCode: '45g1', releaseRef: ' REL-7781 ', truckPlate: 'kca 123x', driverName: 'Juma', at: new Date(T0 + DAY).toISOString(), ...over });

  beforeEach(() => {
    told = [];
    yards = {
      ent_yard: { entityId: 'ent_yard', placeLabel: 'Athi River empty yard', country: 'KE', saidAt: '', saidBy: 'Amina' },
      ent_shut: { entityId: 'ent_shut', placeLabel: 'Old yard', country: 'KE', saidAt: '', saidBy: 'Amina', closedAt: '2026-11-01T00:00:00.000Z' },
    };
    arrivals = new DepotArrivalService(
      { of: (id: string) => yards[id] } as unknown as EmptyDepotService,
      { find: (id: string) => ({ did: `did:glos:company:${id}` }) } as unknown as EntityService,
      { notify: async (to: string, n: { kind: string; title: string; body: string; link?: string }) => void told.push({ to, kind: n.kind, title: n.title, body: n.body, link: n.link }) } as unknown as NotificationService,
    );
  });

  it('is kept under the announcer’s name with the truck, the time and the type, and the yard is told', () => {
    const a = arrivals.announce('ent_yard', haulier, coming(), T0);
    expect(a).toMatchObject({ yardId: 'ent_yard', yardLabel: 'Athi River empty yard', byId: 'ent_haulier', byName: 'Kilindini Hauliers', purpose: 'collect', typeCode: '45G1', releaseRef: 'REL-7781', truckPlate: 'KCA 123X', driverName: 'Juma', at: '2026-12-03T08:00:00.000Z', state: 'asked', askedAt: '2026-12-02T08:00:00.000Z' });
    expect(a.id).toMatch(/^arr_/);
    expect(a.typeLabel).toMatch(/^40ft/);
    expect(told).toEqual([
      { to: 'did:glos:company:ent_yard', kind: 'yard_arrival', title: 'Kilindini Hauliers announces a visit to your yard', body: 'Kilindini Hauliers wants to come to Athi River empty yard on 2026-12-03 with truck KCA 123X. Open your yard to accept or decline.', link: '/?go=yard' },
    ]);
    expect(arrivals.forYard('ent_yard', T0)).toHaveLength(1);
    expect(arrivals.forWho('ent_haulier', T0)).toHaveLength(1);
    expect(arrivals.forWho('ent_other', T0)).toEqual([]);
  });

  it('is refused whole — nothing kept, nobody told — for each thing that can say no', () => {
    expect(() => arrivals.announce('ent_nowhere', haulier, coming(), T0)).toThrow(/has not said it holds empties/);
    expect(() => arrivals.announce('ent_shut', haulier, coming(), T0)).toThrow(/no longer holds empties/);
    expect(() => arrivals.announce('ent_yard', { id: 'ent_yard', name: 'Athi River Empties' }, coming(), T0)).toThrow(/your own yard/);
    expect(() => arrivals.announce('ent_yard', haulier, coming({ purpose: 'look' }), T0)).toThrow(/why the truck is coming/);
    expect(() => arrivals.announce('ent_yard', haulier, coming({ typeCode: '45GI' }), T0)).toThrow(/container type 45GI/);
    expect(() => arrivals.announce('ent_yard', haulier, coming({ truckPlate: '  ' }), T0)).toThrow(/plate of the truck/);
    expect(() => arrivals.announce('ent_yard', haulier, coming({ at: 'tomorrow' }), T0)).toThrow(/when the truck will be there/);
    expect(() => arrivals.announce('ent_yard', haulier, coming({ at: new Date(T0 - 1).toISOString() }), T0)).toThrow(/already passed/);
    expect(() => arrivals.announce('ent_yard', haulier, coming({ at: new Date(T0 + ARRIVAL_AHEAD_DAYS * DAY + 1).toISOString() }), T0)).toThrow(/at most 30 days ahead/);
    expect(arrivals.forYard('ent_yard', T0)).toEqual([]);
    expect(told).toEqual([]);
    // The last day it may be announced for is allowed; a type and a reference are not required.
    expect(arrivals.announce('ent_yard', haulier, { purpose: 'return', truckPlate: 'KBZ 9', at: new Date(T0 + ARRIVAL_AHEAD_DAYS * DAY).toISOString() }, T0)).toMatchObject({ purpose: 'return', state: 'asked' });
  });

  it('the yard answers once: yes or no with its reason, and the announcer is told — a company in its bell, a fleet in the Fleet app’s', () => {
    const a = arrivals.announce('ent_yard', haulier, coming(), T0);
    const b = arrivals.announce('ent_yard', fleet, coming({ truckPlate: 'KDA 7' }), T0);
    told.length = 0;
    expect(arrivals.answer('ent_yard', a.id, { accept: true, reason: 'ignored on a yes' }, 'Gate', T0 + HOUR)).toMatchObject({ state: 'accepted', answeredBy: 'Gate', answeredAt: '2026-12-02T09:00:00.000Z' });
    expect(arrivals.forYard('ent_yard', T0)[0]).not.toHaveProperty('reason');
    const no = arrivals.answer('ent_yard', b.id, { accept: false, reason: ' No 45G1 left this week ' }, 'Gate', T0 + HOUR);
    expect(no).toMatchObject({ state: 'declined', reason: 'No 45G1 left this week', closedAt: '2026-12-02T09:00:00.000Z' });
    expect(told.map((x) => [x.to, x.kind, x.title, x.link])).toEqual([
      ['did:glos:company:ent_haulier', 'yard_arrival_answered', 'Athi River empty yard expects your truck', '/?go=yard'],
      ['did:glos:fleet:rift', 'yard_arrival_answered', 'Athi River empty yard declined your visit', '/?go=sites'],
    ]);
    // Once: a second answer is refused and changes nothing.
    expect(() => arrivals.answer('ent_yard', a.id, { accept: false }, 'Gate')).toThrow(/already answered/);
    expect(() => arrivals.answer('ent_yard', b.id, { accept: true }, 'Gate')).toThrow(/already answered/);
    expect(arrivals.forWho('ent_haulier', T0)[0].state).toBe('accepted');
    expect(told).toHaveLength(2);
    // Another yard cannot answer for this one: to it, there is no such visit.
    const c = arrivals.announce('ent_yard', haulier, coming({ truckPlate: 'KCC 1' }), T0);
    expect(() => arrivals.answer('ent_other', c.id, { accept: true }, 'Gate')).toThrow(/no such visit/);
    expect(() => arrivals.done('ent_other', a.id)).toThrow(/no such visit/);
  });

  // 2026-12-08 — the staff-names sweep, yards: staff answering for the yard is kept with the answer, so no door names them (yard-shown.ts).
  it('an answer staff gave for the yard says so; the yard’s own answer does not; the told words name nobody', () => {
    const a = arrivals.announce('ent_yard', haulier, coming(), T0);
    const b = arrivals.announce('ent_yard', haulier, coming({ truckPlate: 'KDA 7' }), T0);
    told.length = 0;
    expect(arrivals.answer('ent_yard', a.id, { accept: true }, { name: 'Amina Staff', byStaff: true }, T0 + HOUR)).toMatchObject({ answeredBy: 'Amina Staff', answeredByStaff: true });
    expect(arrivals.answer('ent_yard', b.id, { accept: true }, 'Gate', T0 + HOUR)).not.toHaveProperty('answeredByStaff');
    expect(arrivals.forWho('ent_haulier', T0).find((x) => x.id === a.id)).toMatchObject({ answeredByStaff: true });
    expect(told).toHaveLength(2);
    expect(JSON.stringify(told)).not.toContain('Amina Staff');
  });

  it('the gate ticks off only a visit the yard accepted', () => {
    const a = arrivals.announce('ent_yard', haulier, coming(), T0);
    expect(() => arrivals.done('ent_yard', a.id, T0)).toThrow(/accepted can be ticked off/);
    arrivals.answer('ent_yard', a.id, { accept: true }, 'Gate', T0);
    expect(arrivals.done('ent_yard', a.id, T0 + DAY)).toMatchObject({ state: 'done', closedAt: '2026-12-03T08:00:00.000Z' });
    expect(() => arrivals.done('ent_yard', a.id, T0 + DAY)).toThrow(/accepted can be ticked off/);
  });

  it('a gate move may be made only for a visit this yard accepted', () => {
    const a = arrivals.announce('ent_yard', haulier, coming(), T0);
    expect(() => arrivals.requireAccepted('ent_yard', a.id)).toThrow(/accepted can be ticked off/);
    arrivals.answer('ent_yard', a.id, { accept: true }, 'Gate', T0);
    expect(() => arrivals.requireAccepted('ent_other', a.id)).toThrow(/no such visit/);
    expect(() => arrivals.requireAccepted('ent_yard', a.id)).not.toThrow();
    arrivals.done('ent_yard', a.id, T0);
    expect(() => arrivals.requireAccepted('ent_yard', a.id)).toThrow(/accepted can be ticked off/);
  });

  it('the announcer calls its own visit off while it is ahead; nobody else’s, and never one that is over', () => {
    const a = arrivals.announce('ent_yard', haulier, coming(), T0);
    told.length = 0;
    expect(() => arrivals.cancel(a.id, 'did:glos:fleet:rift', T0)).toThrow(/no such visit/);
    expect(() => arrivals.cancel('arr_nothing', 'ent_haulier', T0)).toThrow(/no such visit/);
    expect(arrivals.forYard('ent_yard', T0)[0].state).toBe('asked');
    expect(arrivals.cancel(a.id, 'ent_haulier', T0 + HOUR)).toMatchObject({ state: 'cancelled', closedAt: '2026-12-02T09:00:00.000Z' });
    expect(told).toEqual([expect.objectContaining({ to: 'did:glos:company:ent_yard', kind: 'yard_arrival', title: 'Kilindini Hauliers called off a visit' })]);
    expect(() => arrivals.cancel(a.id, 'ent_haulier', T0)).toThrow(/already over/);
    expect(() => arrivals.answer('ent_yard', a.id, { accept: true }, 'Gate')).toThrow(/already answered/);
    // An accepted visit may still be called off; a declined or a done one may not.
    const b = arrivals.announce('ent_yard', haulier, coming({ truckPlate: 'KBB 2' }), T0);
    arrivals.answer('ent_yard', b.id, { accept: true }, 'Gate', T0);
    expect(arrivals.cancel(b.id, 'ent_haulier', T0).state).toBe('cancelled');
    const c = arrivals.announce('ent_yard', haulier, coming({ truckPlate: 'KCC 3' }), T0);
    arrivals.answer('ent_yard', c.id, { accept: false }, 'Gate', T0);
    expect(() => arrivals.cancel(c.id, 'ent_haulier', T0)).toThrow(/already over/);
  });

  it('what is still ahead comes first, soonest first; a visit nobody ticked off reads as missed a day after its time, and is never stored so', () => {
    const late = arrivals.announce('ent_yard', haulier, coming({ truckPlate: 'LATE 1', at: new Date(T0 + 3 * DAY).toISOString() }), T0);
    const soon = arrivals.announce('ent_yard', haulier, coming({ truckPlate: 'SOON 1', at: new Date(T0 + DAY).toISOString() }), T0);
    const over = arrivals.announce('ent_yard', haulier, coming({ truckPlate: 'OVER 1', at: new Date(T0 + 2 * DAY).toISOString() }), T0);
    arrivals.answer('ent_yard', over.id, { accept: false }, 'Gate', T0);
    expect(arrivals.forYard('ent_yard', T0).map((a) => a.truckPlate)).toEqual(['SOON 1', 'LATE 1', 'OVER 1']);
    arrivals.answer('ent_yard', soon.id, { accept: true }, 'Gate', T0);
    // A day after its time, exactly: not yet missed. The moment after: missed, and listed among what is over.
    expect(arrivals.forYard('ent_yard', T0 + 2 * DAY).find((a) => a.id === soon.id)?.missed).toBeUndefined();
    const after = arrivals.forYard('ent_yard', T0 + 2 * DAY + 1);
    expect(after.find((a) => a.id === soon.id)).toMatchObject({ state: 'accepted', missed: true });
    expect(after.map((a) => a.truckPlate)).toEqual(['LATE 1', 'OVER 1', 'SOON 1']);
    expect(arrivals.forYard('ent_yard', T0).find((a) => a.id === soon.id)?.missed).toBeUndefined();
    // It can still be ticked off late: the truck did come.
    expect(arrivals.done('ent_yard', soon.id, T0 + 3 * DAY)).toMatchObject({ state: 'done' });
    expect(arrivals.done.length).toBeGreaterThan(0);
    expect(late.state).toBe('asked');
  });
});
