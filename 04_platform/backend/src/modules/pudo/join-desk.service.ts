import { Injectable, Optional } from '@nestjs/common';
import { staffMay } from '../../foundation/auth/staff-roles';
import { holdsEvery } from '../../foundation/auth/staff-countries';
import { OperatorAccountService, operatorKey, staffIdOf } from '../../foundation/entity/operator-account.service';
import { sameSigner, type Signer } from '../../foundation/entity/same-person';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { IdentityVault } from '../../foundation/data-firewall/identity-vault.service';
import { AgentService } from './agent.service';
import { criminalRecordAsked } from './country-checklist';
import { DriverService } from './driver.service';
import type { FleetDriver } from './fleet.types';
import { FleetMoveService } from './fleet-move.service';
import { MdpService } from './mdp.service';
import { refused } from './notice-words/refuse';
import { listOf, said } from './notice-words/say';
import type { Agent, Mdp } from './pudo.types';
import { SelfBillingService } from './self-billing.service';
import { requireLicenceDate } from './shop-licence';
import { locatedByOf, pinApartOf } from './shop-set-up';
import { whoOf } from './stop-desk.types';
import {
  JOIN_KEEP_MONTHS,
  JOIN_WHY_LEAST,
  NUMBER_SIGNS,
  readJoin,
  type JoinDiffers,
  type JoinDone,
  type JoinKind,
  type JoinLetInDto,
  type JoinPlace,
  type JoinRow,
  type JoinSheet,
} from './join-desk.types';

const DAY = 86_400_000;
/** Whoever asked is told what became of it for this long. */
const TOLD_FOR_MS = 7 * DAY;
const PURPOSE = 'papers-check';

/** One that something was not the same with: asked for by one of us, decided by another. */
interface JoinCase {
  who: string;
  kind: JoinKind;
  name: string;
  country?: string;
  /** Which papers it was about: others sent since make it void. */
  papers: string;
  differs: JoinDiffers[];
  why: string;
  by: Signer;
  at: string;
  licenceUntil?: string;
  recordClear?: boolean;
  /** Decided: in, or back to them. */
  ended?: { became: 'in' | 'back'; at: string; by: string };
}

interface Waiting {
  kind: JoinKind;
  id: string;
  name: string;
  country?: string;
  vaultRef?: string;
  idPhoto?: string;
  licencePhoto?: string;
  shop?: Agent;
  hub?: Mdp;
  driver?: FleetDriver;
}

/** The signs of a number that count: no spaces, strokes or dots, and no difference between small and large letters. */
const signs = (s: string): string => s.toUpperCase().replace(/[^0-9A-Z]/g, '');

/** 2027-01-01 — LETTING SOMEBODY IN, held against what they told us (join-desk.types.ts says how it goes). */
@Injectable()
export class JoinDeskService {
  private readonly cases = new PersistentMap<string, JoinCase>('pudo-join-desk');

  constructor(
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    private readonly drivers: DriverService,
    private readonly moves: FleetMoveService,
    private readonly vault: IdentityVault,
    private readonly staff: OperatorAccountService,
    @Optional() private readonly billing?: SelfBillingService,
  ) {}

  /* ------------------------------------------------------------------------------------------- what is read -- */

  sheet(who: string, me: Signer | undefined, now: number = Date.now()): JoinSheet {
    const w = this.require(who);
    const back = w.shop?.kycRejection ?? w.driver?.kycRejection ?? w.driver?.courierAskRefusal ?? w.hub?.vetting?.refusal;
    const party = this.partyOf(w);
    const open = this.open(w);
    const ask = w.driver?.courierAsk;
    return {
      who,
      kind: w.kind,
      name: w.name,
      ...(w.country ? { country: w.country } : {}),
      ...this.since(w),
      ...this.personOf(w, me),
      ...(party?.name && party.name !== w.name ? { company: party.name } : {}),
      ...(party?.registrationNumber ? { registration: party.registrationNumber } : {}),
      ...(back ? { back: { reason: back.reason, at: back.at } } : {}),
      ...(w.idPhoto ? { idPhoto: w.idPhoto } : {}),
      ...(w.licencePhoto ? { licencePhoto: w.licencePhoto } : {}),
      placePhotos: w.shop?.kyc?.shopPhotoRefs ?? w.hub?.vetting?.papers?.photoRefs ?? [],
      ...(w.driver ? { licence: { number: w.driver.licence.number, classes: w.driver.licence.classes, ...(w.driver.licence.expiresAt ? { until: w.driver.licence.expiresAt.slice(0, 10) } : {}) } } : {}),
      ...(ask ? { ask: { vehicleClass: ask.vehicleClass, plate: ask.plate, country: ask.country } } : {}),
      ...this.placeOf(w),
      recordToCheck: this.recordToCheck(w),
      ...(open ? { waits: this.row(open, me) } : {}),
      seconds: this.secondsFor(w.country, me),
    };
  }

  /** Whether the last signs typed from the card are those of the number on record: yes or no, never the number. */
  sameNumber(who: string, end: string, me: Signer): boolean {
    const held = this.numberOf(this.require(who), me);
    return Boolean(held) && this.endsSame(held!, end);
  }

  /** Who waits for a second person, and who was let in by two, newest first. */
  list(me: Signer | undefined, now: number = Date.now()): JoinRow[] {
    this.tidy(now);
    return [...this.cases.values()]
      .filter((c) => c.ended?.became !== 'back')
      .sort((a, b) => Number(Boolean(a.ended)) - Number(Boolean(b.ended)) || (b.ended?.at ?? b.at).localeCompare(a.ended?.at ?? a.at))
      .map((c) => this.row(c, me));
  }

  /* ------------------------------------------------------------------------------------------- what is decided -- */

  letIn(who: string, dto: JoinLetInDto, by: Signer, now: number = Date.now()): JoinDone {
    const w = this.require(who);
    if (this.open(w)) throw refused('INVALID_STATE', said('refuse.joinDesk.waitsForSecond', { name: w.name }));
    if (!w.idPhoto || !w.licencePhoto) throw refused('INVALID_STATE', said('refuse.joinDesk.noPhoto'));
    const held = this.numberOf(w, by);
    const end = dto.numberEnd?.trim() ?? '';
    const placeAsked = w.kind !== 'driver';
    if (dto.sameName === undefined || dto.idValid === undefined || dto.licenceSame === undefined || (held && signs(end).length < Math.min(NUMBER_SIGNS, signs(held).length)) || (placeAsked && dto.placeSame === undefined)) {
      throw refused('FIELD_REQUIRED', said('refuse.joinDesk.answerAll'));
    }
    // Everything that is asked before somebody is let in is asked before anything is written, also where a second person decides later.
    // No last day is kept of a hub's licence: whoever checks says that it is valid with the rest of it.
    const licenceUntil = w.kind === 'hub' ? undefined : requireLicenceDate(dto.licenceUntil, now, 'licenceUntil');
    this.assertCanComeIn(w);
    if (this.recordToCheck(w) && !dto.recordClear) throw refused('APPROVAL_BLOCKED', said('refuse.driver.approveCriminalRecord'), { field: 'recordClear' });
    const differs: JoinDiffers[] = [
      ...(dto.sameName ? [] : (['name'] as const)),
      ...(held && !this.endsSame(held, end) ? (['number'] as const) : []),
      ...(dto.idValid === 'over' ? (['over'] as const) : []),
      ...(dto.licenceSame ? [] : (['licence'] as const)),
      ...(placeAsked && !dto.placeSame ? (['place'] as const) : []),
    ];
    if (!differs.length) {
      this.decide(w, true, by, { licenceUntil, recordClear: dto.recordClear });
      return { state: 'in' };
    }
    const why = dto.why?.trim() ?? '';
    if (why.length < JOIN_WHY_LEAST) throw refused('REASON_REQUIRED', said('refuse.joinDesk.sayWhy'), { field: 'why' });
    const made: JoinCase = {
      who,
      kind: w.kind,
      name: w.name,
      ...(w.country ? { country: w.country } : {}),
      papers: papersKey(w),
      differs,
      why,
      by: { name: by.name, ...(by.key ? { key: by.key } : {}) },
      at: new Date(now).toISOString(),
      ...(licenceUntil ? { licenceUntil } : {}),
      ...(dto.recordClear ? { recordClear: true } : {}),
    };
    this.cases.set(who, made);
    return { state: 'waits', row: this.row(made, by) };
  }

  /** The second person lets them in all the same: never the one who asked, and only on what they read. */
  second(who: string, at: string, by: Signer, now: number = Date.now()): JoinDone {
    const w = this.require(who);
    const c = this.open(w);
    if (!c || c.at !== at) throw refused('CONFLICT', said('refuse.joinDesk.changedSince'));
    if (sameSigner(c.by, by)) throw refused('FORBIDDEN', said('refuse.joinDesk.somebodyElse'));
    this.decide(w, true, by, { licenceUntil: c.licenceUntil, recordClear: c.recordClear });
    const ended: JoinCase = { ...c, ended: { became: 'in', at: new Date(now).toISOString(), by: by.name } };
    this.cases.set(who, ended);
    return { state: 'in', row: this.row(ended, by) };
  }

  /** Their papers go back to them with why: by any of us, the one who asked for a second person included. */
  sendBack(who: string, reason: string, by: Signer, now: number = Date.now()): JoinDone {
    const w = this.require(who);
    const c = this.open(w);
    if (reason.trim().length < JOIN_WHY_LEAST) throw refused('REASON_REQUIRED', said('refuse.joinDesk.sayWhatToSend'), { field: 'reason' });
    this.decide(w, false, by, { reason });
    if (c) this.cases.set(who, { ...c, why: '', ended: { became: 'back', at: new Date(now).toISOString(), by: by.name } });
    return { state: 'back' };
  }

  /* ------------------------------------------------------------------------------------------- what is told -- */

  /** For the notices of staff: who waits for somebody else than the one who asked. */
  staffWaiting(): Array<{ who: string; at: string; country?: string; first: Signer }> {
    return [...this.cases.values()].filter((c) => this.stands(c)).map((c) => ({ who: c.who, at: c.at, ...(c.country ? { country: c.country } : {}), first: c.by }));
  }

  /** …and what became of it, to the one who asked, once. */
  answers(now: number = Date.now()): Array<{ who: string; at: string; became: 'in' | 'back'; country?: string; staffId: string }> {
    return [...this.cases.values()].flatMap((c) => {
      const staffId = c.ended && now - Date.parse(c.ended.at) < TOLD_FOR_MS ? staffIdOf(c.by.key) : undefined;
      return c.ended && staffId ? [{ who: c.who, at: c.ended.at, became: c.ended.became, ...(c.country ? { country: c.country } : {}), staffId }] : [];
    });
  }

  /** The account is closed: what was written about it goes with it. */
  forget(kind: JoinKind, id: string): void {
    this.cases.delete(whoOf(kind, id));
  }

  /* ------------------------------------------------------------------------------------------- */

  private require(who: string): Waiting {
    const ref = readJoin(who);
    const w = ref && this.waiting(ref.kind, ref.id);
    if (!w) throw refused('INVALID_STATE', said('refuse.joinDesk.notWaiting'));
    return w;
  }

  private waiting(kind: JoinKind, id: string): Waiting | undefined {
    if (kind === 'shop') {
      const shop = this.agents.find(id);
      return shop?.status === 'KYC_PENDING' ? { kind, id, name: shop.shopName, country: shop.country, vaultRef: shop.vaultRef, idPhoto: shop.kyc?.idCopyRef, licencePhoto: shop.kyc?.tradingLicenceRef, shop } : undefined;
    }
    if (kind === 'hub') {
      const hub = this.mdps.find(id);
      const papers = hub?.vetting?.state === 'pending' ? hub.vetting.papers : undefined;
      return hub && papers ? { kind, id, name: hub.name, country: this.mdps.countryOf(hub), idPhoto: papers.idCopyRef, licencePhoto: papers.licenceRef, hub } : undefined;
    }
    const driver = this.drivers.find(id);
    if (!driver || (driver.status !== 'KYC_PENDING' && !driver.courierAsk)) return undefined;
    const from = driver.courierAsk ?? driver.kyc;
    return { kind, id, name: driver.displayName, country: driver.courierAsk?.country ?? driver.jurisdiction, vaultRef: driver.vaultRef, idPhoto: from?.idCopyRef, licencePhoto: from?.licenceCopyRef, driver };
  }

  /** The case that stands on them, if it is about the papers that lie there now. */
  private open(w: Waiting): JoinCase | undefined {
    const c = this.cases.get(whoOf(w.kind, w.id));
    return c && !c.ended && c.papers === papersKey(w) ? c : undefined;
  }

  private stands(c: JoinCase): boolean {
    const ref = c.ended ? undefined : readJoin(c.who);
    const w = ref && this.waiting(ref.kind, ref.id);
    return Boolean(w && c.papers === papersKey(w));
  }

  private decide(w: Waiting, approve: boolean, by: Signer, on: { reason?: string; licenceUntil?: string; recordClear?: boolean }): void {
    if (w.kind === 'shop') this.agents.decideKyc(w.id, approve, by.name, on.reason, on.licenceUntil);
    else if (w.kind === 'hub') this.mdps.decidePapers(w.id, approve, by.name, on.reason);
    else if (w.driver?.courierAsk) {
      if (approve && on.licenceUntil) this.drivers.licenceDateRead(w.id, on.licenceUntil, by.name);
      this.moves.decideRideAlone(w.id, { approve, by: by.name, reason: on.reason, criminalRecordClear: on.recordClear });
    } else {
      if (approve && on.licenceUntil) this.drivers.licenceDateRead(w.id, on.licenceUntil, by.name);
      this.drivers.decideKyc(w.id, approve, by.name, on.reason, on.recordClear);
    }
  }

  /** What keeps them out whatever is on the cards, asked before a second person is: nothing is written while it stands. */
  private assertCanComeIn(w: Waiting): void {
    if (w.shop) {
      const unmet = this.agents.unmetRequirementsSaid(w.shop);
      if (unmet.length) throw refused('APPROVAL_BLOCKED', said('refuse.agent.approveBlocked', { unmet: listOf(unmet, '; ') }));
    }
    if (w.kind !== 'driver' && this.placeOf(w).place?.by !== 'pin') throw refused('APPROVAL_BLOCKED', said(w.kind === 'hub' ? 'refuse.mdp.approveNeedsPin' : 'refuse.agent.approveNeedsPin'), { field: 'location' });
    if (w.driver?.courierAsk) this.moves.assertRideAloneCan(w.driver);
  }

  private recordToCheck(w: Waiting): boolean {
    if (!w.driver) return false;
    // Somebody who asks to ride for themselves is checked by us, whatever their fleet said before.
    if (w.driver.courierAsk) return criminalRecordAsked(w.driver.courierAsk.country, 'driver');
    return this.drivers.recordAsked(w.driver) && !this.drivers.recordClearNow(w.driver);
  }

  private since(w: Waiting): { since?: string; sentAt?: string } {
    const since = w.shop?.createdAt ?? w.hub?.createdAt ?? w.driver?.createdAt;
    const sentAt = w.hub?.vetting?.papers?.submittedAt ?? w.driver?.courierAsk?.askedAt ?? w.driver?.kyc?.submittedAt;
    return { ...(since ? { since } : {}), ...(sentAt ? { sentAt } : {}) };
  }

  private placeOf(w: Waiting): { place?: JoinPlace } {
    const p = w.shop ?? w.hub;
    if (!p) return {};
    const by = w.shop ? locatedByOf(w.shop) : w.hub!.locatedBy === 'address' ? 'address' : 'pin';
    const apart = pinApartOf(by === 'pin', p);
    const address = w.shop ? w.shop.physicalAddress : w.hub!.address;
    return {
      place: {
        by,
        ...(address ? { address } : {}),
        ...(p.location ? { at: p.location } : {}),
        ...(p.addressPlace ? { addressPlace: p.addressPlace } : {}),
        ...(apart.addressFoundTo ? { foundTo: apart.addressFoundTo } : {}),
        ...(apart.pinFromAddressKm !== undefined ? { farKm: apart.pinFromAddressKm } : {}),
      },
    };
  }

  private partyOf(w: Waiting): { name: string; registrationNumber?: string } | undefined {
    if (!this.billing || w.kind === 'driver') return undefined;
    try {
      return this.billing.viewFor(w.kind, w.id, w.country).details;
    } catch {
      return undefined; // no company of ours pays there: nothing was asked for invoices
    }
  }

  private piiOf(w: Waiting, me: Signer | undefined): Record<string, unknown> {
    return w.vaultRef && this.vault.exists(w.vaultRef) ? (this.vault.reveal(w.vaultRef, { purpose: PURPOSE, requesterDid: `staff:${me?.key ?? me?.name ?? 'operator'}` }) as Record<string, unknown>) : {};
  }

  private personOf(w: Waiting, me: Signer | undefined): { person?: string; numberHeld: boolean } {
    const pii = this.piiOf(w, me);
    const person = typeof pii.fullName === 'string' ? pii.fullName.trim() : '';
    return { ...(person ? { person } : {}), numberHeld: typeof pii.governmentId === 'string' && signs(pii.governmentId).length > 0 };
  }

  private numberOf(w: Waiting, me: Signer): string | undefined {
    const pii = this.piiOf(w, me);
    return typeof pii.governmentId === 'string' && signs(pii.governmentId) ? pii.governmentId : undefined;
  }

  private endsSame(held: string, typed: string): boolean {
    const [number, end] = [signs(held), signs(typed)];
    return end.length >= Math.min(NUMBER_SIGNS, number.length) && number.endsWith(end);
  }

  /** Who else of us checks papers in that country. */
  private secondsFor(country: string | undefined, me: Signer | undefined): string[] {
    return this.staff
      .onStaff()
      .filter((p) => staffMay(p.roles, 'vetting') && (holdsEvery(p.countries) || Boolean(country && p.countries?.includes(country))) && !(me && sameSigner(me, { name: p.name, key: operatorKey(p.operatorId) })))
      .map((p) => p.name)
      .sort((a, b) => a.localeCompare(b));
  }

  private row(c: JoinCase, me: Signer | undefined): JoinRow {
    return {
      who: c.who,
      kind: c.kind,
      name: c.name,
      ...(c.country ? { country: c.country } : {}),
      state: c.ended ? 'in' : 'waits',
      differs: c.differs,
      why: c.why,
      by: c.by.name,
      at: c.at,
      yours: Boolean(me && sameSigner(c.by, me)),
      ...(c.ended ? { second: c.ended.by, secondAt: c.ended.at } : {}),
    };
  }

  /** One whose papers changed or who is gone is asked for no more, and what is over for thirteen months is forgotten. */
  private tidy(now: number): void {
    const before = new Date(now);
    before.setUTCMonth(before.getUTCMonth() - JOIN_KEEP_MONTHS);
    for (const c of [...this.cases.values()]) {
      if (c.ended ? c.ended.at < (c.ended.became === 'back' ? new Date(now - TOLD_FOR_MS).toISOString() : before.toISOString()) : !this.stands(c)) this.cases.delete(c.who);
    }
  }
}

/** The photos it was about, in one word. */
const papersKey = (w: Waiting): string => `${w.idPhoto ?? ''}|${w.licencePhoto ?? ''}`;
