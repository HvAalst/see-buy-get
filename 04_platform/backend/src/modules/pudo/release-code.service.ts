import { Injectable, Optional } from '@nestjs/common';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { isPlausiblePhone } from '../../foundation/identity/phone';
import { accountFor } from './addressed-to';
import { AgentService } from './agent.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { ParcelService } from './parcel.service';
import { PersonService } from './person.service';
import { isCollectable, type Parcel } from './pudo.types';
import { CODE_CALL_MINUTES, CODE_SIDES, type CodeCalled, type CodeCallSaid, type CodeHeld, type CodeReach, type CodeReader, type CodeSide, type ReleaseCodeDesk, type ReleaseCodeGiven } from './release-code.types';
import { SaleService } from './sale.service';
import { StaffReadService } from './staff-reads.service';

interface StaffMember {
  name: string;
  key: string;
}

/** What one of us did about one parcel's code in the last half hour. */
interface OwnCall {
  opened?: { side: CodeSide; at: number };
  called?: CodeCalled & { ms: number };
}

/** A NEW CODE TO COLLECT A PARCEL, for staff (release-code.types.ts): who reads it, whom to call, and what came of it. */
@Injectable()
export class ReleaseCodeService {
  /**
   * parcel · one of us → their call. In memory: it counts for half an hour, and who was called about which parcel is not a thing to keep beyond it.
   * What stays is on the parcel (a new code was read out, to whom) and in "What staff opened" (whose number, by whom). A restart asks for the call again.
   */
  private readonly calls = new Map<string, OwnCall>();

  constructor(
    private readonly parcels: ParcelService,
    private readonly agents: AgentService,
    private readonly persons: PersonService,
    private readonly reads: StaffReadService,
    @Optional() private readonly sales?: SaleService,
  ) {}

  desk(parcelId: string, staff: StaffMember, now: number = Date.now()): ReleaseCodeDesk {
    const p = this.parcels.get(parcelId);
    const notNow = !isCollectable(p.status) ? 'notReady' : p.sale?.unwantedAt && !p.sale.backAt ? 'notTaken' : undefined;
    const heldUntil = this.parcels.codeHeldUntil(p, now);
    const mine = this.callOf(parcelId, staff, now);
    return {
      parcelId: p.parcelId,
      ...(p.destAgentDid ? { atShop: this.agents.find(p.destAgentDid)?.shopName } : {}),
      ...(notNow ? { notNow } : {}),
      ...(p.otpLockedAt ? { closedAt: p.otpLockedAt } : {}),
      readers: notNow ? [] : this.readersOf(p),
      ...(heldUntil ? { heldUntil } : {}),
      call: notNow || heldUntil ? [] : CODE_SIDES.filter((side) => Boolean(this.numberOf(p, side))),
      held: this.heldOf(p),
      ...(mine?.called ? { called: { side: mine.called.side, said: mine.called.said, ...(mine.called.right === undefined ? {} : { right: mine.called.right }), at: mine.called.at, by: mine.called.by } } : {}),
      mayRead: this.mayRead(mine),
    };
  }

  /** THE NUMBER ON THE PARCEL, opened when it is pressed, and noted in the name of whoever opens it. Never the number somebody calls us from. */
  reach(parcelId: string, side: CodeSide, staff: StaffMember, actor: IntrospectionResult | undefined, now: number = Date.now()): CodeReach {
    const p = this.parcels.get(parcelId);
    const desk = this.desk(parcelId, staff, now);
    const phone = desk.call.includes(side) ? this.numberOf(p, side) : undefined;
    if (!phone) return { held: false };
    const country = this.countryOf(p);
    this.reads.note(actor, 'GET sbg/parcels/:id/release-code/reach', `the ${side}'s number of ${p.parcelId}`, now, country ? [country] : undefined);
    // A call to somebody else starts over: an answer counts for the one who gave it.
    this.calls.set(keyOf(parcelId, staff), { opened: { side, at: now } });
    return { held: true, phone };
  }

  /** What came of that call, by whoever opened the number. */
  called(parcelId: string, staff: StaffMember, saying: { side: CodeSide; said: CodeCallSaid; right?: boolean }, now: number = Date.now()): ReleaseCodeDesk {
    this.parcels.get(parcelId);
    const mine = this.callOf(parcelId, staff, now);
    if (mine?.opened?.side !== saying.side) throw refused('INVALID_STATE', said('refuse.releaseCode.callFirst'), { field: 'side' });
    if (saying.said === 'theirs' && saying.right === undefined) throw refused('FIELD_REQUIRED', said('refuse.releaseCode.sayRight'), { field: 'right' });
    mine.called = { side: saying.side, said: saying.said, ...(saying.said === 'theirs' ? { right: saying.right } : {}), at: new Date(now).toISOString(), by: staff.name, ms: now };
    return this.desk(parcelId, staff, now);
  }

  /**
   * A NEW CODE. To whoever reads it by themselves, and then staff are not shown it; or read out on the phone, by the one of us who called the number
   * on the parcel and heard the right answer. The old code stops working either way.
   */
  give(parcelId: string, staff: StaffMember, onThePhone: boolean, now: number = Date.now()): ReleaseCodeGiven {
    const p = this.parcels.get(parcelId);
    const desk = this.desk(parcelId, staff, now);
    if (desk.notNow === 'notTaken') throw refused('INVALID_STATE', said('refuse.sale.notTaken'));
    if (!onThePhone) {
      // Said before it is turned round: a new code nobody can read is a parcel nobody can collect.
      if (!desk.notNow && !desk.readers.length) throw refused('INVALID_STATE', said('refuse.releaseCode.nobodyReads'));
      this.parcels.reissueRelease(parcelId, staff.name);
      this.calls.delete(keyOf(parcelId, staff));
      return { sentTo: desk.readers };
    }
    if (desk.heldUntil) throw refused('INVALID_STATE', said('refuse.releaseCode.held'));
    if (!desk.notNow && !this.callable(p)) throw refused('INVALID_STATE', said('refuse.releaseCode.storePasses'));
    const mine = this.callOf(parcelId, staff, now);
    if (!desk.notNow && !this.mayRead(mine)) throw refused('INVALID_STATE', said('refuse.releaseCode.callFirst'));
    const side = mine?.called?.side ?? 'receiver';
    const given = this.parcels.reissueRelease(parcelId, staff.name, side);
    this.calls.delete(keyOf(parcelId, staff));
    return { sentTo: desk.readers, ...(given.otp ? { code: given.otp } : {}) };
  }

  /* ------------------------------------------------------------------------------------------------------ what we know -- */

  /** Who reads a new code without us: the same people the apps show it to (ParcelService.codeShownTo), and where else it goes. */
  private readersOf(p: Parcel): CodeReader[] {
    if (p.sale?.backAt) return ['seller'];
    const has = (side: CodeSide): boolean => Boolean(accountFor(side === 'receiver' ? this.parcels.receiverOf(p) : this.parcels.senderOf(p), this.persons));
    const receiver: CodeReader[] = has('receiver') ? ['receiver'] : [];
    if (p.sale) return [...receiver, 'order'];
    if (p.vendorId) return [...receiver, ...(p.codeEmailedAt && p.buyerEmail && p.receiverName && p.collectionCode ? (['email'] as const) : []), 'store'];
    return [...receiver, ...(has('sender') ? (['sender'] as const) : [])];
  }

  /** A code of four digits that one of two people collects with. A store's is long, and the store passes it on. */
  private callable(p: Parcel): boolean {
    return !p.collectionCode && !p.sale?.backAt;
  }

  /**
   * The number on the parcel. Not where whoever it belongs to has moved to another one since: the old number may be somebody else's by now. And never
   * the seller's of something sold in a chat: with its code they would collect what somebody paid for.
   */
  private numberOf(p: Parcel, side: CodeSide): string | undefined {
    if (!this.callable(p) || (p.sale && side === 'sender')) return undefined;
    const phone = (side === 'receiver' ? p.receiverMobile : p.senderMobile)?.trim();
    if (!phone || !isPlausiblePhone(phone)) return undefined;
    const to = side === 'receiver' ? this.parcels.receiverOf(p) : this.parcels.senderOf(p);
    const owner = to.owner ? this.persons.findByDid(to.owner) : undefined;
    return owner && owner.phoneHash !== to.hash ? undefined : phone;
  }

  private heldOf(p: Parcel): CodeHeld {
    const from = p.originAgentDid ? this.agents.find(p.originAgentDid) : undefined;
    const sale = p.sale && p.destAgentDid ? this.orderedOf(p) : undefined;
    const sender = p.sale || p.vendorId ? undefined : accountFor(this.parcels.senderOf(p), this.persons);
    const name = sender ? this.persons.profile(sender).displayName : undefined;
    const handedIn = p.acceptedAt ?? p.scans[0]?.at;
    // The town as well: it is what whoever it is for is asked, and “the blue gate next to the market” does not say it.
    const where = from?.physicalAddress ?? from?.landmark;
    const town = from?.zone ?? p.originZone;
    const place = [where, town && !where?.toLowerCase().includes(town.toLowerCase()) ? town : undefined].filter(Boolean).join(', ');
    return {
      ...(from ? { fromShop: from.shopName } : {}),
      ...(place ? { fromPlace: place } : {}),
      ...(handedIn ? { handedInAt: handedIn } : {}),
      ...(name ? { senderName: name } : {}),
      ...(sale ?? {}),
    };
  }

  private orderedOf(p: Parcel): Pick<CodeHeld, 'ordered' | 'seller'> | undefined {
    try {
      const o = this.sales?.atCounter(p.destAgentDid!, p.parcelId);
      return o ? { ordered: o.what, seller: o.seller } : undefined;
    } catch {
      return undefined; // its order is gone or not at this counter: the other facts stand
    }
  }

  private countryOf(p: Parcel): string | undefined {
    const at = this.agents.find(p.destAgentDid ?? p.originAgentDid ?? '');
    return at ? this.agents.countryOf(at) : undefined;
  }

  /* --------------------------------------------------------------------------------------------------------- the call -- */

  /** What this one of us did about it, while it counts. What is older is let go of as it is met. */
  private callOf(parcelId: string, staff: StaffMember, now: number): OwnCall | undefined {
    const fresh = (c: OwnCall): boolean => now - (c.opened?.at ?? 0) <= CODE_CALL_MINUTES * 60_000;
    for (const [key, c] of this.calls) if (!fresh(c)) this.calls.delete(key);
    return this.calls.get(keyOf(parcelId, staff));
  }

  private mayRead(mine: OwnCall | undefined): boolean {
    return mine?.called?.said === 'theirs' && mine.called.right === true;
  }
}

const keyOf = (parcelId: string, staff: StaffMember): string => `${parcelId}|${staff.key}`;
