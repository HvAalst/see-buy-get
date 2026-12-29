import { Injectable, Optional } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { AuthService } from '../../foundation/auth/auth.service';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { isStaffAccount } from '../../foundation/auth/setup-key';
import { staffGateHolds } from '../../foundation/auth/staff-gate';
import { EntityService } from '../../foundation/entity/entity.service';
import { said } from './notice-words/say';
import { refused } from './notice-words/refuse';
import { PartnerContactService } from './partner-contact.service';
import { PartnerMemberService, type PartnerSession } from './partner-member.service';
import { StaffReadService } from './staff-reads.service';

/** A code is for the tab that opens now. */
export const LOOK_CODE_MS = 2 * 60_000;

interface Waiting {
  entityId: string;
  staff: { key: string; name: string };
  until: number;
}

/**
 * 2026-12-29 — THE PARTNER APP, AS THE PARTNER SEES IT, OPENED FROM THE CONSOLE (foundation/auth/looking-along.ts says what the sign-in
 * can and cannot do). The console asks for a code, opens the Partner app with it after the `#` of the address — which reaches no server
 * and no log — and the app takes it once for a sign-in that only reads. A code is kept as its fingerprint, in memory: a restart of the
 * server ends the ones not yet used, which are two minutes old at most.
 *
 * Who may: staff with the money role in the partner's country, who read the same figures in the console, and the partner's contacts, for
 * that partner alone. Asked again on every request, so taking somebody off as contact holds from their next tap. That they looked is
 * written in the log of what staff opened.
 */
@Injectable()
export class PartnerLookService {
  private readonly codes = new Map<string, Waiting>();

  constructor(
    private readonly entities: EntityService,
    private readonly members: PartnerMemberService,
    private readonly contacts: PartnerContactService,
    private readonly auth: AuthService,
    @Optional() private readonly reads?: StaffReadService,
  ) {
    this.members.readLookers((entityId, staffKey) => this.contacts.mayLook(entityId, staffKey));
  }

  /** The console asks. */
  start(entityId: string, actor: IntrospectionResult, now: number = Date.now()): { code: string } {
    const entity = this.entities.find(entityId);
    if (!entity || entity.kind !== 'partner') throw refused('NOT_FOUND', said('refuse.partnerMember.thereIsNoSuchPartner'));
    // On a laptop too: whoever looks is on record by their own account, so the shared key looks along with nobody.
    if (!isStaffAccount(actor) || !actor.actorName) throw refused('FORBIDDEN', said('refuse.partnerLook.ownSignIn'));
    const key = actor.revocationKey as string;
    if (!this.contacts.mayLook(entityId, key)) throw refused('FORBIDDEN', said('refuse.partnerLook.notYours'));
    if (!this.contacts.isContact(entityId, key)) {
      // The money role's own door, by the money role's own rule: its lesson first (staff-gate.ts).
      const owed = staffGateHolds(actor, 'money');
      if (owed) throw refused('FORBIDDEN', said('refuse.training.passFirst', { lesson: owed.title, minutes: owed.minutes }), { reason: 'training', moduleId: owed.moduleId });
    }
    for (const [k, w] of this.codes) if (w.until <= now) this.codes.delete(k);
    const code = `pl_${randomBytes(24).toString('base64url')}`;
    this.codes.set(fingerprint(code), { entityId, staff: { key, name: actor.actorName }, until: now + LOOK_CODE_MS });
    this.reads?.note(actor, 'GET /v1/sbg/partner/me', entityId, now, entity.jurisdiction ? [entity.jurisdiction] : undefined);
    return { code };
  }

  /** The Partner app takes it: once. */
  take(code: string, now: number = Date.now()): PartnerSession {
    const k = fingerprint(code.trim());
    const w = this.codes.get(k);
    this.codes.delete(k);
    if (!w || w.until <= now || !this.contacts.mayLook(w.entityId, w.staff.key)) throw refused('NOT_FOUND', said('refuse.partnerLook.ended'));
    const entity = this.entities.get(w.entityId);
    const token = this.auth.mintLookingSession({ did: entity.did, tenant: entity.entityId, name: w.staff.name, staffKey: w.staff.key });
    return { token: token as never, partner: this.members.meForLook(entity.entityId, w.staff.name) };
  }
}

const fingerprint = (code: string): string => createHash('sha256').update(code).digest('hex');
