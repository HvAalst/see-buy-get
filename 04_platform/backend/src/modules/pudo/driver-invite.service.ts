import { Injectable, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { BusinessService } from './business.service';
import type { DriverInvitationView, DriverInvite, DriverInviteView, DriverStart } from './driver-invite.types';
import { DriverService } from './driver.service';
import { FleetManagerService } from './fleet-manager.service';
import { FleetService } from './fleet.service';
import type { FleetDriver } from './fleet.types';
import { formatLinkCode, newLinkCode, normaliseLinkCode } from './link-code';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { PartnerMemberService } from './partner-member.service';
import { PersonService } from './person.service';
import type { Person } from './person.types';

const DAY = 86_400_000;
/** How long an invitation is good. The office sends it again with one tap, and it is then good for as long again. */
export const DRIVER_INVITE_DAYS = 14;
/** One that is over or used says so to whoever opens it, this long, and is then deleted. */
export const DRIVER_INVITE_KEPT_DAYS = 30;

/** An account's roles that a fleet cannot vouch for: whoever has one of these needs a way back of their own. */
const MORE_THAN_DRIVING = new Set(['agent', 'mdp', 'fleet_manager', 'vendor']);

/**
 * 2026-12-30 — THE INVITATION OF A FLEET TO ITS OWN DRIVER (driver-invite.types.ts says what for).
 *
 * It is also WHAT STANDS IN FOR A RECOVERY EMAIL (the owner, asked: "build as recommended"). An address and a second code were the step a
 * driver who reads little stopped at. So a driver their fleet added chooses their first PIN without one, and whoever loses the PIN on a
 * phone it never worked on is let in by an invitation their office makes, beside the code to their own number: the office knows who drives
 * for it. Only for somebody who drives and no more: an account that also runs a shop, a hub, a store, a fleet or a company needs the email.
 */
@Injectable()
export class DriverInviteService implements OnModuleInit, OnModuleDestroy {
  /** By driver: one at a time. */
  private readonly invites = new PersistentMap<string, DriverInvite>('driver-invites');
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly drivers: DriverService,
    private readonly persons: PersonService,
    private readonly managers: FleetManagerService,
    @Optional() private readonly businesses?: BusinessService,
    @Optional() private readonly partners?: PartnerMemberService,
    @Optional() private readonly fleet?: FleetService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => this.settle(), 6 * 3_600_000);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /* ---------------------------------------------------------------- the office -- */

  /** Their invitation. Asked again while it is open, it is the same link, good for as long again: the one already sent keeps working. */
  invite(driverDid: string, lang: string | undefined, now: number = Date.now()): DriverInviteView {
    this.settle(now);
    const driver = this.drivers.get(driverDid);
    const phone = driver.managerDid && driver.status !== 'SUSPENDED' ? this.numberOf(driver, 'driver-invite-made') : undefined;
    if (!driver.managerDid || !phone) throw refused('INVALID_STATE', said('refuse.driverInvite.cannotInvite', { name: driver.displayName }));
    const held = this.invites.get(driverDid);
    const open = held && this.stateOf(held, now) === 'open' ? held : undefined;
    // The language said last stays, until another is chosen.
    const speaks = lang ?? open?.lang;
    const invite: DriverInvite = {
      driverDid,
      fleetDid: driver.managerDid,
      code: open?.code ?? newLinkCode(),
      ...(speaks ? { lang: speaks } : {}),
      createdAt: open?.createdAt ?? new Date(now).toISOString(),
      expiresAt: new Date(now + DRIVER_INVITE_DAYS * DAY).toISOString(),
      ...(open?.openedAt ? { openedAt: open.openedAt } : {}),
    };
    this.invites.set(driverDid, invite);
    return { code: formatLinkCode(invite.code), ...(speaks ? { lang: speaks } : {}), until: invite.expiresAt, phoneEnding: phone.slice(-3), again: this.wasIn(driver), ...(invite.openedAt ? { openedAt: invite.openedAt } : {}) };
  }

  /** How far each of these drivers is; nothing for one who drives. `drove`: whoever has a shift on record, from before this was counted. */
  startsOf(drivers: readonly FleetDriver[], drove: ReadonlySet<string>, now: number = Date.now()): Map<string, DriverStart> {
    this.settle(now);
    const out = new Map<string, DriverStart>();
    for (const d of drivers) {
      if (d.status === 'SUSPENDED') continue;
      const invite = this.invites.get(d.did);
      const state = invite ? this.stateOf(invite, now) : undefined;
      const started = Boolean(d.appStart?.shiftAt) || drove.has(d.did);
      if (invite && state === 'open') out.set(d.did, invite.openedAt ? { state: 'opened', at: invite.openedAt, until: invite.expiresAt } : { state: 'sent', until: invite.expiresAt });
      else if (started) continue;
      else if (d.appStart?.signedInAt) out.set(d.did, { state: 'signed_in', at: d.appStart.signedInAt });
      else out.set(d.did, invite && state === 'ended' ? { state: 'ended', until: invite.expiresAt } : { state: 'none' });
    }
    return out;
  }

  /* ---------------------------------------------------------------- the driver -- */

  /** What the link says to whoever opens it. The first time it is opened is kept: the office sees that it arrived. */
  read(rawCode: string, now: number = Date.now()): DriverInvitationView {
    const { invite, driver, phone } = this.find(rawCode, now);
    const state = this.stateOf(invite, now);
    if (state === 'open' && !invite.openedAt) this.invites.set(invite.driverDid, { ...invite, openedAt: new Date(now).toISOString() });
    return { state, name: driver.displayName, fleet: this.managers.get(invite.fleetDid).companyName, phoneEnding: phone.slice(-3), again: this.wasIn(driver), ...(invite.lang ? { lang: invite.lang } : {}), until: invite.expiresAt };
  }

  /** The number the code of this invitation goes to. */
  phoneOf(rawCode: string, now: number = Date.now()): { phone: string; again: boolean } {
    const { invite, driver, phone } = this.find(rawCode, now);
    if (this.stateOf(invite, now) !== 'open') throw refused('INVALID_STATE', said('refuse.driverInvite.over'));
    return { phone, again: this.wasIn(driver) };
  }

  /** They signed in: the first time is kept on their record, and the invitation is done. */
  signedIn(driverDid: string, now: number = Date.now()): void {
    this.drivers.noteAppStart(driverDid, 'signedInAt', now);
    const invite = this.invites.get(driverDid);
    if (invite && !invite.usedAt) this.invites.set(driverDid, { ...invite, usedAt: new Date(now).toISOString() });
  }

  /* ------------------------------------------------------------- instead of an email -- */

  /** The fleet that vouches for this account: they drive for it, and do nothing else with SeeBuyGet that others depend on. */
  fleetOf(person: Person): { did: string; name: string } | undefined {
    const active = person.roles.filter((r) => r.status === 'active');
    if (active.some((r) => MORE_THAN_DRIVING.has(r.role))) return undefined;
    if (this.businesses?.mine(person.personDid).some((m) => m.state === 'joined') || this.partners?.mine(person.personDid).some((m) => m.state === 'joined')) return undefined;
    for (const link of active) {
      const driver = link.role === 'driver' ? this.drivers.find(link.entityDid) : undefined;
      if (!driver?.managerDid || driver.status === 'SUSPENDED') continue;
      return { did: driver.managerDid, name: this.managers.get(driver.managerDid).companyName };
    }
    return undefined;
  }

  /** Whether this code is an open invitation of theirs: their office asked them in, now. */
  vouches(rawCode: string | undefined, person: Person, now: number = Date.now()): boolean {
    const code = normaliseLinkCode(rawCode ?? '');
    const invite = code ? [...this.invites.values()].find((i) => i.code === code) : undefined;
    return Boolean(invite && this.stateOf(invite, now) === 'open' && this.standing(invite) && person.roles.some((r) => r.role === 'driver' && r.status === 'active' && r.entityDid === invite.driverDid));
  }

  /* ------------------------------------------------------------------ the rest -- */

  /** What is over is let go, and so is the invitation of a driver who left the fleet that asked, or closed their account. */
  settle(now: number = Date.now()): void {
    for (const i of [...this.invites.values()]) {
      const over = Date.parse(i.usedAt ?? i.expiresAt) + DRIVER_INVITE_KEPT_DAYS * DAY;
      if (over <= now || !this.standing(i)) this.invites.delete(i.driverDid);
    }
  }

  /** Whether they were in the app before: signed in, or with a shift on record from before that was kept. Then the invitation lets them in AGAIN. */
  private wasIn(driver: FleetDriver): boolean {
    return Boolean(driver.appStart?.signedInAt || driver.appStart?.shiftAt || this.fleet?.list().some((a) => a.driverDid === driver.did));
  }

  private standing(i: DriverInvite): boolean {
    const driver = this.drivers.find(i.driverDid);
    return Boolean(driver && driver.managerDid === i.fleetDid && driver.status !== 'SUSPENDED');
  }

  private stateOf(i: DriverInvite, now: number): 'open' | 'used' | 'ended' {
    return i.usedAt ? 'used' : Date.parse(i.expiresAt) > now ? 'open' : 'ended';
  }

  private find(rawCode: string, now: number): { invite: DriverInvite; driver: FleetDriver; phone: string } {
    this.settle(now);
    const code = normaliseLinkCode(rawCode);
    const invite = code ? [...this.invites.values()].find((i) => i.code === code) : undefined;
    const driver = invite ? this.drivers.find(invite.driverDid) : undefined;
    const phone = driver ? this.numberOf(driver, 'driver-invite-opened') : undefined;
    if (!invite || !driver || !phone) throw refused('NOT_FOUND', said('refuse.driverInvite.unknown'), { field: 'code' });
    return { invite, driver, phone };
  }

  private numberOf(driver: FleetDriver, purpose: string): string | undefined {
    return this.drivers.phoneForStaff(driver.did, driver.managerDid ?? driver.did, purpose);
  }
}
