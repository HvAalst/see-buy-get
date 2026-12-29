import { Injectable, Optional } from '@nestjs/common';
import type { Entity } from '../../foundation/entity/entity.types';
import { maskAddress } from '../../foundation/mail/mail.service';
import { AccountService } from './account.service';
import { AgentService } from './agent.service';
import { CountryMailService } from './country-mail.service';
import { DriverService } from './driver.service';
import { FleetManagerService } from './fleet-manager.service';
import { MdpService } from './mdp.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { PartnerLedgerService, type PartnerPayeeKind } from './partner-ledger.service';
import type { PartnerMailFirstDto, PartnerMailPage, PartnerMailPart, PartnerMailPerson, PartnerMailView } from './partner-mail.types';
import { payeeNameOf } from './payee-name';
import { PersonService } from './person.service';
import { SUPPORT_CLOSES_AFTER_DAYS, SUPPORT_KEPT_DAYS, type SupportHand, SupportService } from './support.service';
import type { SupportMessageView } from './support.types';

/** What a partner writes as: one of its people, for it. */
export type PartnerHand = SupportHand & { partner: { entityId: string; name: string } };

/**
 * 2026-12-29 — A PARTNER ANSWERS THE EMAIL OF ITS COUNTRY, in its own app (the owner's fourth decision: "the partner answers as per your
 * recommendation"). The conversations themselves, and whose turn each is, are the messages' own (support.service.ts); here is what the
 * partner's people read of them and may do.
 *
 * WHOM IT MAY WRITE TO FIRST: those it pays — a shop, a hub, a driver, a fleet — and nobody else. A list of everybody in a country who
 * ever sent a parcel is not a partner's to write to, and our name stands above every one of these emails.
 */
@Injectable()
export class PartnerMailService {
  constructor(
    private readonly support: SupportService,
    private readonly mail: CountryMailService,
    private readonly ledger: PartnerLedgerService,
    @Optional() private readonly agents?: AgentService,
    @Optional() private readonly mdps?: MdpService,
    @Optional() private readonly drivers?: DriverService,
    @Optional() private readonly fleets?: FleetManagerService,
    @Optional() private readonly persons?: PersonService,
    @Optional() private readonly accounts?: AccountService,
  ) {}

  page(entity: Entity, now: number = Date.now()): PartnerMailPage {
    const answers = this.support.partnerAt(entity.jurisdiction)?.entityId === entity.entityId;
    const desks = this.ledger.partnerAt(entity.jurisdiction)?.entityId === entity.entityId ? this.mail.desksOf(entity.jurisdiction) : undefined;
    const items = this.support.forPartner(entity.entityId, now).map((m) => this.viewOf(m, entity.entityId));
    return {
      on: Boolean(desks),
      ...(desks ? desks.addresses : {}),
      answers,
      waiting: items.filter((m) => m.yours && m.status === 'open').length,
      items,
      people: desks && answers ? this.people(entity.entityId) : [],
      closesAfterDays: SUPPORT_CLOSES_AFTER_DAYS,
      keptDays: SUPPORT_KEPT_DAYS,
    };
  }

  async answer(entity: Entity, reference: string, text: string, by: string): Promise<void> {
    await this.support.answer(reference, text, handOf(entity, by));
  }

  close(entity: Entity, reference: string, by: string): void {
    this.support.close(reference, handOf(entity, by));
  }

  passOn(entity: Entity, reference: string, why: string, by: string): void {
    this.support.passOn(reference, why, handOf(entity, by));
  }

  /** The partner writes first. To whom is read again here: a list on a screen is no permission. */
  async first(entity: Entity, dto: PartnerMailFirstDto, by: string): Promise<string> {
    const country = entity.jurisdiction;
    if (!country || this.support.partnerAt(country)?.entityId !== entity.entityId || !this.mail.isOn(country)) throw refused('INVALID_STATE', said('refuse.support.addressNotOn'));
    const payee = this.ledger.ledgerOf(entity.entityId, { limit: 0 }).byPayee.find((p) => p.payeeId === dto.to);
    const name = payee ? this.nameOf(payee.payeeKind, payee.payeeId) : undefined;
    const email = payee && name ? this.addressOf(payee.payeeKind, payee.payeeId) : undefined;
    if (!email || !name) throw refused('NOT_FOUND', said('refuse.partnerMail.notReached'), { field: 'to' });
    return (await this.support.first({ email, name }, dto, country, handOf(entity, by))).reference;
  }

  /* --------------------------------------------------------------------------------------------------------- inside -- */

  private people(entityId: string): PartnerMailPerson[] {
    return this.ledger
      .ledgerOf(entityId, { limit: 0 })
      .byPayee.flatMap((p) => {
        const name = this.nameOf(p.payeeKind, p.payeeId);
        return name && this.hasAddress(p.payeeKind, p.payeeId) ? [{ id: p.payeeId, kind: p.payeeKind, name }] : [];
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  private nameOf(kind: PartnerPayeeKind, id: string): string | undefined {
    return payeeNameOf({ agents: this.agents, mdps: this.mdps, drivers: this.drivers, fleets: this.fleets }, kind, id);
  }

  /** Whether there is an address, without taking it out of where it is kept: a list opened every day is no reason to read everybody's. */
  private hasAddress(kind: PartnerPayeeKind, id: string): boolean {
    const did = this.didOf(kind, id);
    if (!did) return false;
    const person = this.persons?.findByEntity(did);
    return Boolean((kind === 'fleet' && this.fleets?.get(did).contactEmail) || this.accounts?.emailForDid(did) || (person?.emailVerifiedAt && person.vaultRef));
  }

  private addressOf(kind: PartnerPayeeKind, id: string): string | undefined {
    const did = this.didOf(kind, id);
    if (!did) return undefined;
    const person = this.persons?.findByEntity(did);
    return (kind === 'fleet' && this.fleets?.get(did).contactEmail) || this.accounts?.emailForDid(did) || (person && this.persons?.emailOf(person)) || undefined;
  }

  /** A hub is paid under its own number; everybody else under what they sign in as. */
  private didOf(kind: PartnerPayeeKind, id: string): string | undefined {
    try {
      return kind === 'hub' ? this.mdps?.require(id).did : id;
    } catch {
      return undefined;
    }
  }

  private viewOf(m: SupportMessageView, entityId: string): PartnerMailView {
    const theirs = (p: { at: string; text: string; files?: string[]; cut?: boolean; unconfirmed?: boolean }): PartnerMailPart => ({ who: 'them', at: p.at, text: p.text, ...(p.files?.length ? { files: p.files } : {}), ...(p.cut ? { cut: true } : {}), ...(p.unconfirmed ? { unconfirmed: true } : {}) });
    const parts: PartnerMailPart[] = [
      ...(m.startedByUs ? [] : [theirs({ ...m, text: m.message })]),
      ...m.replies.map(theirs),
      ...m.answers.map((a): PartnerMailPart => ({ ...(a.partner ? { who: 'you' as const, by: a.by } : { who: 'seebuyget' as const }), at: a.at, text: a.text, ...(a.mailed ? {} : { notSent: true }) })),
    ].sort((a, b) => a.at.localeCompare(b.at));
    const address = maskAddress(m.email);
    return {
      reference: m.reference,
      status: m.status,
      desk: m.desk ?? 'support',
      subject: m.subject || m.reference,
      name: m.name || address,
      address,
      at: parts.at(-1)?.at ?? m.at,
      parts,
      yours: m.turn.kind === 'partner' && m.turn.entityId === entityId,
      ...(m.passedOn ? { passedOn: { ...m.passedOn } } : {}),
      ...(m.dueAt ? { dueAt: m.dueAt } : {}),
      ...(m.late ? { late: true } : {}),
    };
  }
}

const handOf = (entity: Entity, name: string): PartnerHand => ({ name, partner: { entityId: entity.entityId, name: entity.name } });
