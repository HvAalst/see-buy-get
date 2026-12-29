import { Injectable, Optional } from '@nestjs/common';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { CompanyReadinessService } from '../../foundation/entity/company-readiness.service';
import { EntityService } from '../../foundation/entity/entity.service';
import type { Entity } from '../../foundation/entity/entity.types';
import { MollieConnectService } from '../../foundation/mollie/mollie-connect.service';
import { CarrierPermitService } from './carrier-permit.service';
import { PARTNER_ACCOUNT_ITEM, PartnerAccountService } from './partner-account.service';
import { PartnerContactService } from './partner-contact.service';
import type { PartnerStandingRow, PartnerStandings, PartnerStep, PartnerStepView } from './partner-contact.types';
import { PartnerMemberService } from './partner-member.service';

/** After this many days with nothing done, a partner that does not work yet is stuck, and its contact is told. The notice and the console say "a week". */
export const STUCK_DAYS = 7;
const DAY_MS = 86_400_000;

/** Whose turn a step is. The permission is asked by the company and given by us: once it asked, it is ours. */
const TURN: Record<PartnerStep, 'partner' | 'staff'> = { invited: 'staff', joined: 'partner', papers: 'partner', bank: 'partner', prices: 'partner', permission: 'partner', account: 'partner', live: 'staff' };

/**
 * 2026-12-29 — WHERE EACH PARTNER STANDS, from the first invitation to its first day of work (the owner, on the Partner app: "allow us
 * to see friction"). Read from what is on record already — who said yes, which papers are there, whether its prices are set, whether its
 * payment account is connected — so nobody keeps a list, and nothing new is recorded about anybody. Looking along shows one partner;
 * this shows at which step partners stop.
 */
@Injectable()
export class PartnerStandingService {
  constructor(
    private readonly entities: EntityService,
    private readonly members: PartnerMemberService,
    private readonly contacts: PartnerContactService,
    @Optional() private readonly permits?: CarrierPermitService,
    @Optional() private readonly readiness?: CompanyReadinessService,
    @Optional() private readonly mollie?: MollieConnectService,
    // 2026-12-29 — its own account for SeeBuyGet money: given, and confirmed by two of us.
    @Optional() private readonly accounts?: PartnerAccountService,
  ) {}

  /** The stuck ones first, whoever waited longest at the top; then the others on their way; then those that work, by name. */
  list(actor: Pick<IntrospectionResult, 'revocationKey'> | undefined, now: number = Date.now()): PartnerStandings {
    const items = this.partners().map((e) => this.rowOf(e, actor, now));
    const rank = (r: PartnerStandingRow) => (r.stuck ? 0 : r.next ? 1 : 2);
    items.sort((a, b) => rank(a) - rank(b) || (a.next ? b.days - a.days : 0) || a.name.localeCompare(b.name));
    return { items, stuckDays: STUCK_DAYS };
  }

  /** What waits for our staff: a partner with nothing done for a week. Told to its contacts, again each week it lasts. */
  stuck(now: number = Date.now()): Array<{ entityId: string; country: string; weeks: number; lastAt: string; contacts: string[] }> {
    return this.partners()
      .map((e) => this.rowOf(e, undefined, now))
      .filter((r) => r.stuck)
      .map((r) => ({ entityId: r.entityId, country: r.country, weeks: Math.floor(r.days / STUCK_DAYS), lastAt: r.lastAt, contacts: this.contacts.idsOf(r.entityId) }));
  }

  rowOf(entity: Entity, actor: Pick<IntrospectionResult, 'revocationKey'> | undefined, now: number = Date.now()): PartnerStandingRow {
    const id = entity.entityId;
    const people = this.members.membersOf(id);
    const first = (list: Array<string | undefined>) => list.filter((x): x is string => Boolean(x)).sort()[0];
    const invitedAt = first(people.map((m) => m.invitedAt));
    const joinedAt = first(people.filter((m) => m.state === 'joined').map((m) => m.joinedAt));
    const missing = this.readiness?.readinessOf(id).items.filter((i) => !i.met && i.key !== PARTNER_ACCOUNT_ITEM).length ?? 0;
    const bank = this.accounts?.wantedOf(entity) === 'needed' ? this.accounts : undefined;
    const bankState = bank?.stateOf(id);
    const bankTimes = bank?.timesOf(id);
    const permit = this.permits?.viewFor(id, 'company', now);
    const sells = Boolean(permit?.possible);
    const pricesAt = sells ? this.permits?.pricesView(id).setAt : undefined;
    const account = this.mollie?.partnerView(id, entity.jurisdiction, now);
    const live = sells ? permit?.state === 'given' : entity.status !== 'draft';
    const steps: PartnerStepView[] = [
      { step: 'invited', done: Boolean(invitedAt), ...(invitedAt ? { at: invitedAt } : {}) },
      { step: 'joined', done: Boolean(joinedAt), ...(joinedAt ? { at: joinedAt } : {}) },
      { step: 'papers', done: missing === 0, ...(missing ? { missing } : {}) },
      ...(bank ? [{ step: 'bank' as const, done: Boolean(bankTimes?.confirmedAt), ...(bankTimes?.confirmedAt ? { at: bankTimes.confirmedAt } : {}) }] : []),
      ...(sells ? [{ step: 'prices' as const, done: Boolean(pricesAt), ...(pricesAt ? { at: pricesAt } : {}) }] : []),
      ...(sells ? [{ step: 'permission' as const, done: Boolean(permit?.agreedAt), ...(permit?.agreedAt ? { at: permit.agreedAt } : {}) }] : []),
      ...(account?.available && !sells ? [{ step: 'account' as const, done: Boolean(account.connected), ...(account.connected ? { at: account.connected.connectedAt } : {}) }] : []),
      { step: 'live', done: Boolean(live), ...(live && permit?.givenAt ? { at: permit.givenAt } : {}) },
    ];
    const open = live ? undefined : steps.find((s) => !s.done);
    const lastAt = [entity.createdAt, this.entities.changes(id, 1)[0]?.at, invitedAt, ...people.map((m) => m.joinedAt), pricesAt, permit?.agreedAt, account?.connected?.connectedAt, permit?.givenAt, bankTimes?.lastAt]
      .filter((x): x is string => Boolean(x))
      .sort()
      .pop() as string;
    const days = Math.max(0, Math.floor((now - Date.parse(lastAt)) / DAY_MS));
    const contact = this.contacts.leadOf(id);
    return {
      entityId: id,
      name: entity.name,
      country: entity.jurisdiction ?? '',
      steps,
      // Its account, once given, waits for two of us.
      ...(open ? { next: open.step, turn: open.step === 'bank' && (bankState === 'first' || bankState === 'second') ? ('staff' as const) : TURN[open.step] } : {}),
      lastAt,
      days,
      stuck: Boolean(open) && !entity.hold && days >= STUCK_DAYS,
      held: Boolean(entity.hold),
      ...(contact ? { contact } : {}),
      mine: this.contacts.isContact(id, actor?.revocationKey),
      mayLook: this.contacts.mayLook(id, actor?.revocationKey),
    };
  }

  private partners(): Entity[] {
    return this.entities.list().filter((e) => e.kind === 'partner');
  }
}
