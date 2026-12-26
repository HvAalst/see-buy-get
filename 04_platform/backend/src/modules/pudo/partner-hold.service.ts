import { Injectable, Optional } from '@nestjs/common';
import { EntityService } from '../../foundation/entity/entity.service';
import type { Entity } from '../../foundation/entity/entity.types';
import { CarrierSettleService } from './carrier-settle.service';
import { said } from './notice-words/say';
import { refused } from './notice-words/refuse';
import type { PartnerHoldView } from './partner-hold.types';
import { PartnerMemberService } from './partner-member.service';

/** A hold is for now. Longer than this, our staff are asked to look again: lift it, or take the permission back. */
export const HOLD_LOOK_AGAIN_DAYS = 14;
const DAY = 86_400_000;

/**
 * 2026-12-26 — A PARTNER'S WORK PUT ON HOLD BY OUR STAFF (the owner: "I recommend that staff can put the partner activities on hold").
 *
 * Common practice for a platform and the companies that trade on it: a hold is for now, one member of staff puts it there at once and
 * says why, the company reads those words the same moment and where to answer, and one member of staff lifts it. Ending the work for good
 * is another thing (CarrierPermitService.end; a country's level), so a hold older than two weeks is brought back to our staff.
 *
 * WHAT STOPS: every NEW parcel under the partner's name — the ones a carrier sells where we only match, or all those of a country where a
 * partner stands in for us. WHAT DOES NOT: a parcel on its way goes on, everybody who handles it is paid by the partner, and its own
 * people keep their app, where they pay, read and answer.
 */
@Injectable()
export class PartnerHoldService {
  constructor(
    private readonly entities: EntityService,
    @Optional() private readonly members?: PartnerMemberService,
    @Optional() private readonly weeks?: CarrierSettleService,
  ) {}

  viewFor(entityId: string): PartnerHoldView {
    const e = this.partner(entityId);
    return { entityId, name: e.name, held: Boolean(e.hold), ...(e.hold ? { since: e.hold.at, by: e.hold.by, reason: e.hold.reason } : {}) };
  }

  hold(entityId: string, reason: string, by: string, now: number = Date.now()): PartnerHoldView {
    const e = this.partner(entityId);
    if (e.status === 'draft') throw refused('INVALID_STATE', said('refuse.hold.notSwitchedOn', { name: e.name }));
    if (e.hold) throw refused('INVALID_STATE', said('refuse.hold.already', { name: e.name }));
    this.entities.setHold(entityId, { reason: reason.trim() }, { name: by, byStaff: true }, undefined, now);
    this.members?.tellHold(entityId, { on: true, reason: reason.trim(), at: new Date(now).toISOString() });
    // Whoever booked with it and has not handed the parcel in yet is told now, not at a shop's counter.
    this.weeks?.lookAtBookings(now);
    return this.viewFor(entityId);
  }

  lift(entityId: string, note: string | undefined, by: string, now: number = Date.now()): PartnerHoldView {
    const e = this.partner(entityId);
    if (!e.hold) throw refused('INVALID_STATE', said('refuse.hold.notOnHold', { name: e.name }));
    this.entities.setHold(entityId, undefined, { name: by, byStaff: true }, note?.trim() || undefined, now);
    this.members?.tellHold(entityId, { on: false, at: new Date(now).toISOString() });
    this.weeks?.lookAtBookings(now);
    return this.viewFor(entityId);
  }

  /** Every partner on hold, wherever it works: the console's list has them, also one that never sold a trip itself. */
  heldNow(): Entity[] {
    return this.entities.list().filter((e) => e.kind === 'partner' && Boolean(e.hold));
  }

  /** On hold longer than two weeks: looked at again, and once more every two weeks (staff-notice.sources.ts). */
  staffWaiting(now: number = Date.now()): Array<{ entityId: string; country: string; id: string }> {
    return this.heldNow().flatMap((e) => {
      const times = Math.floor((now - Date.parse((e.hold as { at: string }).at)) / (HOLD_LOOK_AGAIN_DAYS * DAY));
      return times >= 1 ? [{ entityId: e.entityId, country: e.jurisdiction ?? '', id: `${e.entityId}:${(e.hold as { at: string }).at}:${times}` }] : [];
    });
  }

  private partner(entityId: string): Entity {
    const e = this.entities.find(entityId);
    if (e?.kind !== 'partner') throw refused('NOT_FOUND', said('refuse.hold.noSuchPartner'));
    return e;
  }
}
