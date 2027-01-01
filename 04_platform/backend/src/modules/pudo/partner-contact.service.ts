import { Injectable, Optional } from '@nestjs/common';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { reaches } from '../../foundation/auth/staff-countries';
import { STAFF_KEY_PREFIX } from '../../foundation/auth/setup-key';
import { staffMay } from '../../foundation/auth/staff-roles';
import { EntityService } from '../../foundation/entity/entity.service';
import type { Entity } from '../../foundation/entity/entity.types';
import { OperatorAccountService, operatorKey } from '../../foundation/entity/operator-account.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { said } from './notice-words/say';
import { refused } from './notice-words/refuse';
import { PartnerMemberService } from './partner-member.service';
import { MAX_OTHER_CONTACTS, type PartnerContactPerson, type PartnerContactView, type PartnerContacts } from './partner-contact.types';

type OnStaff = ReturnType<OperatorAccountService['onStaff']>[number];

const TOLD_FOR_MS = 14 * 86_400_000;

/**
 * 2026-12-29 — A MEMBER OF OUR STAFF FOR EVERY PARTNER (partner-contact.types.ts).
 *
 * Who is a contact NOW is asked every time: somebody whose account was taken away, or who no longer works in the partner's country, is no
 * contact from that moment, with nothing to undo — and the partner stands on the list of those without one. The contact reads the
 * Partner app as the partner sees it (partner-look.service.ts), hears first when the partner is stuck, and prepares its approval; the
 * approval itself is somebody else's, as whoever brings a customer in never signs it off (`refuseContact`).
 */
@Injectable()
export class PartnerContactService {
  private readonly contacts = new PersistentMap<string, PartnerContacts>('partner-contacts');

  constructor(
    private readonly entities: EntityService,
    private readonly staff: OperatorAccountService,
    @Optional() private readonly members?: PartnerMemberService,
  ) {
    // The partner reads who its contact is, by name, in its own app: the one place where a member of staff is named to it.
    this.members?.readContact((entityId) => this.leadOf(entityId)?.name);
  }

  /* ---------------------------------------------------------------------------- read -- */

  /** Its contact, still on staff and still in its country. */
  leadOf(entityId: string): PartnerContactPerson | undefined {
    const c = this.contacts.get(entityId);
    return c ? this.person(c.leadId, this.entities.find(entityId)) : undefined;
  }

  othersOf(entityId: string): PartnerContactPerson[] {
    const entity = this.entities.find(entityId);
    return (this.contacts.get(entityId)?.otherIds ?? []).map((id) => this.person(id, entity)).filter((p): p is PartnerContactPerson => Boolean(p));
  }

  /** Is this member of staff, by the key their sign-in answers to, one of its contacts now? */
  isContact(entityId: string, staffKey: string | undefined): boolean {
    return Boolean(staffKey) && [this.leadOf(entityId), ...this.othersOf(entityId)].some((p) => p && operatorKey(p.staffId) === staffKey);
  }

  /** May they open the Partner app as this partner sees it: the money role of its country, or one of its contacts. */
  mayLook(entityId: string, staffKey: string | undefined): boolean {
    const entity = this.entities.find(entityId);
    if (!staffKey?.startsWith(STAFF_KEY_PREFIX) || entity?.kind !== 'partner') return false;
    const me = this.staff.onStaff().find((p) => operatorKey(p.operatorId) === staffKey);
    if (!me || !this.inCountry(me, entity)) return false;
    return staffMay(me.roles, 'money') || this.isContact(entityId, staffKey);
  }

  viewFor(entityId: string, actor: Pick<IntrospectionResult, 'revocationKey' | 'staffRoles'> | undefined): PartnerContactView {
    const entity = this.partner(entityId);
    const c = this.contacts.get(entityId);
    const lead = this.leadOf(entityId);
    const key = actor?.revocationKey;
    return {
      entityId,
      ...(lead ? { lead } : {}),
      others: this.othersOf(entityId),
      ...(c ? { setBy: c.setBy, setAt: c.setAt } : {}),
      mine: this.isContact(entityId, key),
      mayLook: this.mayLook(entityId, key),
      ...(staffMay(actor?.staffRoles, 'admin') ? { choices: this.choicesFor(entity.jurisdiction, key) } : {}),
    };
  }

  /** 2027-01-01 — who else of ours keeps the money of its country: said to whoever does the first part, before they press. */
  otherKeepersOf(entityId: string, staffKey: string | undefined): Array<{ name: string; contact?: boolean }> {
    const country = this.entities.find(entityId)?.jurisdiction;
    return this.staff
      .onStaff()
      .filter((p) => operatorKey(p.operatorId) !== staffKey && staffMay(p.roles, 'money') && reaches(p.countries, country ? [country] : []))
      .map((p) => ({ name: p.name, ...(this.isContact(entityId, operatorKey(p.operatorId)) ? { contact: true } : {}) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Staff who work in that country, by name; whoever reads is marked. */
  choicesFor(country: string | undefined, staffKey?: string): PartnerContactPerson[] {
    return this.staff
      .onStaff()
      .filter((p) => reaches(p.countries, country ? [country] : []))
      .map((p) => ({ staffId: p.operatorId, name: p.name, ...(operatorKey(p.operatorId) === staffKey ? { you: true } : {}) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** What waits: a partner nobody looks after. Its country's administrators choose somebody. */
  withoutOne(): Array<{ entityId: string; country: string }> {
    return this.partners()
      .filter((e) => !this.leadOf(e.entityId))
      .map((e) => ({ entityId: e.entityId, country: e.jurisdiction ?? '' }));
  }

  /** Who was chosen for what in the last two weeks, so each is told once: after that the notice of it is done with, read or not. */
  chosen(now: number = Date.now()): Array<{ entityId: string; country: string; staffId: string; at: string }> {
    return this.partners().flatMap((e) =>
      [this.leadOf(e.entityId), ...this.othersOf(e.entityId)].flatMap((p) => {
        const at = p ? this.contacts.get(e.entityId)?.since[p.staffId] : undefined;
        return p && at && now - Date.parse(at) < TOLD_FOR_MS ? [{ entityId: e.entityId, country: e.jurisdiction ?? '', staffId: p.staffId, at }] : [];
      }),
    );
  }

  /* ------------------------------------------------------------------------------ set -- */

  /**
   * A request is taken on: the contact chosen with it, checked before the company is made. Nobody chosen: whoever takes it on, where they
   * have an account of their own and work in its country — else nobody, and its administrators are told that it has none.
   */
  forRequest(country: string | undefined, input: { leadId?: string; otherIds?: string[] }, actor: Pick<IntrospectionResult, 'revocationKey'> | undefined): { leadId: string; otherIds: string[] } | undefined {
    const here = this.staff.onStaff().filter((p) => reaches(p.countries, country ? [country] : []));
    const lead = input.leadId ? here.find((p) => p.operatorId === input.leadId) : here.find((p) => operatorKey(p.operatorId) === actor?.revocationKey);
    if (!lead) {
      if (input.leadId) throw refused('VALIDATION_FAILED', said('refuse.partnerContact.notHere'), { field: 'leadId' });
      return undefined;
    }
    const otherIds = (input.otherIds ?? []).filter((id) => id !== lead.operatorId);
    if (otherIds.some((id) => !here.some((p) => p.operatorId === id))) throw refused('VALIDATION_FAILED', said('refuse.partnerContact.notHere'), { field: 'otherIds' });
    return { leadId: lead.operatorId, otherIds };
  }

  /** Chosen, or changed, by an administrator. The partner reads the new name at once, and is told of it. */
  set(entityId: string, input: { leadId: string; otherIds?: string[] }, by: string, now: number = Date.now()): PartnerContacts {
    const entity = this.partner(entityId);
    const lead = this.person(input.leadId, entity);
    if (!lead) throw refused('VALIDATION_FAILED', said('refuse.partnerContact.notHere'), { field: 'leadId' });
    const otherIds = [...new Set(input.otherIds ?? [])].filter((id) => id !== lead.staffId);
    if (otherIds.length > MAX_OTHER_CONTACTS) throw refused('VALIDATION_FAILED', said('refuse.partnerContact.tooMany', { most: MAX_OTHER_CONTACTS }), { field: 'otherIds' });
    if (otherIds.some((id) => !this.person(id, entity))) throw refused('VALIDATION_FAILED', said('refuse.partnerContact.notHere'), { field: 'otherIds' });
    const was = this.contacts.get(entityId);
    const before = this.leadOf(entityId)?.staffId;
    const at = new Date(now).toISOString();
    const since = Object.fromEntries([lead.staffId, ...otherIds].map((id) => [id, was?.since[id] ?? at]));
    const next: PartnerContacts = { entityId, leadId: lead.staffId, otherIds, setBy: by, setAt: at, since };
    this.contacts.set(entityId, next);
    if (before !== lead.staffId) this.members?.tellContact(entityId, lead.name, at);
    return next;
  }

  /** Its contacts now, by the account each notice of it goes to. */
  idsOf(entityId: string): string[] {
    return [this.leadOf(entityId), ...this.othersOf(entityId)].flatMap((p) => (p ? [p.staffId] : []));
  }

  /** Whoever looks after a partner prepares its approval, and never gives it. */
  refuseContact(entityId: string, staffKey: string | undefined): void {
    if (this.isContact(entityId, staffKey)) throw refused('FORBIDDEN', said('refuse.partnerContact.anotherApproves'));
  }

  /* --------------------------------------------------------------------------- inside -- */

  private partners(): Entity[] {
    return this.entities.list().filter((e) => e.kind === 'partner');
  }

  private person(staffId: string, entity: Entity | undefined): PartnerContactPerson | undefined {
    const p = this.staff.onStaff().find((s) => s.operatorId === staffId);
    return p && this.inCountry(p, entity) ? { staffId: p.operatorId, name: p.name } : undefined;
  }

  private inCountry(p: Pick<OnStaff, 'countries'>, entity: Entity | undefined): boolean {
    return reaches(p.countries, entity?.jurisdiction ? [entity.jurisdiction] : []);
  }

  private partner(entityId: string): Entity {
    const entity = this.entities.find(entityId);
    if (!entity || entity.kind !== 'partner') throw refused('NOT_FOUND', said('refuse.partnerMember.thereIsNoSuchPartner'));
    return entity;
  }
}
