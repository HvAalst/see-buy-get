import { ToteService } from './tote.service';
import { PersistentMap, COUNT_RECHECK } from '../../foundation/store/persistent-map';
import { utcDaysAround } from './hub-people';
import { graiOf } from '../../foundation/gs1/gs1';
import { BagClosureService } from './bag-closure.service';
import type { MediaService } from './media.service';
import type { Tote } from './pudo.types';

/*
 * 2026-12-09 — THE BAGS KEPT IN LISTS (hub plan part 9). Held to here: after every kind of act on a bag, each list a hub reads —
 * the bags at a place, one by its number or GRAI, the places taken on a floor, the bags coming to a hub, the bags held for room —
 * gives exactly what reading every bag gives; and a list's count, made as records are written, is checked and put right.
 */
describe('the bags kept in lists (hub plan part 9)', () => {
  const HUB = 'MDP-A';
  const OTHER = 'MDP-B';
  const SHOP = 'did:shop:1';
  const hubs = new Set([HUB, OTHER]);
  let totes: ToteService;

  beforeEach(() => {
    totes = new ToteService();
  });

  // The rules as MdpService read them from every bag before (spaceOf, bagsComingTo, letWaitingGo).
  const all = () => totes.list();
  const onFloor = (at: string) => all().filter((t) => t.locationId === at && (t.status === 'filling' || t.status === 'available' || t.status === 'claimed')).length;
  const hubOfBag = (t: Tote) => (t.toHubId ? t.toHubId : t.destinationNodeId && hubs.has(t.destinationNodeId) ? t.destinationNodeId : undefined);
  const coming = (hub: string) => all().filter((t) => !t.waitsForRoom && (t.status === 'available' || t.status === 'claimed' || t.status === 'in_transit') && t.locationId !== hub && hubOfBag(t) === hub).length;
  const waiting = (hub: string) => all().filter((t) => t.waitsForRoom?.hubId === hub && t.status === 'available').length;

  /** Every list against a full read, for every place the bags have been. */
  const same = () => {
    const places = new Set([HUB, OTHER, SHOP, ...all().map((t) => t.locationId)]);
    for (const p of places) {
      expect(totes.atLocation(p).map((t) => t.code)).toEqual(all().filter((t) => t.locationId === p).sort((a, b) => a.code.localeCompare(b.code)).map((t) => t.code));
      expect(totes.list({ locationId: p }).map((t) => t.code)).toEqual(all().filter((t) => t.locationId === p).map((t) => t.code));
      expect(totes.onFloorAt(p)).toBe(onFloor(p));
      for (const to of [HUB, OTHER, 'zone-x']) {
        const first = all().find((t) => t.status === 'filling' && t.locationId === p && t.destinationNodeId === to && !t.throughTo && totes.fits(t, 'S'));
        expect(totes.findFilling(p, to, 'S')).toBe(first);
      }
    }
    for (const h of hubs) {
      expect(totes.comingCountTo(h)).toBe(coming(h));
      expect(totes.waitingCountFor(h)).toBe(waiting(h));
      // 2026-12-09 — the bags held for this hub, as an act at it lets them go (the owner's answer H1).
      expect(totes.waitingFor(h).map((t) => t.code)).toEqual(all().filter((t) => t.waitsForRoom?.hubId === h && t.status === 'available').map((t) => t.code));
      expect(totes.boundTo(h).map((t) => t.code)).toEqual(all().filter((t) => t.destinationNodeId === h || t.toHubId === h).map((t) => t.code));
    }
    expect(totes.allWaiting().map((t) => t.code)).toEqual(all().filter((t) => t.waitsForRoom && t.status === 'available').map((t) => t.code));
    for (const t of all()) {
      expect(totes.byCodeMaybe(t.code)).toBe(t);
      if (t.grai) expect(totes.byCodeMaybe(t.grai)?.code).toBe(t.code);
      expect(totes.byIdMaybe(t.toteId)).toBe(t); // 2026-12-09 — by its id (the weaknesses of 12-09, B)
    }
    // 2026-12-09 — the bags claimed or on the road, per driver claiming or carrying them (the weaknesses of 12-09, B).
    for (const d of ['did:driver:1', 'did:driver:2', 'did:driver:none']) {
      expect(totes.heldBy(d).map((t) => t.code)).toEqual(all().filter((t) => (t.status === 'claimed' || t.status === 'in_transit') && (t.claimedBy === d || t.carriedBy === d)).map((t) => t.code));
    }
  };

  it('stays what a full read gives through a bag’s whole life: filled, held, let go, claimed, carried, taken over, dropped, passed on', () => {
    const a = totes.assign(totes.register(HUB).code, OTHER, 'Hub B');
    const b = totes.assign(totes.register(HUB).code, 'zone-x', 'Zone X');
    const c = totes.assign(totes.register(SHOP).code, HUB, 'Hub A', { sealRequired: true });
    totes.register(HUB); // a flat empty bag: no place taken
    same();
    totes.add(a.code, 'P1', 'S');
    totes.add(b.code, 'P2', 'M');
    totes.add(c.code, 'P3', 'S');
    same();
    totes.markAvailable(a.code);
    totes.markAvailable(b.code);
    totes.pointTo(b.code, { toHubId: OTHER }); // a zone's bag given a hub
    same();
    totes.markWaiting(a.code, { hubId: OTHER, hubName: 'Hub B', since: new Date().toISOString() });
    same();
    totes.markWaiting(a.code, undefined);
    totes.markClaimed(a.code, 'did:driver:1');
    same();
    totes.unclaim(a.code);
    totes.markClaimed(a.code, 'did:driver:1');
    totes.load(a.code, 'BADGE-1', 'did:driver:1');
    totes.markAvailable(c.code);
    totes.load(c.code, 'BADGE-2');
    // 2026-12-09 — loaded across a hub's counter by a driver's pass, never claimed: carried by them all the same.
    const d = totes.assign(totes.register(HUB).code, OTHER, 'Hub B');
    totes.add(d.code, 'P4', 'S');
    totes.markAvailable(d.code);
    totes.load(d.code, 'BADGE-4', 'did:driver:2');
    same();
    totes.takeOver(a.code, 'did:driver:2', 'BADGE-3');
    totes.giveGrai(a.toteId, graiOf('6291234', 1, a.code));
    same();
    totes.empty(a.code, OTHER); // dropped at the hub it went to
    totes.passOn(c.code, HUB, OTHER, 'Hub B'); // a whole bag stood at a hub on the way, on to the next
    same();
    totes.redirectTo(b.code, { toHubId: HUB }, { at: new Date().toISOString(), fromId: OTHER, fromName: 'Hub B', toId: HUB, toName: 'Hub A', reason: 'hub_down' } as never);
    same();
  });

  it('a new bag is never given a number a bag has; a number nobody has finds nothing', () => {
    const t = totes.register(HUB);
    expect(totes.byCodeMaybe(t.code)?.toteId).toBe(t.toteId);
    expect(totes.byCodeMaybe('BAG-NOSUCH')).toBeUndefined();
    const codes = new Set(Array.from({ length: 50 }, () => totes.register(HUB).code));
    expect(codes.size).toBe(50);
    expect(codes.has(t.code)).toBe(false);
  });

  describe('a count made as records are written (StoreIndex.count)', () => {
    type R = { id: string; at?: string };
    const env = { worker: process.env.JEST_WORKER_ID, audit: process.env.GLOS_INDEX_AUDIT };
    afterEach(() => {
      process.env.JEST_WORKER_ID = env.worker;
      if (env.audit === undefined) delete process.env.GLOS_INDEX_AUDIT;
      else process.env.GLOS_INDEX_AUDIT = env.audit;
    });

    it('under the tests, a record changed in place and never set() fails the count, naming the index', () => {
      const map = new PersistentMap<string, R>('count-audit', { ephemeral: true });
      const at = map.indexBy('at', (r) => r.at);
      map.set('1', { id: '1', at: 'X' });
      map.set('2', { id: '2', at: 'X' });
      expect(at.count('X')).toBe(2);
      map.get('2')!.at = 'Y'; // changed in place, never set()
      expect(() => at.count('X')).toThrow(/Index "at" of "count-audit" counted 2 record\(s\) for "X" where a full read counts 1/);
    });

    it('outside them, the count is checked every so often against the records, and put right where it went wrong', () => {
      delete process.env.JEST_WORKER_ID;
      delete process.env.GLOS_INDEX_AUDIT;
      const map = new PersistentMap<string, R>('count-recheck', { ephemeral: true });
      const at = map.indexBy('at', (r) => r.at);
      map.set('1', { id: '1', at: 'X' });
      map.set('2', { id: '2', at: 'X' });
      map.get('2')!.at = 'Y';
      const counts = Array.from({ length: COUNT_RECHECK }, () => at.count('X'));
      expect(counts[0]).toBe(2); // not yet checked
      expect(counts[COUNT_RECHECK - 1]).toBe(1); // checked: put right
      expect(at.count('X')).toBe(1);
      expect(at.count('Y')).toBe(1); // re-filed where it is now
    });

    it('a lookup under several values gives each record once, in the store’s order', () => {
      const map = new PersistentMap<string, R>('any-order', { ephemeral: true });
      const at = map.indexBy('at', (r) => r.at);
      for (const [id, v] of [['1', 'B'], ['2', 'A'], ['3', 'C'], ['4', 'B']]) map.set(id, { id, at: v });
      expect(at.ofAny(['B', 'A', undefined, 'B']).map((r) => r.id)).toEqual(['1', '2', '4']);
      expect(at.ofAny([])).toEqual([]);
    });
  });

  it('a coded seal closes one bag while that bag travels, and may close another once it is received', () => {
    const media = { requireHeld: () => undefined, adopt: () => true, anchorBagTerminal: () => undefined } as unknown as MediaService;
    const closures = new BagClosureService(media, totes);
    const by = { did: 'did:shop:1', name: 'Amina', place: 'Duka One' };
    const step = { at: new Date().toISOString() };
    const bagWith = (parcelId: string) => {
      const t = totes.assign(totes.register(SHOP).code, HUB, 'Hub A');
      return totes.add(t.code, parcelId, 'S');
    };
    const first = bagWith('P1');
    closures.checkClose(first, by, by.did, { seal: 'KE 100', photoRef: 'ph1' })(step);
    const second = bagWith('P2');
    expect(() => closures.checkClose(second, by, by.did, { seal: 'KE-100', photoRef: 'ph2' })).toThrow(/closes another bag still on its way/);
    closures.checkReceipt(totes.requireByCode(first.code), { did: 'did:hub:a', name: 'Otieno', place: 'Hub A' }, 'did:hub:a', { sealNumber: 'KE 100', photoRef: 'ph3', asClosed: true })(step);
    expect(closures.checkClose(totes.requireByCode(second.code), by, by.did, { seal: 'KE 100', photoRef: 'ph4' })(step)).toMatchObject({ kind: 'seal' });
  });

  it('a day on any clock is read from the day before, the day and the day after in UTC', () => {
    expect(utcDaysAround('2026-12-08')).toEqual(['2026-12-07', '2026-12-08', '2026-12-09']);
    expect(utcDaysAround('2027-01-01')).toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
  });
});
