import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { MailService } from '../../foundation/mail/mail.service';
import { PersonService } from './person.service';
import { Person } from './person.types';
import { ParcelService } from './parcel.service';
import { DispatchService } from './dispatch.service';
import { AgentService } from './agent.service';
import { DriverService } from './driver.service';
import { FleetManagerService } from './fleet-manager.service';
import { VendorService } from './vendor.service';
import { AccountService } from './account.service';
import { NotificationService } from './notification.service';
import { IdDisputeService } from './id-dispute.service';
import { AccountMoveService } from './account-move.service';
import { PayoutNumberService } from './payout-number.service';
import { BegunFormService } from './begun-form.service';
import { BusinessService } from './business.service';
import { PartnerMemberService } from './partner-member.service';
import { noticeOf, said } from './notice-words/say';
import { ReaderLanguageService, addresseeOf } from './reader-language.service';
import { TrainingService } from './training.service';
import { WorkDaysService } from './work-days.service';
import { RatingReviewService } from './rating-review.service';
import { JoinDeskService } from './join-desk.service';
import { OwnReceiptService } from './own-receipt.service';
import { StopDeskService } from './stop-desk.service';
import { SellerService } from './seller.service';
import { PayoutService } from '../../foundation/payouts/payout.service';
import { refused } from './notice-words/refuse';

/** Four years without a sign-in, and the owner is told the account can be closed (the user, 2026-10-22). */
export const INACTIVE_MONTHS = 48;
/** How often the notice is looked for: often enough to be on the day, rarely enough to cost nothing. */
const SWEEP_MS = 6 * 60 * 60 * 1000;

/** What keeps an account from closing, by kind: the app says each in the reader's words. */
export type OpenKind =
  | 'parcels' // parcels they sent, or are to collect, still on their way
  | 'shop-parcels' // parcels at, or on their way to or from, a shop of theirs
  | 'shop-money' // a shop's float, or credit it owes
  | 'loads' // loads aboard as a driver
  | 'driver-money' // earned as a driver and not yet paid
  | 'fleet-drivers' // a fleet of theirs still has drivers
  | 'fleet-loads' // loads a fleet of theirs is carrying
  | 'hub' // a sort hub: taken off the network by SeeBuyGet staff first
  | 'store-parcels' // a store's parcels still on their way
  | 'store-orders' // a store's orders not yet shipped
  | 'store-money' // a store's balance
  | 'claims' // a claim on a load they carried, posted or shipped
  | 'id-dispute' // a dispute over the national ID on a registration of theirs
  | 'account-move'; // somebody asked staff to move this account to another number

export interface ClosingStanding {
  /** Told it can be closed, since when. Absent: it cannot be closed yet. */
  closableSince?: string;
  /** What is still open, when it can be closed at all. Empty: it can be closed now. */
  open: Array<{ kind: OpenKind; count?: number }>;
}

/** The day `months` after `iso`, in UTC. */
export function monthsAfter(iso: string, months: number): number {
  const d = new Date(iso);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.getTime();
}

const DONE_PARCEL = new Set(['Delivered', 'Voided', 'Returned', 'Lost']);
const LOAD_MOVING = new Set(['ordered', 'claimed', 'in_transit']);

/**
 * CLOSING AN ACCOUNT (the user, 2026-10-22): "After it is inactive for 48 months the account owner will be informed that
 * his inactive account can be closed" — and the four answers that settled the rest: the owner closes it, from Settings;
 * only when NOTHING is open; and closing removes personal details only.
 *
 * THE NOTICE. Every few hours, each account that has gone 48 months without a sign-in (counted from its last, or from
 * when it was made) and was not told since is told: in the app, wherever it signs in, and by email where it has one —
 * both of which reach it even muted. From then Settings offers "Close my account". Nothing closes by itself.
 *
 * THE CLOSE. Asked with the PIN, refused while anything is open — said thing by thing — and then, in order: every
 * role's own record forgets its owner (their shop, driving, fleet, store), their number leaves every parcel, payout and
 * business, every email-and-password sign-in made with their number goes, and last the person: vault, photo, PIN,
 * devices, email, and the number itself. Every session ends. What stays is what other people's records point at —
 * parcels, hand-overs, consignment notes — reading "closed account" where the person was.
 */
@Injectable()
export class AccountClosingService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(AccountClosingService.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly persons: PersonService,
    private readonly parcels: ParcelService,
    private readonly dispatch: DispatchService,
    private readonly agents: AgentService,
    private readonly drivers: DriverService,
    private readonly fleets: FleetManagerService,
    private readonly vendors: VendorService,
    private readonly accounts: AccountService,
    private readonly notifications: NotificationService,
    private readonly idDisputes: IdDisputeService,
    private readonly moves: AccountMoveService,
    private readonly payoutNumbers: PayoutNumberService,
    private readonly businesses: BusinessService,
    @Optional() private readonly mail?: MailService,
    @Optional() private readonly partnerMembers?: PartnerMemberService,
    // 2026-11-27 — the language the person reads their app in: its last email in it, then forgotten with the account.
    @Optional() private readonly readers?: ReaderLanguageService,
    // 2026-12-14 — the lessons it took and passed: kept with the account, and gone with it.
    @Optional() private readonly training?: TrainingService,
    // 2026-12-15 — how each payment run went for the account: gone with it.
    @Optional() private readonly payouts?: PayoutService,
    // 2026-12-26 — what it began filling in for a business and never sent.
    @Optional() private readonly begun?: BegunFormService,
    // 2026-12-27 — what was counted of its work, for its own numbers.
    @Optional() private readonly work?: WorkDaysService,
    // 2026-12-27 — what was said and decided about a driver's low rating.
    @Optional() private readonly ratingReviews?: RatingReviewService,
    // 2026-12-30 — a photo of their ID that still waits, and where their buyers paid them, for whoever sold in a chat.
    @Optional() private readonly sellers?: SellerService,
    // 2027-01-01 — what was said and decided when one of us stopped it.
    @Optional() private readonly stopDesk?: StopDeskService,
    @Optional() private readonly joinDesk?: JoinDeskService,
    // 2027-01-02 — the numbers it typed from its receipts, and the pictures with them.
    @Optional() private readonly ownReceipts?: OwnReceiptService,
  ) {}

  onApplicationBootstrap(): void {
    void this.sweep().catch((err: Error) => this.logger.warn(`the closing notice did not run: ${err.message}`));
    this.timer = setInterval(() => void this.sweep().catch((err: Error) => this.logger.warn(`the closing notice did not run: ${err.message}`)), SWEEP_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Is this account due the notice: 48 months since it last signed in (or was made), and not told since? */
  due(person: Person, now: number = Date.now()): boolean {
    if (person.closedAt) return false;
    const last = person.lastSignInAt ?? person.createdAt;
    if (!last || monthsAfter(last, INACTIVE_MONTHS) > now) return false;
    // Told already, and not signed in since: once for each four years without a sign-in, never every day.
    return !person.closableNoticeAt || person.closableNoticeAt < last;
  }

  /** Tell every account that is due. Returns how many were told. */
  async sweep(now: number = Date.now()): Promise<number> {
    let told = 0;
    for (const person of this.persons.everyone()) {
      if (!this.due(person, now)) continue;
      const last = person.lastSignInAt ?? person.createdAt;
      this.persons.markClosable(person.personDid, now);
      await this.tell(person, last);
      told += 1;
    }
    return told;
  }

  private async tell(person: Person, last: string): Promise<void> {
    const payload = {
      // About the account itself: it reaches the owner even with the account muted.
      kind: 'security' as const,
      ...noticeOf(said('accountClosing.closable.title'), said('accountClosing.closable.body')),
      link: '/',
    };
    // Wherever they sign in: as themselves, and as each shop, driver, fleet or store of theirs.
    const owners = [person.personDid, ...person.roles.filter((r) => r.role !== 'consumer' && r.entityDid).map((r) => r.entityDid)];
    for (const owner of new Set(owners)) await this.notifications.notify(owner, payload).catch(() => undefined);
    const address = this.persons.emailOf(person);
    if (address) await this.mail?.send('account-may-close', { address }, { lastSignInAt: last }).catch(() => false);
  }

  /** Can this account be closed, and if so what is still open — for Settings, before the PIN is asked. */
  standing(personDid: string): ClosingStanding {
    const person = this.persons.requireByDid(personDid);
    if (!person.closableSince || person.closedAt) return { open: [] };
    return { closableSince: person.closableSince, open: this.openOf(person) };
  }

  /** Everything that keeps this account from closing, by kind, across every role it owns. */
  openOf(person: Person): ClosingStanding['open'] {
    const open: ClosingStanding['open'] = [];
    const add = (kind: OpenKind, count: number) => {
      if (count > 0) open.push({ kind, count });
    };
    const roles = person.roles.filter((r) => r.role !== 'consumer' && r.entityDid);
    const dids = new Set([person.personDid, ...roles.map((r) => r.entityDid)]);

    add('parcels', this.parcels.openFor(person.personDid));
    for (const role of roles) {
      const did = role.entityDid;
      if (role.role === 'agent') {
        add('shop-parcels', this.parcels.list({ agentDid: did }).filter((p) => !DONE_PARCEL.has(p.status)).length);
        const balance = this.agents.balance(did) ?? 0;
        add('shop-money', Math.abs(balance) >= 0.01 || this.agents.creditOwed(did) >= 0.01 ? 1 : 0);
      } else if (role.role === 'driver') {
        add('loads', this.dispatch.loadsAboard(did));
        add('driver-money', this.dispatch.driverJobsSummary(did, {}).unpaid >= 0.01 ? 1 : 0);
      } else if (role.role === 'fleet_manager') {
        add('fleet-drivers', this.drivers.list({ managerDid: did }).filter((d) => d.status !== 'SUSPENDED').length);
        add('fleet-loads', this.dispatch.listFreight().filter((f) => LOAD_MOVING.has(f.status) && this.dispatch.carrierOf(f) === did).length);
      } else if (role.role === 'mdp') {
        // A sort hub is part of every route through its zones: SeeBuyGet staff take it off the network first.
        add('hub', 1);
      } else if (role.role === 'vendor') {
        const store = this.vendors.byDid(did);
        if (store) {
          add('store-parcels', this.parcels.list({ vendorId: store.vendorId }).filter((p) => !DONE_PARCEL.has(p.status)).length);
          add('store-orders', this.vendors.checkoutsFor(store.vendorId).length);
          add('store-money', Math.abs(this.vendors.balanceOrNone(store.vendorId) ?? 0) >= 0.01 ? 1 : 0);
        }
      }
    }
    add(
      'claims',
      this.dispatch.openFreightClaims().filter((f) => {
        const posted = (f as { postedByDid?: string }).postedByDid;
        return [f.claimedBy, f.shipperDid, posted, this.dispatch.carrierOf(f)].some((d) => d && dids.has(d));
      }).length,
    );
    add('id-dispute', this.idDisputes.against(person.personDid) ? 1 : 0);
    add('account-move', this.moves.openAgainst(person.personDid) ? 1 : 0);
    return open;
  }

  /**
   * CLOSE IT — the owner, with their PIN, once told it can be closed and with nothing open. Personal details only:
   * see the class comment for what goes and what stays. Answers what the app needs to say it is done; the session that
   * asked has ended with every other.
   */
  async close(personDid: string, pin: string, now: number = Date.now()): Promise<{ closedAt: string }> {
    const person = this.persons.requireByDid(personDid);
    if (person.closedAt) return { closedAt: person.closedAt };
    if (!person.closableSince) {
      throw refused('INVALID_STATE', said('refuse.accountClosing.thisAccountCannotBeClosed'), { reason: 'not_closable' });
    }
    // The PIN, as for every change that cannot be undone: an open session is not proof of who holds the phone.
    this.persons.confirmPin(personDid, pin);
    const open = this.openOf(person);
    if (open.length) throw refused('INVALID_STATE', said('refuse.accountClosing.thisAccountStillHasSomething'), { reason: 'still_open', open });

    // Told on the way out, at the address that is about to go: a close somebody else made with a stolen PIN is an alarm.
    const address = this.persons.emailOf(person);
    if (address) {
      await this.mail
        // 2026-11-27 — in the language the person read their app in, where all of it is written there.
        ?.send('account-safety', addresseeOf(this.readers, personDid, address), { headline: said('accountSafety.closed.title'), what: said('accountSafety.closed.what'), next: said('accountSafety.closed.next'), when: new Date(now).toISOString() })
        .catch(() => false);
    }

    const phoneHash = person.phoneHash;
    for (const role of person.roles) {
      const did = role.entityDid;
      if (!did || role.role === 'consumer') continue;
      // Its numbers are kept under the store's own id, not its sign-in's: read before the store forgets its owner.
      const storeId = role.role === 'vendor' ? this.vendors.byDid(did)?.vendorId : undefined;
      if (role.role === 'agent') this.agents.forgetOwner(did);
      else if (role.role === 'driver') this.drivers.forgetOwner(did);
      else if (role.role === 'fleet_manager') this.fleets.forgetOwner(did);
      else if (role.role === 'vendor') this.vendors.forgetOwner(did);
      if (role.role === 'driver') this.ratingReviews?.forget(did);
      // 2027-01-01 — and what was written down as they were let in (join-desk.service.ts).
      if (role.role === 'agent') this.joinDesk?.forget('shop', did);
      else if (role.role === 'driver') this.joinDesk?.forget('driver', did);
      if (role.role === 'agent') this.stopDesk?.forget('shop', did);
      else if (role.role === 'driver') this.stopDesk?.forget('driver', did);
      else if (role.role === 'fleet_manager') this.stopDesk?.forget('fleet', did);
      if (storeId) this.sellers?.forget(storeId);
      if (storeId) this.ownReceipts?.forgetPayer({ kind: 'vendor', id: storeId });
      else if (role.role === 'agent') this.ownReceipts?.forgetPayer({ kind: 'agent', id: did });
      this.payoutNumbers.forget(did);
      this.payouts?.forgetRunOutcomes(did);
      this.training?.forget(did);
      this.work?.forget(storeId ?? did, now); // 2026-12-27 — what was counted of their work (work-days.service.ts)
    }
    // A fleet's office learns under the person's own name.
    this.training?.forget(personDid);
    // 2027-01-02 — what was asked about it (to move it to another number), and how whoever asked was checked.
    this.moves.forgetPerson(personDid);
    this.parcels.forgetPerson(phoneHash, personDid, address);
    this.businesses.forgetPerson(personDid, phoneHash, now);
    this.begun?.forgetPerson(personDid);
    // 2026-11-20 — and every place it held in a partner's app (the payments plan, 3c).
    this.partnerMembers?.forgetPerson(personDid, phoneHash, now);
    this.accounts.forgetForPhone(phoneHash);
    // 2026-11-27 — and the language its emails were written in.
    this.readers?.forget(personDid);
    // 2026-12-28 — their notices, as themselves and as each role of theirs, and the phones those went to: read before the person's roles go.
    const theirs = new Set([personDid, ...person.roles.filter((r) => r.role !== 'consumer' && r.entityDid).map((r) => r.entityDid)]);
    const closed = this.persons.close(personDid, now);
    for (const did of theirs) this.notifications.forgetOwner(did);
    this.logger.log(`an account was closed by its owner (${personDid})`);
    return { closedAt: closed.closedAt as string };
  }
}
