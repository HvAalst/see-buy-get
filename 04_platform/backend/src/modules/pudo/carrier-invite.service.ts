import { Injectable, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { EntityService } from '../../foundation/entity/entity.service';
import { listedPublicly } from '../../foundation/entity/entity.types';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { HandleService } from '../../foundation/handle/handle.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { CarriageContractService } from './carriage-contract.service';
import type { CarrierInvite, CarrierInviteAsk, CarrierInviteState, CarrierInviteView, InvitationView } from './carrier-invite.types';
import { DirectoryService } from './directory.service';
import { FleetManagerService } from './fleet-manager.service';
import type { FleetManager } from './fleet.types';
import { formatLinkCode, newLinkCode, normaliseLinkCode } from './link-code';
import { NotificationService } from './notification.service';
import { refused } from './notice-words/refuse';
import { noticeOf, said } from './notice-words/say';

const DAY = 86_400_000;
/** How long a link to a carrier stays good: a company that is new here has papers to find first. */
export const CARRIER_INVITE_DAYS = 30;
/** An invitation nobody used is shown as ended this long, so its business can send a new one, and is then deleted. */
export const CARRIER_INVITE_KEPT_ENDED_DAYS = 30;
/** One that a fleet used and never made a contract from is deleted this long after it was used. */
export const CARRIER_INVITE_KEPT_USED_DAYS = 180;
/** A link is made for one carrier at a time: these are ceilings nobody at work reaches, and somebody sending in bulk does. */
export const CARRIER_INVITES_OPEN = 50;
export const CARRIER_INVITES_A_DAY = 20;
/** Wrong codes a fleet may try in an hour, as a business with a contract's. */
export const CARRIER_INVITE_TRIES_PER_HOUR = 5;

/**
 * 2026-12-28 — A BUSINESS ASKS ITS OWN CARRIER FOR A CONTRACT, WITH A LINK (carrier-invite.types.ts says what for).
 *
 * It ends where the directory's ask ends (directory.service.ts askContract): the fleet's contract form, filled in for the business that
 * asked, and the contract offered to that business in its app. All that is new is the way there, which may lead through a sign-up and
 * a check by our staff — so the link remembers which fleet used it, and the fleet and the business are both told the day it may work.
 */
@Injectable()
export class CarrierInviteService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly invites = new PersistentMap<string, CarrierInvite>('carrier-invites');
  /** Wrong codes per fleet, per hour. In memory, as a contract's. */
  private readonly misses = new Map<string, { since: number; count: number }>();
  private first?: ReturnType<typeof setTimeout>;
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly entities: EntityService,
    private readonly managers: FleetManagerService,
    private readonly directory: DirectoryService,
    private readonly contracts: CarriageContractService,
    @Optional() private readonly handles?: HandleService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly events?: EventBus,
  ) {}

  onApplicationBootstrap(): void {
    this.events?.subscribe<{ did: string }>(GlosEvent.Pudo.FleetManagerActivated, (e) => void this.fleetMayWork(e.payload.did).catch(() => undefined));
    // Deleted on time whether or not anybody looks: every few hours, and soon after a start, since every release starts the server again.
    this.first = setTimeout(() => this.settle(), 90_000);
    this.first.unref?.();
    this.timer = setInterval(() => this.settle(), 6 * 3_600_000);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.first) clearTimeout(this.first);
    if (this.timer) clearInterval(this.timer);
  }

  /* ---------------------------------------------------------- the business -- */

  /** May this business invite at all: our staff checked it, so whoever opens its link can trust the name on it. */
  mayInvite(entityId: string): boolean {
    return listedPublicly(this.entities.get(entityId));
  }

  mine(entityId: string, now = Date.now()): CarrierInviteView[] {
    this.settle(now);
    return this.of(entityId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((i) => this.view(i, now));
  }

  /** A link for one carrier. Asked again for the same name while it is open, it is the same link: a second tap makes no second one. */
  invite(entityId: string, carrierName: string | undefined, by: string, now = Date.now()): CarrierInviteView {
    this.settle(now);
    if (!this.mayInvite(entityId)) throw refused('INVALID_STATE', said('refuse.carrierInvite.notCheckedYet'));
    const name = carrierName?.replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!name) throw refused('FIELD_REQUIRED', said('refuse.carrierInvite.nameTheCarrier'), { field: 'carrierName' });
    const open = this.of(entityId).filter((i) => this.stateOf(i, now) !== 'ended');
    const same = open.find((i) => !i.fleetDid && i.carrierName.toLowerCase() === name.toLowerCase());
    if (same) return this.view(same, now);
    if (open.length >= CARRIER_INVITES_OPEN) throw refused('RATE_LIMITED', said('refuse.carrierInvite.tooManyOpen', { most: CARRIER_INVITES_OPEN }));
    if (this.of(entityId).filter((i) => now - Date.parse(i.createdAt) < DAY).length >= CARRIER_INVITES_A_DAY) {
      throw refused('RATE_LIMITED', said('refuse.carrierInvite.tooManyToday', { most: CARRIER_INVITES_A_DAY }));
    }
    const made: CarrierInvite = {
      inviteId: `cinv_${randomBytes(8).toString('hex')}`,
      code: newLinkCode(),
      entityId,
      carrierName: name,
      createdAt: new Date(now).toISOString(),
      createdBy: by.trim().slice(0, 120),
      expiresAt: new Date(now + CARRIER_INVITE_DAYS * DAY).toISOString(),
    };
    this.invites.set(made.inviteId, made);
    return this.view(made, now);
  }

  /** Taken back, or cleared away once it ended. Never one a carrier used: it acted on it, and its contract is declined instead. */
  withdraw(entityId: string, inviteId: string, now = Date.now()): void {
    this.settle(now);
    const i = this.invites.get(inviteId);
    if (!i || i.entityId !== entityId) throw refused('NOT_FOUND', said('refuse.carrierInvite.noSuchInvitation'), { field: 'inviteId' });
    if (i.fleetDid) throw refused('INVALID_STATE', said('refuse.carrierInvite.usedAlready', { name: this.fleetOf(i)?.companyName ?? i.carrierName }));
    this.invites.delete(inviteId);
  }

  /* ------------------------------------------------------- whoever opens it -- */

  /**
   * WHAT A LINK SAYS TO WHOEVER OPENS IT, either way round: a business's invitation, or a fleet's contract. Ten characters out of
   * thirty-one, and few tries a minute (carrier-invite.controller.ts): a code is not found by trying.
   */
  read(rawCode: string, now = Date.now()): InvitationView {
    this.settle(now);
    const code = normaliseLinkCode(rawCode);
    const i = this.byCode(code);
    if (i) {
      const from = this.entities.get(i.entityId);
      return {
        kind: 'carrier',
        state: i.fleetDid ? 'used' : this.stateOf(i, now) === 'ended' ? 'ended' : 'open',
        from: from.name,
        ...(from.jurisdiction ? { fromCountry: from.jurisdiction } : {}),
        to: i.carrierName,
        until: i.expiresAt,
      };
    }
    const c = this.contracts.byCode(code);
    if (!c) throw refused('NOT_FOUND', said('refuse.carrierInvite.codeUnknown'), { field: 'code' });
    const fleet = this.manager(c.fleetDid);
    return {
      kind: 'contract',
      state: Date.parse(c.invite!.expiresAt) > now ? 'open' : 'ended',
      from: c.fleetName,
      ...(fleet?.jurisdiction ? { fromCountry: fleet.jurisdiction } : {}),
      to: c.shipper.name,
      until: c.invite!.expiresAt,
      ...(c.reference ? { reference: c.reference } : {}),
      ...(c.startsOn ? { startsOn: c.startsOn } : {}),
      ...(c.endsOn ? { endsOn: c.endsOn } : {}),
    };
  }

  /* ------------------------------------------------------------- the fleet -- */

  /** The businesses that asked this fleet with a link and have no contract from it yet. */
  forFleet(fleetDid: string, now = Date.now()): CarrierInviteAsk[] {
    this.settle(now);
    return [...this.invites.values()]
      .filter((i) => i.fleetDid === fleetDid)
      .sort((a, b) => (b.usedAt ?? '').localeCompare(a.usedAt ?? ''))
      .map((i) => this.askOf(i));
  }

  /**
   * 2026-12-29 — WHO INVITED A FLEET, by name, for the staff who set it up (the owner: "Build all three"): a business that needs its
   * carrier waits for our check, and in the console that fleet looked like any other. Only the name; which contract is theirs to say.
   */
  invitersOf(fleetDid: string): string[] {
    return this.forFleet(fleetDid).map((i) => i.name);
  }

  /** A fleet that may work already uses the link: from then on it can offer that business its contract. */
  use(fleetDid: string, rawCode: string | undefined, now = Date.now()): CarrierInviteAsk {
    this.settle(now);
    const recent = this.misses.get(fleetDid);
    if (recent && now - recent.since < 3_600_000 && recent.count >= CARRIER_INVITE_TRIES_PER_HOUR) throw refused('RATE_LIMITED', said('refuse.carrierInvite.tooManyCodes'));
    this.managers.assertApproved(fleetDid);
    const i = this.byCode(normaliseLinkCode(rawCode ?? ''));
    // Its own, opened a second time: the same answer, so a link tapped again brings the form back.
    if (i?.fleetDid === fleetDid) return this.askOf(i);
    if (!i || i.fleetDid || this.stateOf(i, now) === 'ended') {
      const fresh = !recent || now - recent.since >= 3_600_000;
      this.misses.set(fleetDid, fresh ? { since: now, count: 1 } : { since: recent!.since, count: recent!.count + 1 });
      throw refused('NOT_FOUND', said('refuse.carrierInvite.codeUnknown'), { field: 'code' });
    }
    this.usedBy(i, fleetDid, now);
    this.directory.askedByInvitation(i.entityId, fleetDid, i.createdBy, now);
    return this.askOf(i);
  }

  /**
   * A FLEET SIGNED UP WITH THE LINK. Its papers are still to be checked, so nothing is asked of it yet; the business is told that its
   * carrier came. A link that is over or used never keeps a fleet from signing up: it is simply not counted.
   */
  async signedUp(fleetDid: string, rawCode: string | undefined, now = Date.now()): Promise<boolean> {
    this.settle(now);
    const i = rawCode ? this.byCode(normaliseLinkCode(rawCode)) : undefined;
    if (!i || i.fleetDid || this.stateOf(i, now) === 'ended') return false;
    this.usedBy(i, fleetDid, now);
    await this.tellBusiness(i, 'carrier_invite_used', 'signedUp');
    return true;
  }

  /** The fleet recorded its contract for this business: the invitation did what it was for, and the contract says the rest. */
  recorded(entityId: string, fleetDid: string): void {
    for (const i of [...this.invites.values()]) if (i.entityId === entityId && i.fleetDid === fleetDid) this.invites.delete(i.inviteId);
  }

  /** OUR STAFF LET THE FLEET WORK: it is asked for the contract now, and the business reads that it can come. */
  async fleetMayWork(fleetDid: string, now = Date.now()): Promise<void> {
    this.settle(now);
    for (const i of [...this.invites.values()].filter((x) => x.fleetDid === fleetDid)) {
      this.directory.askedByInvitation(i.entityId, fleetDid, i.createdBy, now);
      const ask = this.askOf(i);
      await this.notifications?.notify(fleetDid, {
        kind: 'contract_asked',
        ...noticeOf(said('carrierInvite.ask.title', { name: ask.name }), said('carrierInvite.ask.body', { name: ask.name })),
        link: '/?go=orders',
        data: { entityId: ask.entityId, name: ask.name, ...(ask.handle ? { handle: ask.handle } : {}) },
      });
      await this.tellBusiness(i, 'carrier_invite_ready', 'ready');
    }
  }

  /* --------------------------------------------------------------- the rest -- */

  /**
   * What is over is let go: an invitation nobody used, thirty days after it ended; one a fleet used and made nothing of, half a year
   * after; every one of a business that is gone. One whose fleet is gone (a sign-up never finished, an account closed) is free again.
   */
  settle(now = Date.now()): void {
    for (const i of [...this.invites.values()]) {
      if (!this.entities.find(i.entityId)) {
        this.invites.delete(i.inviteId);
        continue;
      }
      if (i.fleetDid && !this.fleetOf(i)) {
        delete i.fleetDid;
        delete i.usedAt;
        this.invites.set(i.inviteId, i);
      }
      const over = i.usedAt ? Date.parse(i.usedAt) + CARRIER_INVITE_KEPT_USED_DAYS * DAY : Date.parse(i.expiresAt) + CARRIER_INVITE_KEPT_ENDED_DAYS * DAY;
      if (over <= now) this.invites.delete(i.inviteId);
    }
  }

  private usedBy(i: CarrierInvite, fleetDid: string, now: number): void {
    i.fleetDid = fleetDid;
    i.usedAt = new Date(now).toISOString();
    this.invites.set(i.inviteId, i);
  }

  private async tellBusiness(i: CarrierInvite, kind: 'carrier_invite_used' | 'carrier_invite_ready', words: 'signedUp' | 'ready'): Promise<void> {
    const name = this.fleetOf(i)?.companyName ?? i.carrierName;
    await this.notifications?.notify(this.entities.get(i.entityId).did, {
      kind,
      ...noticeOf(said(`carrierInvite.${words}.title`, { name }), said(`carrierInvite.${words}.body`, { name })),
      link: '/?go=contracts',
      data: { inviteId: i.inviteId },
    });
  }

  private view(i: CarrierInvite, now: number): CarrierInviteView {
    const fleet = this.fleetOf(i);
    return {
      inviteId: i.inviteId,
      carrierName: i.carrierName,
      code: formatLinkCode(i.code),
      state: this.stateOf(i, now),
      createdAt: i.createdAt,
      createdBy: i.createdBy,
      expiresAt: i.expiresAt,
      ...(fleet ? { fleetName: fleet.companyName } : {}),
      ...(i.usedAt ? { usedAt: i.usedAt } : {}),
    };
  }

  private stateOf(i: CarrierInvite, now: number): CarrierInviteState {
    const fleet = this.fleetOf(i);
    if (!fleet) return Date.parse(i.expiresAt) > now ? 'sent' : 'ended';
    if (fleet.status === 'ACTIVE') return 'ready';
    return fleet.status === 'DRAFT' ? 'papers' : 'checking';
  }

  private askOf(i: CarrierInvite): CarrierInviteAsk {
    const e = this.entities.get(i.entityId);
    const handle = this.handles?.forId(e.entityId)?.handle;
    return { inviteId: i.inviteId, entityId: e.entityId, name: e.name, ...(e.jurisdiction ? { country: e.jurisdiction } : {}), ...(handle ? { handle } : {}), askedAt: i.usedAt ?? i.createdAt };
  }

  private of(entityId: string): CarrierInvite[] {
    return [...this.invites.values()].filter((i) => i.entityId === entityId);
  }

  private byCode(code: string): CarrierInvite | undefined {
    return code ? [...this.invites.values()].find((i) => i.code === code) : undefined;
  }

  private manager(did: string): FleetManager | undefined {
    return this.managers.list().find((m) => m.did === did);
  }

  /** The fleet that used it, while it is one: a closed account's is nobody's any more. */
  private fleetOf(i: CarrierInvite): FleetManager | undefined {
    const m = i.fleetDid ? this.manager(i.fleetDid) : undefined;
    return m && m.status !== 'SUSPENDED' ? m : undefined;
  }
}
