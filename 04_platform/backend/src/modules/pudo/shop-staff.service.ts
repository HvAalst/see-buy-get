import { Injectable, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { AuthService } from '../../foundation/auth/auth.service';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { hashPhone, isPlausiblePhone, normalizePhone } from '../../foundation/identity/phone';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { TrainingService } from './training.service';
import type { TrainingLang } from './training.types';
import { LiveService } from './live.service';
import { MdpService } from './mdp.service';
import { PersonService } from './person.service';
import { CounterAct, HubPeopleCountsView, HubPersonCounts, HubRole, isShopStaff, MAX_SHOP_STAFF, ShopInvitationView, ShopStaffMember, ShopStaffSession, ShopStaffState, ShopStaffView, STAFF_KEY_PREFIX } from './shop-staff.types';
import { inEnglish, refused, type SayWhy } from './notice-words/refuse';
import { said, sayEnglish } from './notice-words/say';
import type { NoticeKey } from './notice-words/catalog';
import { HUB_MOST_PEOPLE } from './hub-level';
import { COUNTED, dayAndHour, detailAt, hubMay, OWNER_KEY, readsFloorLine, tallyDay, utcDaysAround, type HubHand } from './hub-people';

/** 2026-12-08 — one act as the floor's record keeps it: since hub plan part 7 also what is counted of it (hub-people.ts). */
type LoggedAct = CounterAct & {
  shopDid: string;
  /** 2026-12-16 — what was done, as its phrase: said to each reader in their language. A line kept before has its English alone. */
  actKey?: NoticeKey;
  /** The route handler that did it, the hub person's place (absent: the place's own sign-in), the parcels it moved, the bay. */
  handler?: string;
  memberId?: string;
  parcels?: number;
  bay?: string;
};

/** How much of the counter's history the owner reads at once, newest first. */
const LOG_LIMIT = 300;

/**
 * The words for each counter act the log keeps, by the route handler that does it — or, where the body says which, by what it says.
 * 2026-12-16 — as phrases (notice-words values-counters.ts `counterAct.*`): kept with each line, and said to its reader in their own
 * language when they read it; its English kept beside it, word for word what the line said before.
 */
export const COUNTER_ACTS: Readonly<Record<string, NoticeKey | ((body: Record<string, unknown>) => NoticeKey)>> = {
  accept: 'counterAct.tookIn',
  // 2026-11-20 — a walk-up paid by phone in a partner's country (4b): the prompt asked of the sender's phone.
  askPhonePayment: 'counterAct.askPhonePayment',
  intake: 'counterAct.tookIn',
  arrive: 'counterAct.arrive',
  shelve: 'counterAct.shelve',
  pickup: 'counterAct.handedToReceiver',
  collectConfirm: 'counterAct.handedToReceiver',
  voidParcel: 'counterAct.voidParcel',
  dispute: 'counterAct.dispute',
  handover: 'counterAct.handover',
  receiveBag: 'counterAct.receiveBag',
  fillShopBag: 'counterAct.fillShopBag',
  sealShopBag: 'counterAct.sealShopBag',
  bookFreight: 'counterAct.bookFreight',
  setAvailability: (body) => (body.open === true ? 'counterAct.opened' : 'counterAct.closed'),
  // 2026-12-24 — today's closing time moved later, or back to the usual one: at a shop (openLonger) and at a hub (hubOpenLonger).
  openLonger: (body) => (Number(body.minutes) > 0 ? 'counterAct.openLonger' : 'counterAct.usualClose'),
  hubOpenLonger: (body) => (Number(body.minutes) > 0 ? 'counterAct.openLonger' : 'counterAct.usualClose'),
  // At a hub's floor (the ISO 28000 check: "a hub's own people by name"), and the bag steps both places share.
  sortParcel: 'counterAct.sortParcel',
  dropBag: 'counterAct.dropBag',
  registerTote: 'counterAct.registerTote',
  fillTote: 'counterAct.fillTote',
  loadBag: 'counterAct.loadBag',
  close: 'counterAct.close',
  reportAtHub: 'counterAct.reportAtHub',
  reportOnBag: 'counterAct.reportOnBag',
  // Reading B — a store's parcels handed in at the hub's door in bulk: counted, scanned off, finished.
  receiveArrival: 'counterAct.receiveArrival',
  scanArrival: 'counterAct.scanArrival',
  finishArrival: 'counterAct.finishArrival',
  missedArrival: 'counterAct.missedArrival',
  // 2026-10-29 — a business’s parcel handed, by pass, to the driver taking it to the business’s own door.
  handToDoorDriver: 'counterAct.handToDoorDriver',
  // 2026-12-16 — a box staff closed, going to the hub (E8): scanned out to the driver for the hub, and in at the hub.
  handClosedBox: 'counterAct.handClosedBox',
  takeInClosedBox: 'counterAct.takeInClosedBox',
};

/**
 * 2026-12-15 — THE OWNER'S ACTS ABOUT ITS PEOPLE that its lines of who did what keep (E9): a supervisor let in to what the hub earned
 * and was paid, or that taken back. Written by the service that does them, with the person's name — the people's routes are not
 * watched by the counter log, whose words (COUNTER_ACTS) are only those of the routes it watches.
 */
const PEOPLE_ACTS: Readonly<Record<string, NoticeKey | ((body: Record<string, unknown>) => NoticeKey)>> = {
  hubSeesEarnings: (body) => (body.see === true ? 'counterAct.seesEarningsOn' : 'counterAct.seesEarningsOff'),
};

/**
 * THE PEOPLE AT A SHOP'S COUNTER (shop-staff.types.ts): added by the owner, accepted from their own sign-in, a session on
 * the shop's phone under their own name, taken out at once — and the counter's own record of who did what.
 */
@Injectable()
export class ShopStaffService {
  private readonly members = new PersistentMap<string, ShopStaffMember>('shop-staff');
  private readonly log = new PersistentMap<string, LoggedAct>('shop-counter-log');
  /*
   * 2026-12-09 — kept in lists per place, and per place and day (hub plan part 9: "people counts — index by hub and day"): a hub's
   * counts read its own acts of the days its day can fall on, and a counter its own record — never the whole network's log.
   */
  private readonly peopleAt = this.members.indexBy('place', (m) => m.shopDid);
  private readonly logAt = this.log.indexBy('place', (a) => a.shopDid);
  private readonly logOnDay = this.log.indexBy('placeDay', (a) => (typeof a.at === 'string' && a.at.length >= 10 ? `${a.shopDid}|${a.at.slice(0, 10)}` : undefined));

  constructor(
    private readonly agents: AgentService,
    private readonly persons: PersonService,
    private readonly auth: AuthService,
    private readonly mdps: MdpService,
    // 2026-12-09 — somebody taken out of a hub: their live views there closed at once (weakness A2).
    @Optional() private readonly liveView?: LiveService,
    // 2026-12-14 — somebody taken out of a shop or a hub: what they took and passed of a lesson there goes with them.
    @Optional() private readonly training?: TrainingService,
  ) {
    // 2026-12-08 — a hub's level counts its people (hub plan part 3): those working or asked, as its limit counts them.
    // A hub's people for its level (hub plan part 3): those working its floor — an invitation not yet taken up is nobody yet.
    this.mdps.registerPeople((hubDid) => this.live(hubDid).filter((m) => m.kind === 'hub' && m.joinedAt).length);
  }

  /**
   * The shop's people, and who is invited. The owner's. 2026-12-14 — with the lessons each working person passed here
   * ("Trained"), titled in the reader's language.
   */
  list(shopDid: string, lang?: TrainingLang): ShopStaffView[] {
    return this.peopleAt
      .of(shopDid)
      .filter((m) => m.shopDid === shopDid)
      .sort((a, b) => stateRank(stateOf(a)) - stateRank(stateOf(b)) || a.invitedAt.localeCompare(b.invitedAt))
      .map((m) => {
        const view = viewOf(m);
        const trained = view.state === 'working' ? (this.training?.passedOf(`${STAFF_KEY_PREFIX}${m.memberId}`, lang) ?? []) : [];
        return trained.length ? { ...view, trained } : view;
      });
  }

  /**
   * Add somebody by their phone number, under the name the shop knows them by. The same answer whoever has that number.
   * 2026-12-08 — at a hub, in a role (hub plan part 7, D6): a clerk unless the owner says supervisor; a supervisor adds clerks only.
   * And as many as its level allows (D7: 3, 10, 200), counted as always — working or asked; nobody is taken out when it drops.
   */
  invite(shopDid: string, input: { phone: string; name: string; role?: HubRole }, by: string, now: number = Date.now(), kind?: 'hub', as: HubHand = 'owner'): ShopStaffView {
    this.placeName(shopDid, kind, true);
    if (!isPlausiblePhone(input.phone ?? '')) throw refused('PHONE_INVALID', said('refuse.shopStaff.enterThePhoneNumberThey'), { field: 'phone' });
    const name = (input.name ?? '').trim().slice(0, 60);
    if (!name) throw refused('FIELD_REQUIRED', said('refuse.shopStaff.sayWhoThisIsWhat'), { field: 'name' });
    // A shop's people have no roles: a role sent for one is not kept.
    const role: HubRole | undefined = kind === 'hub' ? (input.role ?? 'clerk') : undefined;
    if (role === 'supervisor' && !hubMay(as, 'setRoles')) throw refused('FORBIDDEN', said('refuse.shopStaff.supervisorAddsClerks'), { field: 'role' });
    const phoneHash = hashPhone(input.phone);
    const live = this.live(shopDid);
    if (live.some((m) => m.phoneHash === phoneHash)) throw refused('CONFLICT', said('refuse.shopStaff.thatNumberIsAlreadyAt'), { field: 'phone' });
    if (kind === 'hub') {
      const most = this.mostPeopleAt(shopDid);
      if (live.length >= most) throw refused('INVALID_STATE', said('refuse.shopStaff.aHubCanHavePeopleOn', { most }));
    } else if (live.length >= MAX_SHOP_STAFF) throw refused('INVALID_STATE', said('refuse.shopStaff.aShopCanHavePeopleAt', { MAX_SHOP_STAFF }));
    const settled = this.persons.settledAt(phoneHash, now);
    const member: ShopStaffMember = {
      memberId: `ssm_${randomBytes(8).toString('hex')}`,
      shopDid,
      ...(kind ? { kind } : {}),
      phoneHash,
      ...(settled ? { forPersonDid: settled.personDid } : {}),
      phoneEnds: normalizePhone(input.phone).replace(/\D/g, '').slice(-3),
      name,
      ...(role ? { role } : {}),
      invitedBy: by,
      invitedAt: new Date(now).toISOString(),
    };
    this.members.set(member.memberId, member);
    return viewOf(member);
  }

  /** 2026-12-08 — how many people a hub may add at its level now (hub plan part 7, D7). */
  mostPeopleAt(hubDid: string): number {
    const hub = this.mdps.byDid(hubDid); // 2026-12-09 — by its account, not every hub read (weakness B)
    return HUB_MOST_PEOPLE[hub ? this.mdps.levelOf(hub.mdpId).level : 'thin'];
  }

  /**
   * 2026-12-08 — A HUB PERSON'S ROLE, said by the hub's owner (hub plan part 7, D6): supervisor or clerk. Counts at once, at every
   * door — the server reads it there, not from their sign-in. Somebody taken out or who said no keeps the role they had.
   */
  setRole(hubDid: string, memberId: string, role: HubRole): ShopStaffView {
    const member = this.members.get(memberId);
    if (!member || member.shopDid !== hubDid || member.kind !== 'hub' || member.removedAt || member.declinedAt) throw refused('NOT_FOUND', said('refuse.shopStaff.noSuchPersonAtThis'));
    member.role = role;
    // 2026-12-15 — made a clerk again, they no longer see what the hub earned and was paid (E9: "Clerks never"); made a supervisor
    // once more, they are let in again only by the owner.
    if (role === 'clerk') delete member.seesEarnings;
    this.members.set(member.memberId, member);
    return viewOf(member);
  }

  /**
   * 2026-12-15 — A SUPERVISOR LET IN TO "WHAT YOU EARNED AND WERE PAID", OR NO LONGER (E9; the owner: "owners should see it and give
   * access for their supervisor if they desire to do so"): the hub's owner alone (the route is closed to its people), one supervisor at
   * a time, off until the owner says so. Refused before anything is kept: somebody not of this hub's people, taken out, not yet working,
   * or not a supervisor — clerks never. Each kept in the hub's "Who did what" lines (COUNTER_ACTS).
   */
  setSeesEarnings(hubDid: string, memberId: string, see: boolean, actor: IntrospectionResult | undefined, now: number = Date.now()): ShopStaffView {
    const member = this.members.get(memberId);
    if (!member || member.shopDid !== hubDid || member.kind !== 'hub' || member.removedAt || member.declinedAt) throw refused('NOT_FOUND', said('refuse.shopStaff.noSuchPersonAtThis'));
    if (see && !member.joinedAt) throw refused('INVALID_STATE', said('refuse.shopStaff.earningsNotWorking', { name: member.name }));
    if (see && member.role !== 'supervisor') throw refused('FORBIDDEN', said('refuse.shopStaff.earningsSupervisorsOnly', { name: member.name }), { field: 'memberId' });
    const was = Boolean(member.seesEarnings);
    if (see) member.seesEarnings = { at: new Date(now).toISOString() };
    else delete member.seesEarnings;
    this.members.set(member.memberId, member);
    // On the hub's own lines of who did what, under the person it was about — only where something changed.
    if (was !== see) this.note(actor, 'hubSeesEarnings', member.name, { see }, now);
    return viewOf(member);
  }

  /**
   * 2026-12-15 — WHO MAY READ WHAT THE HUB EARNED AND WAS PAID (E9): its owner; a supervisor the owner let in, while they are one; never
   * a clerk, never SeeBuyGet staff (refused at the door by name), never anybody else's sign-in.
   */
  readsEarnings(actor: IntrospectionResult | undefined): boolean {
    const hand = this.hubHandOf(actor);
    if (hand === 'owner') return true;
    if (hand !== 'supervisor') return false;
    const member = this.members.get(memberIdOf(actor) ?? '');
    return Boolean(member && seesEarnings(member));
  }

  /**
   * 2026-12-08 — WHO IS SIGNED IN AT A HUB, for what they may do (hub plan part 7): its owner (the hub's own sign-in), or one of its
   * people in their role as it stands now. Nothing for anybody else — another hub's, a person taken out, SeeBuyGet staff.
   */
  hubHandOf(actor: IntrospectionResult | undefined): HubHand | undefined {
    if (actor?.role !== 'mdp' || !actor.did) return undefined;
    if (!isShopStaff(actor)) return 'owner';
    const member = this.members.get(memberIdOf(actor) ?? '');
    if (!member || member.kind !== 'hub' || member.shopDid !== actor.did || member.removedAt || !member.joinedAt) return undefined;
    return member.role ?? 'clerk';
  }

  /** Take somebody out: kept, so the owner sees who was, and every sign-in of theirs at this shop ends now. */
  remove(shopDid: string, memberId: string, by: string, now: number = Date.now(), as: HubHand = 'owner'): ShopStaffView {
    const member = this.members.get(memberId);
    if (!member || member.shopDid !== shopDid) throw refused('NOT_FOUND', said('refuse.shopStaff.noSuchPersonAtThis'));
    // 2026-12-08 — a hub's supervisor takes out clerks; a supervisor — themselves too — only the owner (hub plan part 7).
    if (member.kind === 'hub' && !hubMay(as, 'setRoles') && (member.role ?? 'clerk') !== 'clerk') throw refused('FORBIDDEN', said('refuse.shopStaff.supervisorTakesOutClerks'));
    if (!member.removedAt) {
      member.removedAt = new Date(now).toISOString();
      member.removedBy = by;
      this.members.set(member.memberId, member);
      this.auth.revokeAll(`${STAFF_KEY_PREFIX}${member.memberId}`);
      // 2026-12-09 — and every live view open under their name at the hub is told and closed now (weakness A2): their phone
      // reads who it is, is refused, and signs out — not at its next read.
      if (member.kind === 'hub') this.liveView?.dropMember(shopDid, member.memberId);
      this.training?.forget(`${STAFF_KEY_PREFIX}${member.memberId}`);
    }
    return viewOf(member);
  }

  /** The shops a person was added to, from their own sign-in: invitations waiting, and the counters they work. */
  mine(personDid: string): ShopInvitationView[] {
    const person = this.persons.findByDid(personDid);
    if (!person) throw refused('NOT_FOUND', said('refuse.shopStaff.signInFirst'));
    return [...this.members.values()]
      .filter((m) => !m.removedAt && !m.declinedAt && (m.personDid === personDid || (!m.joinedAt && isFor(m, person.personDid, person.phoneHash))))
      .map((m) => ({ memberId: m.memberId, shopDid: m.shopDid, shopName: this.placeName(m.shopDid, m.kind), name: m.name, state: m.joinedAt ? ('working' as const) : ('invited' as const), invitedAt: m.invitedAt, ...(m.kind ? { kind: m.kind } : {}) }));
  }

  /** Yes — as the person the number was sent to, signed in with their own PIN. */
  accept(personDid: string, memberId: string, now: number = Date.now()): ShopInvitationView {
    const member = this.invitationFor(personDid, memberId);
    member.personDid = personDid;
    member.joinedAt = new Date(now).toISOString();
    this.members.set(member.memberId, member);
    return this.mine(personDid).find((m) => m.memberId === memberId)!;
  }

  /** No. Kept, so the owner sees it was declined. */
  decline(personDid: string, memberId: string, now: number = Date.now()): { declined: true } {
    const member = this.invitationFor(personDid, memberId);
    member.declinedAt = new Date(now).toISOString();
    this.members.set(member.memberId, member);
    return { declined: true };
  }

  /**
   * A SESSION AT THE COUNTER: a sign-in that acts as the shop, named for this person, revoked by their place at it — so
   * taking them out of this shop ends it, and nothing else of theirs.
   */
  session(personDid: string, shopDid: string, computer?: string): ShopStaffSession {
    const member = this.peopleAt.of(shopDid).find((m) => m.shopDid === shopDid && m.personDid === personDid && m.joinedAt && !m.removedAt);
    if (!member) throw refused('FORBIDDEN', said('refuse.shopStaff.youAreNotOneOf'));
    // A hub's people sign in as the hub, as a shop's do as the shop: what the place may do, under their own name.
    const token = this.auth.mintActorToken({ role: member.kind === 'hub' ? 'mdp' : 'agent', did: shopDid, actorName: member.name, personDid, revocationKey: `${STAFF_KEY_PREFIX}${member.memberId}`, ...(computer ? { computer } : {}) });
    return { shopDid, shopName: this.placeName(shopDid, member.kind), name: member.name, memberId: member.memberId, ...(member.kind === 'hub' ? { role: member.role ?? 'clerk' } : {}), token };
  }

  /**
   * An act at the counter, under who did it: a person's name, or the owner for the shop's own sign-in.
   * 2026-12-08 — and, for the acts a hub counts (hub plan part 7, D8), the parcels the answer says it moved, the person's place and
   * the bay: what the day's counts per person are read from, so they last exactly as long as this record.
   */
  note(actor: IntrospectionResult | undefined, handler: string, ref: string | undefined, body: Record<string, unknown> = {}, now: number = Date.now(), answer?: unknown): void {
    const words = COUNTER_ACTS[handler] ?? PEOPLE_ACTS[handler];
    if (!words || (actor?.role !== 'agent' && actor?.role !== 'mdp') || !actor.did) return;
    // 2026-12-16 — the phrase kept, and its English beside it: what a line kept before this, and a reader with no words for it, read.
    const actKey = typeof words === 'function' ? words(body) : words;
    const act = sayEnglish(said(actKey));
    const staff = isShopStaff(actor);
    const id = `ca_${now.toString(36)}_${randomBytes(4).toString('hex')}`;
    const counted = actor.role === 'mdp' ? COUNTED[handler] : undefined;
    const memberId = staff ? memberIdOf(actor) : undefined;
    const bay = counted ? this.bayOfAct(actor.did, handler, answer) : undefined;
    this.log.set(id, {
      shopDid: actor.did,
      at: new Date(now).toISOString(),
      act,
      actKey,
      ...(ref ? { ref } : {}),
      by: staff ? (actor.actorName ?? 'a member of staff') : 'the owner',
      staff,
      // 2026-12-09 — whose place it was, on every act of a person's, not only the counted ones: a supervisor reads the clerks' lines
      // by it (the owner's answer H4). An act kept before carries none, and a supervisor does not read it.
      ...(memberId ? { memberId } : {}),
      ...(counted ? { handler, parcels: counted.parcels(answer), ...(bay ? { bay } : {}) } : {}),
    });
  }

  /** The bay a counted act was at: the sort answer's, or — a bag loaded — the bay of the next stop it was filled for. */
  private bayOfAct(hubDid: string, handler: string, answer: unknown): string | undefined {
    const a = (answer ?? {}) as { bay?: unknown; tote?: { destinationNodeId?: unknown } };
    if (handler === 'sortParcel') return typeof a.bay === 'string' && a.bay ? a.bay : undefined;
    if (handler !== 'loadBag' || typeof a.tote?.destinationNodeId !== 'string') return undefined;
    const hub = this.mdps.byDid(hubDid); // 2026-12-09 — asked at every counted act: by its account (weakness B)
    return hub ? this.mdps.bayOf(hub, a.tote.destinationNodeId) : undefined;
  }

  /**
   * 2026-12-08 — WHO DID HOW MUCH ON A HUB'S FLOOR ON A DAY (hub plan part 7, D8): parcels received, sorted and loaded per person,
   * on the hub's clock — the day's totals at a small hub, per hour at a standard hub, per hour and bay at a sort centre. Its owner
   * and supervisors read everybody's; a clerk reads their own. Never hours worked and never pay. `day` absent: today.
   */
  peopleCounts(actor: IntrospectionResult | undefined, mdpId: string, day?: string, now: number = Date.now()): HubPeopleCountsView {
    const hub = this.mdps.require(mdpId);
    const hand = actor?.did === hub.did ? this.hubHandOf(actor) : undefined;
    if (!hand) throw refused('FORBIDDEN', said('refuse.shopStaff.youAreNotOneOf'));
    const clock = this.mdps.clockOfHub(hub, now) ?? 'UTC';
    const today = dayAndHour(new Date(now).toISOString(), clock).day;
    const theDay = day?.trim() || today;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(theDay) || theDay > today) throw refused('VALIDATION_FAILED', said('refuse.shopStaff.countsDay'), { field: 'day' });
    const level = this.mdps.levelOf(mdpId).level;
    const detail = detailAt(level);
    const everybody = hubMay(hand, 'readAllCounts');
    const mine = hand === 'owner' ? OWNER_KEY : memberIdOf(actor);
    // 2026-12-09 — the hub's acts of the days (in UTC) its day can fall on, read from its own list (hub plan part 9).
    const tallies = tallyDay(
      this.logOnDay.ofAny(utcDaysAround(theDay).map((d) => `${hub.did}|${d}`)).filter((a) => a.shopDid === hub.did),
      theDay,
      clock,
    );
    const people: HubPersonCounts[] = [];
    for (const [key, t] of tallies) {
      if (!everybody && key !== mine) continue;
      const member = key === OWNER_KEY ? undefined : this.members.get(key);
      if (key !== OWNER_KEY && !member) continue;
      people.push({
        name: member?.name ?? '',
        ...(key === OWNER_KEY ? { owner: true } : { role: member?.role ?? 'clerk' }),
        ...(key === mine ? { you: true } : {}),
        received: t.received,
        sorted: t.sorted,
        loaded: t.loaded,
        ...(detail !== 'day' ? { hours: [...t.hours.entries()].sort(([a], [b]) => a - b).map(([hour, h]) => ({ hour, ...h })) } : {}),
        ...(detail === 'bay' ? { bays: [...t.bays.entries()].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([bay, b]) => ({ bay, ...b })) } : {}),
      });
    }
    people.sort((a, b) => Number(Boolean(b.owner)) - Number(Boolean(a.owner)) || a.name.localeCompare(b.name));
    return { mdpId, level, day: theDay, clock, detail, onlyYours: !everybody, people };
  }

  /**
   * 2026-12-09 — WHO DID WHAT ON A HUB'S FLOOR, AS THIS HAND MAY READ IT (the owner's answer H4): its owner every line, as before; a
   * supervisor the lines of its people who are clerks now (readsFloorLine); a clerk is refused by name. The people's counts are
   * not changed by this: what they say waits on the lawyer (L81) before a real hub with several people.
   */
  floorLog(actor: IntrospectionResult | undefined, say: SayWhy = inEnglish): CounterAct[] {
    const hand = this.hubHandOf(actor);
    if (!hand || !hubMay(hand, 'readFloorLog')) throw refused('FORBIDDEN', said('refuse.shopStaffDoor.floorLogOwnerOrSupervisor'));
    const hubDid = actor!.did!;
    if (hand === 'owner') return this.counterLog(hubDid, say);
    const whose = (a: LoggedAct): HubHand | 'unknown' => {
      if (!a.staff) return 'owner';
      const member = a.memberId ? this.members.get(a.memberId) : undefined;
      return member && member.kind === 'hub' && member.shopDid === hubDid ? (member.role ?? 'clerk') : 'unknown';
    };
    return this.logAt
      .of(hubDid)
      .filter((a) => a.shopDid === hubDid && readsFloorLine(hand, whose(a)))
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, LOG_LIMIT)
      .map((a) => lineOf(a, say));
  }

  /**
   * 2026-12-22 — the counter's acts of the days (in UTC) a day on its clock can fall on, with whose place each was: what the shop's
   * cash-up reads who took the cash from (shop-cash-up.ts). From the place's own list per day, never the whole network's log.
   */
  actsAround(shopDid: string, day: string): { at: string; ref?: string; by: string; staff: boolean; memberId?: string; actKey?: string }[] {
    return this.logOnDay
      .ofAny(utcDaysAround(day).map((d) => `${shopDid}|${d}`))
      .filter((a) => a.shopDid === shopDid)
      .map((a) => ({ at: a.at, ...(a.ref ? { ref: a.ref } : {}), by: a.by, staff: a.staff, ...(a.memberId ? { memberId: a.memberId } : {}), ...(a.actKey ? { actKey: a.actKey } : {}) }));
  }

  /** Who did what at the counter, newest first. The owner's. */
  counterLog(shopDid: string, say: SayWhy = inEnglish): CounterAct[] {
    return this.logAt
      .of(shopDid)
      .filter((a) => a.shopDid === shopDid)
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, LOG_LIMIT)
      .map((a) => lineOf(a, say));
  }

  private live(shopDid: string): ShopStaffMember[] {
    return this.peopleAt.of(shopDid).filter((m) => m.shopDid === shopDid && !m.removedAt && !m.declinedAt);
  }

  private invitationFor(personDid: string, memberId: string): ShopStaffMember {
    const person = this.persons.findByDid(personDid);
    const member = this.members.get(memberId);
    if (!person || !member || member.removedAt || member.declinedAt || member.joinedAt || !isFor(member, person.personDid, person.phoneHash)) {
      throw refused('NOT_FOUND', said('refuse.shopStaff.noSuchInvitationForYou'));
    }
    return member;
  }

  /** The place's name — a shop's, or a hub's — and, asked to, refusing a place that is not there. */
  private placeName(did: string, kind?: 'hub', strict = false): string {
    if (kind === 'hub') {
      const hub = this.mdps.byDid(did); // 2026-12-09 — by its account (weakness B)
      if (!hub && strict) throw refused('NOT_FOUND', said('refuse.shopStaff.noSuchHub'));
      return hub?.name ?? 'A hub';
    }
    try {
      return this.agents.get(did).shopName;
    } catch (err) {
      if (strict) throw err;
      return 'A shop';
    }
  }
}

/** 2026-12-16 — one line of who did what, as its reader reads it: what was done in their language where it was kept as a phrase. */
function lineOf(a: LoggedAct, say: SayWhy): CounterAct {
  return { at: a.at, act: a.actKey ? say(said(a.actKey)) : a.act, ...(a.ref ? { ref: a.ref } : {}), by: a.by, staff: a.staff };
}

/** A hub or shop person's place, from the key their own sign-in is revoked by; nothing for the place's own sign-in. */
function memberIdOf(actor: IntrospectionResult | undefined): string | undefined {
  return isShopStaff(actor) ? actor!.revocationKey!.slice(STAFF_KEY_PREFIX.length) : undefined;
}

/** For this person: the account the number was certainly for when they were added, or — none known then — the number. */
function isFor(m: ShopStaffMember, personDid: string, phoneHash: string): boolean {
  return m.forPersonDid ? m.forPersonDid === personDid : m.phoneHash === phoneHash;
}

function stateOf(m: ShopStaffMember): ShopStaffState {
  return m.removedAt ? 'removed' : m.declinedAt ? 'declined' : m.joinedAt ? 'working' : 'invited';
}

function stateRank(s: ShopStaffState): number {
  return ['working', 'invited', 'declined', 'removed'].indexOf(s);
}

function viewOf(m: ShopStaffMember): ShopStaffView {
  return {
    memberId: m.memberId,
    name: m.name,
    phoneEnds: m.phoneEnds,
    state: stateOf(m),
    invitedAt: m.invitedAt,
    ...(m.joinedAt ? { joinedAt: m.joinedAt } : {}),
    ...(m.removedAt ? { removedAt: m.removedAt } : {}),
    ...(m.kind === 'hub' ? { role: m.role ?? 'clerk' } : {}),
    // 2026-12-15 — a supervisor the owner let see what the hub earned and was paid (E9). Absent: not let in.
    ...(seesEarnings(m) ? { seesEarnings: true } : {}),
  };
}

/** 2026-12-15 — whether this person may read what their hub earned and was paid (E9): a supervisor there now, let in by its owner. */
function seesEarnings(m: ShopStaffMember): boolean {
  return m.kind === 'hub' && m.role === 'supervisor' && Boolean(m.seesEarnings) && !m.removedAt && !m.declinedAt;
}
