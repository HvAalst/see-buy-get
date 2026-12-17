import { readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';
import { AgentService } from './agent.service';
import { ParcelService } from './parcel.service';
import { RoutePlanService } from './route-plan.service';
import { dayOn } from './shop-closure';
import { ShopHoursService } from './shop-hours.service';
import type { Agent, Parcel } from './pudo.types';

/*
 * 2026-12-17 (R) — EVERY WRITE OF A PARCEL'S PLAN OR ITS SHOP TELLS ITS RECEIVER OF A CLOSURE (common practice: one write path for a state
 * that has a side effect). Once a parcel is born, its plan and the shop it goes to are kept through ParcelService.notePlan — the first
 * plan through keepPlan — and only those tell ShopHoursService.tellPlanned, which tells the receiver of a parcel on its way that its shop
 * will be closed the day it is due. Two paths did not: a pickup shop changed for a parcel whose plan was made before plans were kept stop
 * by stop, and an estimate made again by the late sweep without a new "it will be late". Both do now; the guard below fails on a new one.
 */

const DAY = 86_400_000;
const HOUR = 3_600_000;

let seq = 0;
function shopIn(svc: AgentService): Agent {
  seq += 1;
  const a = {
    agentId: `agt_r4_${seq}`,
    did: `did:glos:r4shop${seq}`,
    vaultRef: 'v',
    shopName: `Duka R${seq}`,
    zone: 'Nairobi',
    country: 'KE',
    location: { lat: -1.28, lng: 36.82 },
    locatedBy: 'pin',
    landmark: 'by the road',
    openState: 'open',
    shelf: { rows: 3, cols: 3 },
    pricePerParcel: 0.5,
    equipment: ['MAN'],
    deviceImei: `IMEI-R${seq}`,
    requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true },
    equipmentDepositPaid: false,
    status: 'ACTIVE',
    lastPingAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  } as Agent;
  (svc as unknown as { agents: { set(k: string, v: Agent): void } }).agents.set(a.did, a);
  return a;
}

/**
 * ParcelService's own notePlan, keepPlan's listener and noteClosureTold, on a stand-in holding the parcels: what is written is counted.
 * The real ShopHoursService and RoutePlanService register themselves on it as they do on the real one.
 */
function world() {
  const agents = new AgentService(...(Array.from({ length: 10 }, () => ({})) as unknown as ConstructorParameters<typeof AgentService>));
  const listed: Parcel[] = [];
  const written: string[] = [];
  const proto = ParcelService.prototype as unknown as Record<string, unknown>;
  const parcels = {
    logger: { warn: () => undefined },
    get: (id: string) => listed.find((p) => p.parcelId === id)!,
    list: (f: { status?: string } = {}) => listed.filter((p) => !f.status || p.status === f.status),
    persist: (p: Parcel) => void written.push(p.parcelId),
    receiverOf: (p: Parcel) => ({ hash: p.receiverPhoneHash }),
    notePlan: proto.notePlan,
    planKept: proto.planKept,
    registerOnPlan: proto.registerOnPlan,
    registerRouteKeeper: proto.registerRouteKeeper,
    noteClosureTold: proto.noteClosureTold,
    changePickupShop: proto.changePickupShop,
  } as unknown as ParcelService;
  const persons = { findByDid: () => undefined, findByHash: (h: string) => ({ personDid: `did:person:${h}` }) };
  const bell: Array<{ to: string; kind: string; link?: string; title: string }> = [];
  const notifications = { notify: async (to: string, n: { kind: string; link?: string; title: string }) => (bell.push({ to, kind: n.kind, link: n.link, title: n.title }), {}) };
  new ShopHoursService(agents, parcels, persons as never, notifications as never);
  return { agents, parcels, listed, written, bell };
}

/**
 * A closure of `shop` from today for two days: it covers the next 24 hours whatever the hour. 2026-12-17 — the days on the shop's own
 * clock, as shop-closure.ts now reads them (late in a European evening it is already tomorrow in Nairobi).
 */
function closedTodayAndTomorrow(agents: AgentService, shop: Agent) {
  const now = Date.now();
  const zone = agents.clockOf(shop, now);
  return agents.planClosure(shop.did, { from: dayOn(now, zone), to: dayOn(now + DAY, zone) }, now);
}

describe('every write of a parcel’s plan or shop tells its receiver of a closure (R, 2026-12-17)', () => {
  it('a pickup shop changed for a parcel whose plan was made before plans were kept stop by stop: its receiver told the new shop is closed the day it is due', () => {
    const { agents, parcels, listed, written, bell } = world();
    const own = shopIn(agents);
    const chosen = shopIn(agents);
    // Planned before its parcel was on its way to it: nobody due there then, nobody told then.
    const closure = closedTodayAndTomorrow(agents, chosen);
    const due = new Date(Date.now() + 6 * HOUR).toISOString();
    // A plan with a date but no `at`: the keeper has nothing to move, and before, only the record was written.
    listed.push({ parcelId: 'R4-OLD', destAgentDid: own.did, status: 'On_Bus', receiverPhoneHash: 'h-amina', plan: { hops: [], mdpRouted: false, pickupReadyAt: due, plannedAt: due } } as unknown as Parcel);
    parcels.changePickupShop('R4-OLD', chosen.did, 'buyer');
    expect(listed[0].destAgentDid).toBe(chosen.did);
    expect(bell).toEqual([{ to: 'did:person:h-amina', kind: 'parcel_shop_closure', link: '/?parcel=R4-OLD', title: expect.stringContaining(chosen.shopName) }]);
    expect(listed[0].closureToldFor).toEqual([closure.closureId]);
    expect(written).toContain('R4-OLD');
  });

  it('a pickup shop changed for a parcel with a kept plan: its plan’s last stop moved and kept in one write, its receiver told once', () => {
    const { agents, parcels, listed, written, bell } = world();
    const own = shopIn(agents);
    const chosen = shopIn(agents);
    new RoutePlanService(parcels, { registerRouteKeeper: () => undefined, require: () => { throw new Error('no hub'); } } as never, {} as never, agents);
    closedTodayAndTomorrow(agents, chosen);
    const due = new Date(Date.now() + 6 * HOUR).toISOString();
    const hop = (a: Agent) => ({ type: 'pudo' as const, id: a.did, label: a.shopName, zone: a.zone });
    listed.push({ parcelId: 'R4-KEPT', destAgentDid: own.did, status: 'At_PUDO', receiverPhoneHash: 'h-baraka', plan: { hops: [hop(shopIn(agents)), hop(own)], mdpRouted: false, pickupReadyAt: due, plannedAt: due, at: 0 } } as unknown as Parcel);
    parcels.changePickupShop('R4-KEPT', chosen.did, 'buyer');
    expect(listed[0].plan!.hops[1].id).toBe(chosen.did);
    expect(listed[0].plan!.offPlan).toEqual([expect.objectContaining({ reason: 'shop_closed', took: chosen.did })]);
    // One write for the one act (the keeper changes the plan in place; its caller keeps it), and one for the closure it was told of.
    expect(written.filter((id) => id === 'R4-KEPT')).toHaveLength(2);
    expect(bell.map((b) => b.link)).toEqual(['/?parcel=R4-KEPT']);
  });

  it('the late sweep’s estimate made again, not said late again: kept, and its receiver told when it falls on a day its shop is closed', () => {
    const { agents, parcels, listed, written, bell } = world();
    const at = shopIn(agents);
    const dest = shopIn(agents);
    closedTodayAndTomorrow(agents, dest);
    const now = Date.now();
    const routing = { planJourney: () => ({ pickupReadyAt: new Date(now + 2 * HOUR).toISOString() }), hubEnd: () => undefined };
    const keeper = new RoutePlanService(parcels, { registerRouteKeeper: () => undefined, require: () => { throw new Error('no hub'); } } as never, routing as never, agents);
    const hop = (a: Agent) => ({ type: 'pudo' as const, id: a.did, label: a.shopName, zone: a.zone });
    // Promised two hours ago, told late half an hour ago: two hours from now is late, yet not RETELL hours later than it was told.
    const told = new Date(now - 30 * 60_000).toISOString();
    listed.push({ parcelId: 'R4-LATE', destAgentDid: dest.did, status: 'At_PUDO', receiverPhoneHash: 'h-neema', plan: { hops: [hop(at), hop(dest)], mdpRouted: false, pickupReadyAt: new Date(now - 2 * HOUR).toISOString(), plannedAt: told, at: 0, expectedAt: told, lateTold: told } } as unknown as Parcel);
    expect(keeper.sweepStuck(now)).toBe(0);
    expect(listed[0].plan!.expectedAt).toBe(new Date(now + 2 * HOUR).toISOString());
    expect(listed[0].plan!.lateTold).toBe(told);
    expect(written).toContain('R4-LATE');
    expect(bell.map((b) => [b.to, b.kind, b.link])).toEqual([['did:person:h-neema', 'parcel_shop_closure', '/?parcel=R4-LATE']]);
  });
});

/* ------------------------------------------------------------------------------------------------------------- the guard -- */

const SRC = join(__dirname, '..', '..');

function sources(dir: string = SRC, out: Array<{ file: string; lines: string[] }> = []): Array<{ file: string; lines: string[] }> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) sources(p, out);
    else if (e.name.endsWith('.ts') && !e.name.endsWith('.spec.ts')) out.push({ file: relative(SRC, p).split('\\').join('/'), lines: readFileSync(p, 'utf8').split(/\r?\n/) });
  }
  return out;
}

/** A line that writes a parcel's plan, a field of it, or the shop it goes to. */
const WRITES: RegExp[] = [
  /\.destAgentDid\s*=(?!=)/,
  /\.plan\s*=(?!=)/,
  /\bplan!?\.(hops|at|expectedAt|pickupReadyAt|heading|offPlan|lateTold|paid|pricedVia|mdpRouted|plannedAt)\s*(=(?!=)|\?\?=)/,
  /\.plan!?\.\w+\s*(=(?!=)|\?\?=)/,
  /delete\s+[\w.!?]*\bplan!?\.\w+/,
  /Object\.assign\(\s*[\w.!?]*\bplan\b/,
  /Object\.assign\([^)]*\{[^}]*\b(plan|destAgentDid)\s*:/,
  /\{\s*\.\.\.\w*[Pp](arcel)?\w*\s*,[^}]*\b(plan|destAgentDid)\s*:/,
];
/** Kept through the one function: notePlan, or keepPlan for the first plan (which tells through planKept itself). */
const KEEPS = /\b(notePlan|keepPlan|planKept)\(/;
/** A class method's first line (two spaces in), or a function's at the top of a file. */
const DECL = /^(?: {2}(?:(?:private|public|protected|static|async|override)\s+)*([A-Za-z_$][\w$]*)\s*(?:<[^()]*>)?\(|(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*))/;
const NOT_A_NAME = new Set(['if', 'for', 'while', 'switch', 'catch', 'return', 'await', 'void', 'throw', 'super']);

interface Fn {
  file: string;
  name: string;
  body: string;
}

function functionsOf(file: string, lines: string[]): Array<Fn & { from: number; to: number }> {
  const starts: Array<{ name: string; at: number }> = [];
  lines.forEach((l, i) => {
    const m = DECL.exec(l);
    const name = m?.[1] ?? m?.[2];
    if (!name || NOT_A_NAME.has(name)) return;
    const end = l.trimEnd();
    if (!m![2] && !(end.endsWith('{') || end.endsWith('('))) return; // a call at two spaces, not a method
    starts.push({ name, at: i });
  });
  return starts.map((s, k) => {
    const to = k + 1 < starts.length ? starts[k + 1].at - 1 : lines.length - 1;
    return { file, name: s.name, from: s.at, to, body: lines.slice(s.at, to + 1).join('\n') };
  });
}

/**
 * Helpers that change a plan in place for their callers to keep: every call of each must be inside a function that keeps it (or in
 * another such helper). `everywhere`: called from other files too (a keeper method the parcel service calls).
 */
const HELPERS: Array<{ file: string; name: string; everywhere?: boolean }> = [
  { file: 'modules/pudo/route-plan.service.ts', name: 'remake' },
  { file: 'modules/pudo/route-plan.service.ts', name: 'record' },
  { file: 'modules/pudo/route-plan.service.ts', name: 'sayIfLate' },
  { file: 'modules/pudo/route-plan.service.ts', name: 'changeDestination', everywhere: true },
];

/**
 * Writes that cannot tell of a closure, each with its proof: the parcel is on the shelf of the shop it was just handed in at, in the same
 * act (`proof` must stay in its body), so it is no longer on its way — ShopHoursService.tellPlanned asks only parcels on their way.
 */
const OFF_THE_WAY: Array<{ file: string; name: string; proof: string }> = [
  { file: 'modules/pudo/parcel.service.ts', name: 'arrive', proof: "parcel.status = 'Ready_For_Pickup'" },
  { file: 'modules/pudo/parcel.service.ts', name: 'shelve', proof: "parcel.status = 'Ready_For_Pickup'" },
  { file: 'modules/pudo/parcel.service.ts', name: 'shelveHere', proof: "parcel.status = 'Ready_For_Pickup'" },
];
/** In the plan the first time, before it is kept: journey-plan's freeze builds a plan of its own and keeps it through keepPlan (KEEPS). */

describe('the guard: no path writes a parcel’s plan or shop without the one function (R, 2026-12-17)', () => {
  const files = sources();
  const fns = files.flatMap((f) => functionsOf(f.file, f.lines));
  const fnAt = (file: string, line: number) => fns.find((f) => f.file === file && f.from <= line && line <= f.to);
  const isHelper = (f: Fn) => HELPERS.some((h) => h.file === f.file && h.name === f.name);

  /** Every function that calls the helper, and whether each keeps the plan — through another helper's callers in turn. */
  function keptByCallers(h: { file: string; name: string; everywhere?: boolean }, seen = new Set<string>()): string[] {
    const key = `${h.file}#${h.name}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const call = h.everywhere ? new RegExp(`\\.${h.name}\\(`) : new RegExp(`\\bthis\\.${h.name}\\(`);
    const bad: string[] = [];
    let calls = 0;
    for (const f of files) {
      if (!h.everywhere && f.file !== h.file) continue;
      f.lines.forEach((l, i) => {
        if (!call.test(l) || /^\s*(\/\/|\*)/.test(l)) return;
        const fn = fnAt(f.file, i);
        if (fn && fn.file === h.file && fn.name === h.name) return; // its own declaration
        calls += 1;
        if (!fn) return void bad.push(`${f.file}:${i + 1} calls ${h.name} outside any function`);
        if (KEEPS.test(fn.body)) return;
        const helper = HELPERS.find((x) => x.file === fn.file && x.name === fn.name);
        if (helper) return void bad.push(...keptByCallers(helper, seen));
        bad.push(`${f.file}:${i + 1} (${fn.name}) calls ${h.name}, which changes a plan, and never keeps it through notePlan`);
      });
    }
    if (!calls) bad.push(`${key} is called nowhere: take it out of HELPERS`);
    return bad;
  }

  it('finds the writes it guards (it reads the right files)', () => {
    const hits = files.filter((f) => f.lines.some((l) => WRITES.some((r) => r.test(l)))).map((f) => f.file);
    expect(hits).toEqual(expect.arrayContaining(['modules/pudo/parcel.service.ts', 'modules/pudo/route-plan.service.ts', 'modules/pudo/journey-plan.service.ts']));
  });

  it('every write of a plan or a shop is kept through notePlan or keepPlan, made by a helper whose callers keep it, or proven off the way', () => {
    const bad: string[] = [];
    for (const f of files) {
      f.lines.forEach((l, i) => {
        if (/^\s*(\/\/|\*)/.test(l) || !WRITES.some((r) => r.test(l))) return;
        const fn = fnAt(f.file, i);
        const where = `${f.file}:${i + 1}${fn ? ` (${fn.name})` : ''}: ${l.trim().slice(0, 100)}`;
        if (!fn) return void bad.push(`${where} — outside any function`);
        if (KEEPS.test(fn.body) || isHelper(fn)) return;
        const off = OFF_THE_WAY.find((x) => x.file === fn.file && x.name === fn.name);
        if (off && fn.body.includes(off.proof)) return;
        bad.push(`${where} — writes a parcel's plan or shop without ParcelService.notePlan: its receiver is never told the shop is closed the day it is due`);
      });
    }
    expect(bad).toEqual([]);
  });

  it('each helper’s callers keep the plan it changed, and every listed exception still stands', () => {
    expect([...new Set(HELPERS.flatMap((h) => keptByCallers(h)))]).toEqual([]);
    for (const x of OFF_THE_WAY) {
      const fn = fns.find((f) => f.file === x.file && f.name === x.name);
      expect({ fn: x.name, found: Boolean(fn), proof: fn?.body.includes(x.proof) }).toEqual({ fn: x.name, found: true, proof: true });
    }
  });

  it('the one function tells: notePlan writes and tells; keepPlan tells; tellPlanned asks parcels on their way only, never one on a shelf', () => {
    const parcel = files.find((f) => f.file === 'modules/pudo/parcel.service.ts')!;
    const of = (name: string) => functionsOf(parcel.file, parcel.lines).find((f) => f.name === name)!.body;
    expect(of('notePlan')).toMatch(/this\.persist\(parcel\);\s*this\.planKept\(parcel\);/);
    expect(of('keepPlan')).toContain('this.planKept(parcel)');
    expect(of('planKept')).toContain('this.onPlan?.(parcel)');
    const hours = files.find((f) => f.file === 'modules/pudo/shop-hours.service.ts')!.lines.join('\n');
    expect(hours).toContain('parcels.registerOnPlan((p) => this.tellPlanned(p))');
    const way = /const ON_THE_WAY: ReadonlyArray<ParcelStatus> = \[([^\]]*)\]/.exec(hours)![1];
    expect(way).not.toMatch(/Ready_For_Pickup|Unclaimed/);
  });
});
