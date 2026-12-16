import { ShopStaffService } from './shop-staff.service';
import { COUNTED, dayAndHour, detailAt, hubMay, tallyDay } from './hub-people';
import { HUB_MOST_PEOPLE } from './hub-level';
import { STAFF_KEY_PREFIX } from './shop-staff.types';
import type { AgentService } from './agent.service';
import type { AuthService } from '../../foundation/auth/auth.service';
import type { MdpService } from './mdp.service';
import type { PersonService } from './person.service';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';

/*
 * 2026-12-08 — A HUB'S PEOPLE (hub plan part 7; the owner answered D6, D7 and D8 "a"). Held to here: roles — owner, supervisor,
 * clerk, a role absent a clerk's; a supervisor adds and takes out clerks only; only the owner gives a role; how many a hub may add
 * by its level (3, 10, 200), nobody taken out when it drops; and the counts per person per day — parcels received, sorted and
 * loaded, on the hub's clock, per hour at a standard hub and per bay at a sort centre — read by the owner and supervisors, a
 * clerk's own to them, never holding an act of SeeBuyGet staff or another hub's.
 */
const HUB_DID = 'did:hub:central';
const OTHER_DID = 'did:hub:other';
const NOW = Date.parse('2026-12-08T09:30:00Z'); // 12:30 in Nairobi

describe('a hub’s people (hub plan part 7)', () => {
  let level: 'thin' | 'standard' | 'sort_centre';
  let svc: ShopStaffService;
  let phone = 0;

  beforeEach(() => {
    level = 'thin';
    const hubs = [
      { mdpId: 'MDP-1', did: HUB_DID, name: 'Central Sort', stopBays: { 'did:shop:north': 'Bay 4', 'did:shop:south': 'Bay 10' } },
      { mdpId: 'MDP-2', did: OTHER_DID, name: 'Other Hub' },
    ];
    svc = new ShopStaffService(
      { get: () => ({ shopName: 'A shop' }) } as unknown as AgentService,
      { settledAt: () => undefined, findByDid: (did: string) => ({ personDid: did, phoneHash: `hash-of-${did}` }) } as unknown as PersonService,
      { revokeAll: () => undefined, mintActorToken: () => ({ access_token: 't' }) } as unknown as AuthService,
      {
        registerPeople: () => undefined,
        list: () => hubs,
        byDid: (did: string) => hubs.find((h) => h.did === did),
        require: (id: string) => hubs.find((h) => h.mdpId === id),
        levelOf: () => ({ level }),
        clockOfHub: () => 'Africa/Nairobi',
        bayOf: (hub: { stopBays?: Record<string, string> }, id: string) => hub.stopBays?.[id],
      } as unknown as MdpService,
    );
  });

  const add = (name: string, role?: 'supervisor' | 'clerk', as: 'owner' | 'supervisor' = 'owner', did = HUB_DID) => {
    phone += 1;
    return svc.invite(did, { phone: `+25471${String(1000000 + phone)}`, name, ...(role ? { role } : {}) }, 'the owner', NOW, 'hub', as);
  };
  /** Added, and working the floor: their sign-in as the hub's session mints it. */
  const working = (name: string, role?: 'supervisor' | 'clerk', did = HUB_DID): IntrospectionResult => {
    const m = add(name, role, 'owner', did);
    const members = (svc as unknown as { members: Map<string, Record<string, unknown>> }).members;
    const rec = members.get(m.memberId)!;
    rec.personDid = `did:person:${name}`;
    rec.joinedAt = new Date(NOW).toISOString();
    members.set(m.memberId, rec);
    return { active: true, role: 'mdp', did, actorName: name, personDid: `did:person:${name}`, revocationKey: `${STAFF_KEY_PREFIX}${m.memberId}` } as IntrospectionResult;
  };
  const ownerOf = (did = HUB_DID): IntrospectionResult => ({ active: true, role: 'mdp', did }) as IntrospectionResult;
  const at = (iso: string) => Date.parse(iso);

  describe('roles (D6)', () => {
    it('a person added with no role is a clerk; the owner may add a supervisor; only the owner may', () => {
      expect(add('Otieno')).toMatchObject({ role: 'clerk' });
      expect(add('Achieng', 'supervisor')).toMatchObject({ role: 'supervisor' });
      expect(() => add('Baraka', 'supervisor', 'supervisor')).toThrow(/A supervisor adds clerks/);
      expect(add('Chebet', 'clerk', 'supervisor')).toMatchObject({ role: 'clerk' });
    });

    it('a shop’s people have no role, whatever is sent', () => {
      const m = svc.invite('did:shop:x', { phone: '+254712000001', name: 'Wanjiru', role: 'supervisor' }, 'the owner', NOW);
      expect(m.role).toBeUndefined();
    });

    it('tells who is signed in: the owner, or a person in their role as it stands now — nobody for another hub or a person taken out', () => {
      const boss = working('Achieng', 'supervisor');
      const clerk = working('Otieno');
      expect(svc.hubHandOf(ownerOf())).toBe('owner');
      expect(svc.hubHandOf(boss)).toBe('supervisor');
      expect(svc.hubHandOf(clerk)).toBe('clerk');
      expect(svc.hubHandOf({ ...clerk, did: OTHER_DID })).toBeUndefined();
      expect(svc.hubHandOf({ active: true, role: 'operator' } as IntrospectionResult)).toBeUndefined();
      const memberId = clerk.revocationKey!.slice(STAFF_KEY_PREFIX.length);
      svc.setRole(HUB_DID, memberId, 'supervisor');
      expect(svc.hubHandOf(clerk)).toBe('supervisor');
      svc.remove(HUB_DID, memberId, 'the owner', NOW);
      expect(svc.hubHandOf(clerk)).toBeUndefined();
    });

    it('what each role may do: a supervisor the list, the cut-offs, the people and everybody’s counts — the roles only the owner', () => {
      expect(['setCutOffs', 'managePeople', 'readAllCounts', 'setRoles'].map((a) => hubMay('owner', a as never))).toEqual([true, true, true, true]);
      expect(['setCutOffs', 'managePeople', 'readAllCounts', 'setRoles'].map((a) => hubMay('supervisor', a as never))).toEqual([true, true, true, false]);
      expect(['setCutOffs', 'managePeople', 'readAllCounts', 'setRoles'].map((a) => hubMay('clerk', a as never))).toEqual([false, false, false, false]);
      // 2026-12-10 — the hub's clock and its wall screens' hour: its owner's alone, as the roles are.
      expect(['setClock', 'setWallHour'].map((a) => [hubMay('owner', a as never), hubMay('supervisor', a as never), hubMay('clerk', a as never)])).toEqual([[true, false, false], [true, false, false]]);
      expect(hubMay(undefined, 'setCutOffs')).toBe(false);
    });

    it('a supervisor takes out clerks, never a supervisor — themselves neither; the owner takes out anybody', () => {
      const boss = add('Achieng', 'supervisor');
      const other = add('Baraka', 'supervisor');
      const clerk = add('Otieno');
      expect(() => svc.remove(HUB_DID, other.memberId, 'Achieng', NOW, 'supervisor')).toThrow(/Only the hub’s owner takes out a supervisor/);
      expect(() => svc.remove(HUB_DID, boss.memberId, 'Achieng', NOW, 'supervisor')).toThrow(/Only the hub’s owner/);
      expect(svc.remove(HUB_DID, clerk.memberId, 'Achieng', NOW, 'supervisor')).toMatchObject({ state: 'removed' });
      expect(svc.remove(HUB_DID, other.memberId, 'the owner', NOW)).toMatchObject({ state: 'removed' });
    });

    it('a role is given to one of this hub’s people still there, and to nobody else', () => {
      const elsewhere = add('Juma', undefined, 'owner', OTHER_DID);
      expect(() => svc.setRole(HUB_DID, elsewhere.memberId, 'supervisor')).toThrow(/No such person/);
      const gone = add('Kamau');
      svc.remove(HUB_DID, gone.memberId, 'the owner', NOW);
      expect(() => svc.setRole(HUB_DID, gone.memberId, 'supervisor')).toThrow(/No such person/);
    });
  });

  describe('how many (D7)', () => {
    it('by level: 3, 10, 200 — counted working or asked, and said with the number', () => {
      expect(HUB_MOST_PEOPLE).toEqual({ thin: 3, standard: 10, sort_centre: 200 });
      for (const name of ['A', 'B', 'C']) add(name);
      expect(() => add('D')).toThrow(/can add 3 people/);
      level = 'standard';
      for (const name of ['D', 'E', 'F', 'G', 'H', 'I', 'J']) add(name);
      expect(() => add('K')).toThrow(/can add 10 people/);
      level = 'sort_centre';
      expect(add('K')).toMatchObject({ name: 'K' });
    });

    it('nobody is taken out when the level drops: only a new one is refused', () => {
      level = 'standard';
      for (const name of ['A', 'B', 'C', 'D', 'E']) add(name);
      level = 'thin';
      expect(() => add('F')).toThrow(/can add 3 people/);
      expect(svc.list(HUB_DID).filter((r) => r.state === 'invited')).toHaveLength(5);
    });

    it('a person taken out frees a place', () => {
      const first = add('A');
      add('B');
      add('C');
      svc.remove(HUB_DID, first.memberId, 'the owner', NOW);
      expect(add('D')).toMatchObject({ name: 'D' });
    });
  });

  /*
   * 2026-12-15 — WHAT THE HUB EARNED AND WAS PAID, FOR A SUPERVISOR ITS OWNER LETS SEE IT (E9): off by default, one by one, taken
   * back; a clerk never; kept on the hub's own lines of who did what.
   */
  describe('a supervisor let see the hub’s pay (E9, 2026-12-15)', () => {
    const memberOf = (who: IntrospectionResult) => who.revocationKey!.slice(STAFF_KEY_PREFIX.length);

    it('off by default; let in one by one by the owner, taken back — and the owner reads it always, a clerk never', () => {
      const boss = working('Achieng', 'supervisor');
      const other = working('Baraka', 'supervisor');
      const clerk = working('Otieno');
      expect(svc.readsEarnings(ownerOf())).toBe(true);
      expect([boss, other, clerk].map((w) => svc.readsEarnings(w))).toEqual([false, false, false]);
      expect(svc.setSeesEarnings(HUB_DID, memberOf(boss), true, ownerOf(), NOW)).toMatchObject({ seesEarnings: true });
      expect([boss, other, clerk].map((w) => svc.readsEarnings(w))).toEqual([true, false, false]);
      expect(svc.setSeesEarnings(HUB_DID, memberOf(boss), false, ownerOf(), NOW).seesEarnings).toBeFalsy();
      expect(svc.readsEarnings(boss)).toBe(false);
      // Nobody else's sign-in, and never SeeBuyGet staff.
      expect(svc.readsEarnings({ active: true, role: 'operator' } as IntrospectionResult)).toBe(false);
      expect(svc.readsEarnings(ownerOf(OTHER_DID))).toBe(true);
    });

    it('refused before anything is written: a clerk, a person not yet working, another hub’s; made a clerk, it goes', () => {
      const clerk = working('Otieno');
      expect(() => svc.setSeesEarnings(HUB_DID, memberOf(clerk), true, ownerOf(), NOW)).toThrow(/Otieno is a clerk/);
      const asked = add('Wanjiru', 'supervisor');
      expect(() => svc.setSeesEarnings(HUB_DID, asked.memberId, true, ownerOf(), NOW)).toThrow(/Wanjiru/);
      const elsewhere = working('Juma', 'supervisor', OTHER_DID);
      expect(() => svc.setSeesEarnings(HUB_DID, memberOf(elsewhere), true, ownerOf(), NOW)).toThrow(/No such person/);
      expect([clerk, elsewhere].map((w) => svc.readsEarnings(w))).toEqual([false, false]);
      // Let in, then made a clerk: the view goes with the role, and made a supervisor again it is off until said.
      const boss = working('Achieng', 'supervisor');
      svc.setSeesEarnings(HUB_DID, memberOf(boss), true, ownerOf(), NOW);
      svc.setRole(HUB_DID, memberOf(boss), 'clerk');
      expect(svc.readsEarnings(boss)).toBe(false);
      svc.setRole(HUB_DID, memberOf(boss), 'supervisor');
      expect(svc.readsEarnings(boss)).toBe(false);
    });

    it('each grant and take-back is on the hub’s own lines of who did what, under the person — once, where something changed', () => {
      const boss = working('Achieng', 'supervisor');
      svc.setSeesEarnings(HUB_DID, memberOf(boss), true, ownerOf(), NOW);
      svc.setSeesEarnings(HUB_DID, memberOf(boss), true, ownerOf(), NOW + 60_000);
      svc.setSeesEarnings(HUB_DID, memberOf(boss), false, ownerOf(), NOW + 120_000);
      const lines = svc.floorLog(ownerOf()).filter((a) => a.ref === 'Achieng');
      expect(lines.map((a) => a.act)).toEqual(['took back a supervisor’s view of what the hub earned and was paid', 'let a supervisor see what the hub earned and was paid']);
    });
  });

  describe('“Who did what”, line by line (the owner’s answer H4, 2026-12-09)', () => {
    it('the owner reads every line; a supervisor the lines of whoever is a clerk now — never their own, another supervisor’s or the owner’s; a clerk none', () => {
      const boss = working('Achieng', 'supervisor');
      const other = working('Baraka', 'supervisor');
      const clerk = working('Otieno');
      const note = (who: IntrospectionResult, ref: string, minute: number) => svc.note(who, 'registerTote', ref, {}, NOW + minute * 60_000);
      note(clerk, 'BAG-C', 1);
      note(boss, 'BAG-S', 2);
      note(other, 'BAG-O', 3);
      note(ownerOf(), 'BAG-H', 4);
      note(working('Elsewhere', 'clerk', OTHER_DID), 'BAG-X', 5);
      const refs = (who: IntrospectionResult) => svc.floorLog(who).map((a) => a.ref);
      expect(refs(ownerOf())).toEqual(['BAG-H', 'BAG-O', 'BAG-S', 'BAG-C']);
      expect(refs(boss)).toEqual(['BAG-C']);
      expect(refs(other)).toEqual(['BAG-C']);
      expect(() => svc.floorLog(clerk)).toThrow(/a supervisor the clerks’ lines/);
      expect(() => svc.floorLog({ active: true, role: 'operator' } as IntrospectionResult)).toThrow(/a supervisor the clerks’ lines/);
      // A role changed counts at once: Baraka made a clerk — Achieng reads Baraka's lines now, and Baraka reads none.
      svc.setRole(HUB_DID, other.revocationKey!.slice(STAFF_KEY_PREFIX.length), 'clerk');
      expect(refs(boss)).toEqual(['BAG-O', 'BAG-C']);
      expect(() => svc.floorLog(other)).toThrow(/a supervisor the clerks’ lines/);
    });

    it('a supervisor reads no line whose person cannot be told — kept before people were named on the record', () => {
      const boss = working('Achieng', 'supervisor');
      const clerk = working('Otieno');
      svc.note(clerk, 'registerTote', 'BAG-C', {}, NOW);
      const log = (svc as unknown as { log: Map<string, Record<string, unknown>> }).log;
      for (const [k, a] of [...log.entries()]) {
        const { memberId: _gone, ...kept } = a;
        void _gone;
        log.set(k, kept);
      }
      expect(svc.floorLog(boss)).toEqual([]);
      expect(svc.floorLog(ownerOf()).map((a) => a.ref)).toEqual(['BAG-C']);
    });
  });

  describe('counts per person per day (D8)', () => {
    const act = (who: IntrospectionResult | undefined, handler: string, answer: unknown, iso: string) => svc.note(who, handler, undefined, {}, at(iso), answer);

    it('counts parcels received, sorted and loaded from what each act moved, under who did it', () => {
      const clerk = working('Otieno');
      act(clerk, 'dropBag', { emptied: ['P1', 'P2', 'P3'] }, '2026-12-08T05:10:00Z');
      act(clerk, 'scanArrival', { already: false, parcelId: 'P9' }, '2026-12-08T05:20:00Z');
      act(clerk, 'scanArrival', { already: true, parcelId: 'P9' }, '2026-12-08T05:21:00Z');
      act(clerk, 'sortParcel', { parcelId: 'P1', bay: 'Bay 4' }, '2026-12-08T06:00:00Z');
      act(clerk, 'sortParcel', { parcelId: 'P2', aside: { code: 'X', why: 'no bag' } }, '2026-12-08T06:01:00Z');
      act(clerk, 'loadBag', { tote: { destinationNodeId: 'did:shop:north' }, moved: ['P1', 'P5'] }, '2026-12-08T07:00:00Z');
      act(ownerOf(), 'sortParcel', { parcelId: 'P3' }, '2026-12-08T07:30:00Z');
      // Not counted: an act the record keeps but that moves no parcel (a new bag), and a shop's.
      act(clerk, 'registerTote', { code: 'BAG-1' }, '2026-12-08T07:40:00Z');
      level = 'thin';
      const view = svc.peopleCounts(ownerOf(), 'MDP-1', undefined, NOW);
      expect(view).toMatchObject({ mdpId: 'MDP-1', level: 'thin', day: '2026-12-08', clock: 'Africa/Nairobi', detail: 'day', onlyYours: false });
      expect(view.people).toEqual([
        { name: '', owner: true, you: true, received: 0, sorted: 1, loaded: 0 },
        { name: 'Otieno', role: 'clerk', received: 4, sorted: 1, loaded: 2 },
      ]);
    });

    it('the day and the hours are on the hub’s clock: 22:30 UTC is the next morning in Nairobi', () => {
      const clerk = working('Otieno');
      act(clerk, 'sortParcel', { parcelId: 'P1' }, '2026-12-07T20:59:00Z'); // 23:59 on the 7th there
      act(clerk, 'sortParcel', { parcelId: 'P2' }, '2026-12-07T21:00:00Z'); // 00:00 on the 8th there
      level = 'standard';
      const today = svc.peopleCounts(ownerOf(), 'MDP-1', undefined, NOW);
      expect(today.people[0]).toMatchObject({ sorted: 1, hours: [{ hour: 0, received: 0, sorted: 1, loaded: 0 }] });
      const before = svc.peopleCounts(ownerOf(), 'MDP-1', '2026-12-07', NOW);
      expect(before.people[0]).toMatchObject({ sorted: 1, hours: [{ hour: 23, sorted: 1 }] });
      expect(dayAndHour('2026-12-07T21:00:00Z', 'Africa/Nairobi')).toEqual({ day: '2026-12-08', hour: 0 });
    });

    it('fine by level: the day’s totals, per hour, per hour and bay', () => {
      const clerk = working('Otieno');
      act(clerk, 'sortParcel', { parcelId: 'P1', bay: 'Bay 4' }, '2026-12-08T06:00:00Z');
      act(clerk, 'sortParcel', { parcelId: 'P2', bay: 'Bay 10' }, '2026-12-08T06:30:00Z');
      act(clerk, 'sortParcel', { parcelId: 'P3' }, '2026-12-08T07:00:00Z');
      act(clerk, 'loadBag', { tote: { destinationNodeId: 'did:shop:south' }, moved: ['P2'] }, '2026-12-08T08:00:00Z');
      expect(detailAt('thin')).toBe('day');
      level = 'thin';
      expect(svc.peopleCounts(ownerOf(), 'MDP-1', undefined, NOW).people[0]).not.toHaveProperty('hours');
      level = 'standard';
      const standard = svc.peopleCounts(ownerOf(), 'MDP-1', undefined, NOW).people[0];
      expect(standard.hours).toEqual([
        { hour: 9, received: 0, sorted: 2, loaded: 0 },
        { hour: 10, received: 0, sorted: 1, loaded: 0 },
        { hour: 11, received: 0, sorted: 0, loaded: 1 },
      ]);
      expect(standard).not.toHaveProperty('bays');
      level = 'sort_centre';
      expect(svc.peopleCounts(ownerOf(), 'MDP-1', undefined, NOW).people[0].bays).toEqual([
        { bay: '', sorted: 1, loaded: 0 },
        { bay: 'Bay 4', sorted: 1, loaded: 0 },
        { bay: 'Bay 10', sorted: 1, loaded: 1 },
      ]);
    });

    it('the owner and supervisors read everybody’s; a clerk reads their own', () => {
      const boss = working('Achieng', 'supervisor');
      const clerk = working('Otieno');
      const other = working('Baraka');
      act(clerk, 'sortParcel', { parcelId: 'P1' }, '2026-12-08T06:00:00Z');
      act(other, 'sortParcel', { parcelId: 'P2' }, '2026-12-08T06:00:00Z');
      act(boss, 'sortParcel', { parcelId: 'P3' }, '2026-12-08T06:00:00Z');
      expect(svc.peopleCounts(boss, 'MDP-1', undefined, NOW).people.map((p) => [p.name, Boolean(p.you)])).toEqual([['Achieng', true], ['Baraka', false], ['Otieno', false]]);
      const mine = svc.peopleCounts(clerk, 'MDP-1', undefined, NOW);
      expect(mine).toMatchObject({ onlyYours: true });
      expect(mine.people).toEqual([{ name: 'Otieno', role: 'clerk', you: true, received: 0, sorted: 1, loaded: 0 }]);
    });

    it('never another hub’s acts, never staff’s, and nobody but this hub’s own reads them', () => {
      const clerk = working('Otieno');
      const elsewhere = working('Juma', undefined, OTHER_DID);
      act(elsewhere, 'sortParcel', { parcelId: 'P1' }, '2026-12-08T06:00:00Z');
      act({ active: true, role: 'operator', actorName: 'Staff Person' } as IntrospectionResult, 'sortParcel', { parcelId: 'P2' }, '2026-12-08T06:00:00Z');
      act(clerk, 'sortParcel', { parcelId: 'P3' }, '2026-12-08T06:00:00Z');
      const view = svc.peopleCounts(ownerOf(), 'MDP-1', undefined, NOW);
      expect(view.people.map((p) => p.name)).toEqual(['Otieno']);
      expect(JSON.stringify(view)).not.toMatch(/Staff Person|Juma/);
      expect(() => svc.peopleCounts(elsewhere, 'MDP-1', undefined, NOW)).toThrow(/not one of this place’s people/);
      expect(() => svc.peopleCounts({ active: true, role: 'operator' } as IntrospectionResult, 'MDP-1', undefined, NOW)).toThrow(/not one of this place’s people/);
    });

    it('a day after today, or not a day, is refused', () => {
      expect(() => svc.peopleCounts(ownerOf(), 'MDP-1', '2026-12-09', NOW)).toThrow(/up to today/);
      expect(() => svc.peopleCounts(ownerOf(), 'MDP-1', '8 Dec', NOW)).toThrow(/up to today/);
      expect(svc.peopleCounts(ownerOf(), 'MDP-1', '2026-12-01', NOW).people).toEqual([]);
    });

    it('somebody taken out keeps the counts of what they did, under their name', () => {
      const clerk = working('Otieno');
      act(clerk, 'sortParcel', { parcelId: 'P1' }, '2026-12-08T06:00:00Z');
      svc.remove(HUB_DID, clerk.revocationKey!.slice(STAFF_KEY_PREFIX.length), 'the owner', NOW);
      expect(svc.peopleCounts(ownerOf(), 'MDP-1', undefined, NOW).people).toEqual([expect.objectContaining({ name: 'Otieno', sorted: 1 })]);
    });

    it('counts only the acts it names, and a record kept before counts were counts as nothing', () => {
      expect(Object.keys(COUNTED).sort()).toEqual(['dropBag', 'loadBag', 'scanArrival', 'sortParcel']);
      expect(tallyDay([{ at: '2026-12-08T06:00:00Z', staff: true, memberId: 'ssm_1' }], '2026-12-08', 'UTC').size).toBe(0);
    });
  });
});
