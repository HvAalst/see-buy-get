import { inCountry } from '../../foundation/mail/mail.desks';
import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { MailService } from '../../foundation/mail/mail.service';
import { TransitAuthorityService, type TransitAuthorityRow, type CarrierOption } from './transit-authority.service';
import { DriverService } from './driver.service';
import { FleetManagerService } from './fleet-manager.service';
import { FleetService } from './fleet.service';
import { NotificationService } from './notification.service';
import { driverPapers, fleetPapers, lapsedOf, offRoadLineSaid, paperDay, paperLapsesAt, PaperStatus, vehiclePapers } from './papers';
import { day as shownOn, noticeOf, said, type Said } from './notice-words/say';
import { inEnglish, type SayWhy } from './notice-words/refuse';
import { VehicleService } from './vehicle.service';
import { AgentService } from './agent.service';
import { LICENCE_GRACE_DAYS, shopLicenceStanding, type ShopLicenceStanding } from './shop-licence';
import type { Agent } from './pudo.types';
import type { SiteStopShown } from './site-stop';
import type { VehicleOutOfServiceShown } from './fleet.types';
import { MdpService } from './mdp.service';
import { scaleStanding, stampNotice, type SiteTools } from './site-tools';

const SWEEP_MS = 6 * 60 * 60 * 1000;

/** One paper on one thing, as the fleet's dashboard lists it. */
export interface PaperRow {
  subject: 'vehicle' | 'driver';
  id: string;
  /** The plate, or the driver's display name. */
  label: string;
  kind: PaperStatus['kind'];
  state: 'due' | 'lapsed';
  expiresAt?: string;
  daysLeft?: number;
  /** Whether the thing is on a shift right now — a lapsed paper here means a shift the sweep will end. */
  onShift: boolean;
  /** A driver who has sent the renewed card: the row is waiting on the office to read it, not on the driver. */
  cardSent?: boolean;
}

export interface PapersReport {
  lapsed: PaperRow[];
  due: PaperRow[];
  /** Papers with a date that is neither due nor lapsed — so "nothing listed" can be told from "nothing recorded". */
  inDate: number;
  /** Papers with no date recorded at all. */
  unrecorded: number;
}

/** A courier who rides without a fleet — nobody's office records their renewal, so the network's staff do. */
export interface CourierPaperRow {
  did: string;
  displayName: string;
  badgeId?: string;
  status: string;
  registry: string;
  jurisdiction?: string;
  /** What they are cleared to ride or drive — whether a licence is even the question starts here. */
  classes: string[];
  /** Their badge portrait, when they have one: the face on the row, and something to check a card against. */
  portraitRef?: string;
  /**
   * The licence on record, and — the half that makes the date checkable — the photograph it was READ from
   * and who read it. No copyRef means the date was typed on somebody's word.
   */
  licence: { number?: string; expiresAt?: string; copyRef?: string; recordedBy?: string; recordedAt?: string };
  /** A renewed licence they sent and nobody has checked yet. This is the work: the card is here to read. */
  renewal?: { copyRef: string; expiresAt: string; number?: string; sentAt: string };
  /** Why the last card they sent was not accepted — so the next member of staff knows what was asked. */
  renewalRefusal?: { reason: string; at: string; by?: string };
  /** Their own insurance cover (2026-10-28): a policy sent and waiting to be read, and the cover on record. */
  cover?: { sent?: { copyRef: string; expiresAt: string; reference?: string; sentAt: string }; refused?: { reason: string; at: string; by?: string }; policy?: string; expiresAt?: string; copyRef?: string; covers?: string; limit?: number; currency?: string; recordedBy?: string; recordedAt?: string };
  /**
   * The licence and ID the driver actually submitted, so a new expiry date is typed while LOOKING at the
   * document it came from.
   *
   * Without these the screen asked an operator to put a driver back on the road on the strength of a date
   * they had no way to check — which makes the control a formality rather than a check, and the one thing
   * it is guarding is whether somebody may legally drive. The refs ride on the row; whether there are
   * bytes behind them is the media route's answer, and the screen says plainly when there are none.
   */
  /** The photographs while they wait; once decided, who checked them and when, and when they were deleted. */
  documents?: { licenceCopyRef?: string; idCopyRef?: string; submittedAt?: string; checkedAt?: string; checkedBy?: string; photosDeletedAt?: string };
  papers: PaperStatus[];
  offRoad: string[];
  onShift: boolean;
  /** The plates they have driven, newest first — where their vehicle's papers will be found. */
  drives: string[];
}

/** A fleet OPERATOR's own two papers, and what they are costing it. */
export interface CarrierPaperRow {
  did: string;
  companyName: string;
  jurisdiction?: string;
  status: string;
  /** The sister that would carry the consequence. Absent where the fleet stands in a matched country. */
  entityId?: string;
  papers: PaperStatus[];
  /** Which kinds that sister actually refuses to trade without. Empty is the usual and expected answer. */
  enforced: string[];
  /**
   * Why this carrier is taking no new work, if it is. Empty while a lapse is only a warning — which is
   * exactly the state a reader needs to tell apart from "in date", and the reason this row exists.
   */
  notOffered: string[];
  recordedBy?: string;
  recordedAt?: string;
  /** What each recorded date was read from, when it was read from a document the fleet sent. */
  copies: { operator_licence?: string; carrier_insurance?: string };
  /** What the insurance covers and up to how much a load, as last recorded off the policy (2026-10-28). */
  insurance?: { covers?: 'goods_in_transit' | 'carrier_liability' | 'both'; limit?: number; currency?: string };
  /**
   * A renewed document the fleet SENT and nobody has read yet — the work. Its date is the fleet's reading,
   * shown beside staff's field and never typed into it.
   */
  sent: { operator_licence?: SentPaperView; carrier_insurance?: SentPaperView };
  /** Why the last document sent for a paper was turned down, so the next member of staff knows what was asked. */
  refused: { operator_licence?: { reason: string; at: string; by?: string }; carrier_insurance?: { reason: string; at: string; by?: string } };
}

export interface SentPaperView {
  copyRef: string;
  expiresAt: string;
  reference?: string;
  sentAt: string;
  sentBy?: string;
}

/**
 * Round 40 — A SHOP'S TRADING LICENCE, as staff read it: where it stands, what it was read from, and a renewed one the shop
 * sent and nobody has read yet. Only network staff record a shop's licence: a shop does not type the date on the paper
 * that says whether it may trade.
 */
export interface ShopLicenceRow {
  did: string;
  shopName: string;
  zone: string;
  country: string;
  status: string;
  /** The licence number it registered with. */
  number?: string;
  /** The date on record, the photograph it was read from, and who read it. */
  licence?: { expiresAt: string; copyRef?: string; recordedBy?: string; recordedAt: string };
  /** The licence it sent at joining — what an undated licence can still be read from. */
  joiningCopyRef?: string;
  /** A renewed licence it sent, waiting to be read: the work. Its date is the shop's reading. */
  renewal?: { copyRef: string; expiresAt: string; sentAt: string };
  /** Why the last licence it sent was not accepted. */
  renewalRefusal?: { reason: string; at: string; by?: string };
  standing: ShopLicenceStanding;
  /** 2026-12-09 — stopped by SeeBuyGet staff (the owner's S3; w-stop 2): when, why and which of us, as every staff view of it reads it. */
  stoppedByStaff?: SiteStopShown;
}

/** A vehicle no fleet owns — registered by a courier, so only an operator can touch its papers. */
export interface LooseVehicleRow {
  vehicleId: string;
  plate: string;
  vehicleClass: string;
  status: string;
  documents: { insuranceRef?: string; insuranceExpiresAt?: string; inspectionRef?: string; inspectionExpiresAt?: string };
  papers: PaperStatus[];
  offRoad: string[];
  /** Who is on a shift with it right now, by display name. */
  onShiftWith?: string;
  /** 2026-12-09 — out of service by staff's order (w2-fleet 1), as staff read it: why, since when and who. */
  outOfService?: VehicleOutOfServiceShown;
}

export interface SweepRun {
  at: string;
  shiftsEnded: number;
  notified: number;
  mails: number;
}

/**
 * The network's view: what only an operator can put right, plus what the fleets are handling themselves.
 * Sorted worst first — a lapsed paper before a due one before an undated one — because the list is a
 * queue of people who cannot work until somebody here types a date.
 */
export interface PapersNetworkReport {
  couriers: CourierPaperRow[];
  vehicles: LooseVehicleRow[];
  fleets: { count: number; withLapsed: number; lapsed: number; due: number };
  /**
   * The OPERATORS' own papers — the licence that lets a company run lorries, and its cover.
   *
   * Listed whether or not anybody enforces them, which is the whole point. A sister decides the
   * consequence of a lapse; if "not enforced" also meant "not shown", we would have rebuilt the defect
   * this replaced — a paper collected at KYC, read once, and never looked at again.
   */
  carrierPapers: CarrierPaperRow[];
  sweep: SweepRun | null;
  sweepEveryHours: number;
  /**
   * BL1 — permission to move goods that have not been cleared.
   *
   * It lives in THIS report rather than one of its own because it is exactly what this screen is for:
   * a paper only network staff can put right. A fleet records its own renewals in the fleet app; nobody
   * records a customs transit licence but us, and a lapsed one silently stops a carrier being offered
   * bonded work — which is the quietest way for a container to sit on a quay.
   */
  transit: TransitAuthorityRow[];
  /** Who one can be recorded against, by NAME. Fleets, and drivers who are their own carrier. */
  carriers: CarrierOption[];
  /** Round 40 — every approved shop's trading licence: a renewal waiting first, then stopped, in grace, running out, undated. */
  shops: ShopLicenceRow[];
}

const RANK: Record<PaperStatus['state'], number> = { lapsed: 0, due: 1, none: 2, ok: 3 };

/** A shop past joining: approved, open or locked for money. Its licence is the one it trades on. */
function approvedShop(a: Agent): boolean {
  return a.status === 'APPROVED_UNFUNDED' || a.status === 'ACTIVE' || a.status === 'LOCKED';
}

/**
 * Round 40 — what a shop is told about its licence, short because a notification is read on a lock screen. Running out:
 * the day, and the day new parcels stop. Lapsed: the grace, and how long. Stopped: what has stopped, and what goes on.
 */
export function shopLicenceNotice(l: ShopLicenceStanding): ReturnType<typeof noticeOf> {
  const runs = l.expiresAt ? shownDay(l.expiresAt) : '';
  const stops = l.stopsOn ? shownDay(l.stopsOn) : '';
  const send = l.renewalSent ? said('papersWatch.shop.sendSent') : said('papersWatch.shop.sendNew');
  if (l.state === 'stopped') return noticeOf(said('papersWatch.shop.stoppedTitle'), said('papersWatch.shop.stoppedBody', { runs, send }));
  if (l.state === 'grace') {
    const left = l.graceDaysLeft ?? LICENCE_GRACE_DAYS;
    return noticeOf(said('papersWatch.shop.graceTitle'), said('papersWatch.shop.graceBody', { runs, left, stops, send }));
  }
  const left = l.daysLeft ?? 1;
  return noticeOf(said('papersWatch.shop.dueTitle', { left }), said('papersWatch.shop.dueBody', { runs, send, grace: LICENCE_GRACE_DAYS }));
}

/** A paper's last day, as paperDay says it in English, with the day itself so each language writes it its own way. */
function shownDay(expiresAt: string) {
  const t = paperLapsesAt(expiresAt) - 86_400_000;
  // 2026-11-27 — an unreadable date lapses at infinity, not NaN: written as given, never a thrown RangeError.
  return Number.isFinite(t) ? shownOn(paperDay(expiresAt), new Date(t).toISOString().slice(0, 10)) : paperDay(expiresAt);
}

/** A paper's name, capitalised as paperLabel says it, said in the reader's language. */
function paperSaid(kind: PaperStatus['kind']) {
  return said(`papersWatch.paper.${kind}` as const);
}

/** The same, in lower case, for the middle of a sentence. */
function paperLowerSaid(kind: PaperStatus['kind']) {
  return said(`papersWatch.paperLower.${kind}` as const);
}

/** offRoadLine said in the reader's language: "Insurance lapsed 3 Sep 2026" (papers.ts offRoadLineSaid). */
const offRoadSaid = offRoadLineSaid;

/** What a site is told about its scale's stamp: site-tools' stampNotice, as phrases (one wording, 2026-12-09). */
const stampNoticeOf = stampNotice;
const worst = (papers: PaperStatus[]): number => Math.min(...papers.map((p) => RANK[p.state]), RANK.ok);

/**
 * FP4 — the six-hourly look at every fleet's papers.
 *
 * The date switches the thing off by itself (papers.ts); what needs a sweep is everything the switch does not
 * do on its own: a vehicle already ON a shift when its insurance lapses at midnight is still driving, and
 * nobody has been told. So, each pass: end the shift of anything whose paper has lapsed and tell the driver why;
 * tell the driver whose licence is running out; and mail the fleet's contact address what is due and what is
 * off — once per paper per expiry date, so a renewed paper starts a new clock and an ignored mail is never
 * repeated. The dashboard reads the same report live, so the app and the mail cannot disagree.
 */
@Injectable()
export class PapersWatchService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(PapersWatchService.name);
  private readonly told = new PersistentMap<string, string>('papers-reminders');
  private timer?: ReturnType<typeof setInterval>;
  /** The last pass, so a screen can say when the network last looked rather than implying it always is. */
  lastRun: SweepRun | null = null;

  constructor(
    private readonly managers: FleetManagerService,
    private readonly vehicles: VehicleService,
    private readonly drivers: DriverService,
    private readonly fleet: FleetService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly mail?: MailService,
    // BL1 — optional for the same reason as the two above: the specs that build this by hand keep
    // working, and app.boot.spec is what catches it missing from the module.
    @Optional() private readonly transit?: TransitAuthorityService,
    // Round 40 — the shops' trading licences. Optional for the same reason.
    @Optional() private readonly agents?: AgentService,
    // 2026-11-13 — the hubs' scales, for their stamps. Optional for the same reason.
    @Optional() private readonly mdps?: MdpService,
  ) {}

  onApplicationBootstrap(): void {
    void this.sweep().catch(() => undefined);
    this.timer = setInterval(() => void this.sweep().catch(() => undefined), SWEEP_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** What is due and what is off, for one fleet, as of now. */
  reportFor(managerDid: string, now: number = Date.now()): PapersReport {
    const report: PapersReport = { lapsed: [], due: [], inDate: 0, unrecorded: 0 };
    const take = (subject: PaperRow['subject'], id: string, label: string, papers: PaperStatus[], onShift: boolean, cardSent = false) => {
      for (const p of papers) {
        if (p.state === 'ok') report.inDate++;
        else if (p.state === 'none') report.unrecorded++;
        else (p.state === 'lapsed' ? report.lapsed : report.due).push({ subject, id, label, kind: p.kind, state: p.state, expiresAt: p.expiresAt, daysLeft: p.daysLeft, onShift, ...(cardSent ? { cardSent } : {}) });
      }
    };
    for (const v of this.vehicles.list({ managerDid })) {
      if (v.status !== 'ACTIVE') continue;
      take('vehicle', v.vehicleId, v.plate, vehiclePapers(v, now), Boolean(this.fleet.activeForVehicle(v.vehicleId)));
    }
    for (const d of this.drivers.list({ managerDid })) {
      if (d.status !== 'ACTIVE') continue;
      take('driver', d.did, d.displayName, driverPapers(d, now), Boolean(this.fleet.activeForDriver(d.did)), Boolean(d.licenceRenewal));
    }
    const soonest = (a: PaperRow, b: PaperRow) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0);
    report.lapsed.sort(soonest);
    report.due.sort(soonest);
    return report;
  }

  /**
   * What only the network's staff can act on, as of now: couriers without a fleet, vehicles without an
   * owner, and how the fleets are doing with their own. The same date rules as everything else.
   *
   * 2026-12-09 — a lapsed paper's line and why a fleet is not offered work are said to the reader (`say`, the language the console
   * asks in): the phrases' English is the line offRoadLine and tradingBlocks write, word for word (the owner: "go ahead with the
   * weaknesses", C). Called with no reader — the staff notices count rows — they are said in English.
   */
  networkReport(now: number = Date.now(), say: SayWhy = inEnglish): PapersNetworkReport {
    const nameOf = (did: string) => this.drivers.list().find((d) => d.did === did)?.displayName ?? did;
    const couriers: CourierPaperRow[] = this.drivers
      .list()
      .filter((d) => !d.managerDid && d.status !== 'SUSPENDED')
      .map((d) => {
        const papers = driverPapers(d, now);
        return {
          did: d.did,
          displayName: d.displayName,
          badgeId: d.badgeId,
          status: d.status,
          registry: d.registry,
          jurisdiction: d.jurisdiction,
          classes: d.licence?.classes ?? [],
          ...(d.portrait?.photoRef ? { portraitRef: d.portrait.photoRef } : {}),
          licence: {
            number: d.licence?.number && d.licence.number !== 'n/a' ? d.licence.number : undefined,
            expiresAt: d.licence?.expiresAt,
            ...(d.licence?.copyRef ? { copyRef: d.licence.copyRef } : {}),
            ...(d.licence?.recordedBy ? { recordedBy: d.licence.recordedBy } : {}),
            ...(d.licence?.recordedAt ? { recordedAt: d.licence.recordedAt } : {}),
          },
          ...(d.licenceRenewal ? { renewal: { ...d.licenceRenewal } } : {}),
          ...(d.licenceRenewalRefusal ? { renewalRefusal: { ...d.licenceRenewalRefusal } } : {}),
          ...(d.cover ? { cover: { ...d.cover } } : {}),
          ...(d.kyc
            ? {
                documents: {
                  ...(d.kyc.licenceCopyRef ? { licenceCopyRef: d.kyc.licenceCopyRef } : {}),
                  ...(d.kyc.idCopyRef ? { idCopyRef: d.kyc.idCopyRef } : {}),
                  submittedAt: d.kyc.submittedAt,
                  ...(d.kyc.checkedAt ? { checkedAt: d.kyc.checkedAt } : {}),
                  ...(d.kyc.checkedBy ? { checkedBy: d.kyc.checkedBy } : {}),
                  ...(d.kyc.photosDeletedAt ? { photosDeletedAt: d.kyc.photosDeletedAt } : {}),
                },
              }
            : {}),
          papers,
          offRoad: lapsedOf(papers).map(offRoadLineSaid).map(say),
          onShift: Boolean(this.fleet.activeForDriver(d.did)),
          drives: this.fleet.recentVehicles(d.did).map((v) => v.plate),
        };
      })
      // A card waiting to be read comes first: that courier has done their part and is waiting on us.
      // Then worst first, as before — lapsed, running out, undated, in date.
      .sort((a, b) => Number(Boolean(b.renewal || b.cover?.sent)) - Number(Boolean(a.renewal || a.cover?.sent)) || worst(a.papers) - worst(b.papers) || a.displayName.localeCompare(b.displayName));
    const vehicles: LooseVehicleRow[] = this.vehicles
      .list()
      .filter((v) => !v.managerDid && v.status !== 'RETIRED')
      .map((v) => {
        const papers = vehiclePapers(v, now);
        const active = this.fleet.activeForVehicle(v.vehicleId);
        const d = v.documents ?? {};
        return {
          vehicleId: v.vehicleId,
          plate: v.plate,
          vehicleClass: v.vehicleClass,
          status: v.status,
          documents: { insuranceRef: d.insuranceRef, insuranceExpiresAt: d.insuranceExpiresAt, inspectionRef: d.inspectionRef, inspectionExpiresAt: d.inspectionExpiresAt },
          papers,
          offRoad: lapsedOf(papers).map(offRoadLineSaid).map(say),
          ...(active ? { onShiftWith: nameOf(active.driverDid) } : {}),
          ...(v.outOfService ? { outOfService: this.vehicles.outOfServiceShown(v.vehicleId) } : {}),
        };
      })
      .sort((a, b) => worst(a.papers) - worst(b.papers) || a.plate.localeCompare(b.plate));
    const fleets = { count: 0, withLapsed: 0, lapsed: 0, due: 0 };
    for (const m of this.managers.list()) {
      if (m.status !== 'ACTIVE') continue;
      const r = this.reportFor(m.did, now);
      fleets.count++;
      if (r.lapsed.length) fleets.withLapsed++;
      fleets.lapsed += r.lapsed.length;
      fleets.due += r.due.length;
    }

    /*
     * The operators' OWN papers, which nobody but staff can record — a company does not get to type the
     * date on the licence that says whether it may trade.
     *
     * Every active fleet is listed, not only the ones in trouble, because a reader has to be able to see
     * that a date is MISSING. That is the state most of them are in, and it is the state that made the
     * transport-operator licence unenforceable for as long as it was: a string with no date cannot lapse.
     */
    const carrierPapers: CarrierPaperRow[] = this.managers
      .list()
      .filter((m) => m.status !== 'DRAFT')
      .map((m) => ({
        did: m.did,
        companyName: m.tradingName || m.companyName,
        jurisdiction: m.jurisdiction,
        status: m.status,
        ...(this.managers.entityIdOrNone(m) ? { entityId: this.managers.entityIdOrNone(m)! } : {}),
        papers: fleetPapers(m, now),
        enforced: this.managers.enforcedFor(m),
        notOffered: this.managers.tradingBlocksSaid(m.did, now).map(say),
        recordedBy: m.papers?.recordedBy,
        recordedAt: m.papers?.recordedAt,
        copies: {
          ...(m.papers?.licenceCopyRef ? { operator_licence: m.papers.licenceCopyRef } : {}),
          ...(m.papers?.insuranceCopyRef ? { carrier_insurance: m.papers.insuranceCopyRef } : {}),
        },
        ...(m.papers?.insuranceCovers || m.papers?.insuranceLimit != null ? { insurance: { ...(m.papers.insuranceCovers ? { covers: m.papers.insuranceCovers } : {}), ...(m.papers.insuranceLimit != null ? { limit: m.papers.insuranceLimit, currency: m.papers.insuranceCurrency } : {}) } } : {}),
        // The owner of the image is how it gets deleted, not something a reader needs.
        sent: Object.fromEntries(
          Object.entries(m.papers?.sent ?? {}).map(([k, s]) => [k, { copyRef: s!.copyRef, expiresAt: s!.expiresAt, reference: s!.reference, sentAt: s!.sentAt, sentBy: s!.sentBy }]),
        ),
        refused: m.papers?.refused ?? {},
      }))
      // A document WAITING comes first: that fleet has done its part and is waiting on us, exactly as a
      // courier's card is. Then refused — capacity already off the board — then worst paper, then by name.
      .sort(
        (a, b) =>
          Number(Object.keys(b.sent).length > 0) - Number(Object.keys(a.sent).length > 0) ||
          Number(Boolean(b.notOffered.length)) - Number(Boolean(a.notOffered.length)) ||
          worst(a.papers) - worst(b.papers) ||
          a.companyName.localeCompare(b.companyName),
      );
    /*
     * BL1 — the carriers, by name, and what each is licensed to move.
     *
     * A carrier is whoever CONTRACTS to carry: an active fleet, or a driver with no manager, who is their
     * own. The same line the handle rule draws, and the only list on which a transit authority can be
     * recorded without somebody typing a DID.
     */
    const carriers: CarrierOption[] = [
      ...this.managers
        .list()
        .filter((m) => m.status === 'ACTIVE')
        .map((m) => ({ did: m.did, name: m.tradingName || m.companyName, kind: 'fleet' as const })),
      ...this.drivers
        .list()
        .filter((d) => !d.managerDid && d.status === 'ACTIVE')
        .map((d) => ({ did: d.did, name: d.displayName, kind: 'owner_driver' as const })),
    ].sort((a, b) => a.name.localeCompare(b.name));

    const byDid = new Map(carriers.map((c) => [c.did, c.name]));
    const transit = this.transit?.register((did) => byDid.get(did), now) ?? [];

    return { couriers, vehicles, fleets, carrierPapers, transit, carriers, shops: this.shopRows(now), sweep: this.lastRun, sweepEveryHours: SWEEP_MS / 3_600_000 };
  }

  /** Round 40 — every shop past joining, with its trading licence: what waits on us first, then what has stopped, then the rest. */
  shopRows(now: number = Date.now()): ShopLicenceRow[] {
    const order: Record<ShopLicenceStanding['state'], number> = { stopped: 0, grace: 1, due: 2, none: 3, ok: 4 };
    return (this.agents?.list() ?? [])
      .filter(approvedShop)
      .map((a) => ({
        did: a.did,
        shopName: a.shopName,
        zone: a.zone,
        country: this.agents!.countryOf(a),
        status: a.status,
        ...(a.requirements?.tradingLicence ? { number: a.requirements.tradingLicence } : {}),
        ...(a.licence ? { licence: { ...a.licence } } : {}),
        ...(a.kyc?.tradingLicenceRef ? { joiningCopyRef: a.kyc.tradingLicenceRef } : {}),
        ...(a.licenceRenewal ? { renewal: { ...a.licenceRenewal } } : {}),
        ...(a.licenceRenewalRefusal ? { renewalRefusal: { ...a.licenceRenewalRefusal } } : {}),
        standing: shopLicenceStanding(a, now),
        // 2026-12-09 — and, where staff stopped it, the stop as every staff view of the shop reads it (w-stop 2).
        ...(a.stoppedByStaff ? { stoppedByStaff: this.agents!.stopOf(a.did) } : {}),
      }))
      .sort((a, b) => Number(Boolean(b.renewal)) - Number(Boolean(a.renewal)) || order[a.standing.state] - order[b.standing.state] || a.shopName.localeCompare(b.shopName));
  }

  /** Returns what the pass did. */
  async sweep(now: number = Date.now()): Promise<{ shiftsEnded: number; notified: number; mails: number }> {
    const out = { shiftsEnded: 0, notified: 0, mails: 0 };
    // Every driver, fleet or independent: a lapsed licence ends the shift and tells them; a due one tells them.
    for (const d of this.drivers.list()) {
      if (d.status !== 'ACTIVE') continue;
      /*
       * WHO RECORDS IT, said to the person who has to act. A courier without a fleet was told to go to "the
       * fleet office" — an office they do not have — which is the same dead end the console had from the
       * other side. They send a photograph from the app instead, and the network's staff read it.
       */
      const own = !d.managerDid;
      /*
       * ONCE THE CARD IS SENT they have done their part, and "send a photo" would be telling them to repeat
       * themselves while it waits on somebody else — the rule the fleet's own papers keep below. A licence
       * still only running out says nothing more. One that has LAPSED still ends the shift and still says
       * why, because that is a fact about today and not an instruction.
       */
      const sent = Boolean(d.licenceRenewal);
      // SHORT, BECAUSE A NOTIFICATION IS READ ON A LOCK SCREEN. The long version of this ran to five lines
      // in the app's own inbox — one notification per phone screen, the next one cut in half.
      const next = sent ? said('papersWatch.next.sent') : own ? said('papersWatch.next.own') : said('papersWatch.next.fleet');
      for (const p of driverPapers(d, now)) {
        if (p.state !== 'due' && p.state !== 'lapsed') continue;
        if (sent && p.state === 'due') continue;
        if (p.state === 'lapsed' && this.fleet.activeForDriver(d.did)) {
          this.endShift(d.did, said('papersWatch.shiftEnded.driver', { off: offRoadSaid(p), next }));
          out.shiftsEnded++;
        }
        const body =
          p.state === 'lapsed'
            ? said('papersWatch.driver.lapsedBody', { off: offRoadSaid(p), next })
            : said('papersWatch.driver.dueBody', { paper: paperSaid(p.kind), day: shownDay(p.expiresAt ?? ''), next });
        // "in 1 day", never "in 1 day(s)". A paper that has not lapsed always has at least one day left
        // (paperStatus rounds up to the day it lapses), so the last day reads "in 1 day" and never "0".
        const left = p.daysLeft ?? 1;
        const title = p.state === 'lapsed' ? said('papersWatch.driver.lapsedTitle') : said('papersWatch.driver.dueTitle', { left });
        if (await this.tellOnce(`driver:${d.did}:${p.kind}:${p.expiresAt}:${p.state}`, d.did, noticeOf(title, body), p.state === 'lapsed' ? 'papers_lapsed' : 'papers_due', now, undefined, '/?go=home')) out.notified++;
      }
    }
    // Every fleet: a lapsed vehicle paper ends the shift on it and tells the driver; the fleet is mailed the report once per change.
    for (const m of this.managers.list()) {
      if (m.status !== 'ACTIVE') continue;
      const report = this.reportFor(m.did, now);
      for (const row of report.lapsed) {
        if (row.subject !== 'vehicle' || !row.onShift) continue;
        const active = this.fleet.activeForVehicle(row.id);
        if (!active) continue;
        this.endShift(active.driverDid, row.expiresAt ? said('papersWatch.shiftEnded.vehicleDay', { vehicle: row.label, paper: paperSaid(row.kind), day: shownDay(row.expiresAt) }) : said('papersWatch.shiftEnded.vehicle', { vehicle: row.label, paper: paperSaid(row.kind) }));
        out.shiftsEnded++;
      }
      const fresh = [...report.lapsed, ...report.due].filter((r) => !this.told.has(this.mailKey(m.did, r)));
      if (fresh.length && this.mail && m.contactEmail) {
        // 2026-11-27 — each line a phrase (what, the paper, its day, the days left), so the email says it in the fleet's language.
        const line = (r: PaperRow): Said => {
          const paper = paperSaid(r.kind);
          const days = r.state === 'due' && r.daysLeft != null ? r.daysLeft : undefined;
          const what = r.expiresAt
            ? r.state === 'lapsed'
              ? said('mail.papers-due.what.lapsedDay', { paper, day: shownDay(r.expiresAt) })
              : days !== undefined
                ? said('mail.papers-due.what.dueDayDays', { paper, day: shownDay(r.expiresAt), n: days })
                : said('mail.papers-due.what.dueDay', { paper, day: shownDay(r.expiresAt) })
            : days !== undefined
              ? said('mail.papers-due.what.paperDays', { paper, n: days })
              : paper;
          return said(r.subject === 'vehicle' ? 'mail.papers-due.item.vehicle' : 'mail.papers-due.item.driver', { label: r.label, what });
        };
        const sent = await this.mail.send('papers-due', { address: m.contactEmail, name: m.companyName, ...inCountry(m.jurisdiction) }, { company: m.companyName, lapsed: report.lapsed.map(line), due: report.due.map(line) });
        if (sent) {
          for (const r of fresh) this.told.set(this.mailKey(m.did, r), new Date(now).toISOString());
          out.mails++;
        }
      }

      /*
       * THE FLEET'S OWN INBOX, whatever happens to the mail. There is no mail transport yet: the mail above
       * lands in an outbox and is COUNTED as sent, so this report was "sent" to every fleet and read by none.
       * The fleet app has a bell now. Keyed apart from the mail, so neither ever waits on the other.
       */
      const unread = [...report.lapsed, ...report.due].filter((r) => !this.told.has(this.inboxKey(m.did, r)));
      if (unread.length && (await this.tellFleet(m.did, unread, now))) out.notified++;

      /*
       * AND THE COMPANY'S OWN PAPERS — the licence it trades on, and its cover — warned while there is time.
       * Where its sister enforces one, the day it lapses is the day the fleet's runs leave the board, and a
       * knob that takes a fleet off the market with no warning would be a trap rather than a rule.
       *
       * Not once the fleet has SENT the renewal: it has done its part, and "send the new document" would be
       * telling it to repeat itself while the document waits on us.
       */
      const enforced = new Set(this.managers.enforcedFor(m));
      for (const p of fleetPapers(m, now)) {
        if (p.state !== 'due' && p.state !== 'lapsed') continue;
        if (m.papers?.sent?.[p.kind as 'operator_licence' | 'carrier_insurance']) continue;
        const what = paperLowerSaid(p.kind);
        const costs = enforced.has(p.kind);
        const left = p.daysLeft ?? 1;
        const title = p.state === 'lapsed' ? said('papersWatch.fleetOwn.lapsedTitle', { what }) : said('papersWatch.fleetOwn.dueTitle', { what, left });
        const consequence =
          p.state === 'lapsed'
            ? costs ? said('papersWatch.fleetOwn.lapsedCosts') : said('papersWatch.fleetOwn.lapsedShown')
            : costs ? said('papersWatch.fleetOwn.dueCosts') : said('papersWatch.fleetOwn.dueRenew');
        const head = p.state === 'lapsed' ? offRoadSaid(p) : said('papersWatch.paperTo', { paper: paperSaid(p.kind), day: shownDay(p.expiresAt ?? '') });
        const body = said('papersWatch.fleetOwn.body', { head, consequence });
        const kind = p.state === 'lapsed' ? 'papers_lapsed' : 'papers_due';
        if (await this.tellOnce(`fleetown:${m.did}:${p.kind}:${p.expiresAt}:${p.state}`, m.did, noticeOf(title, body), kind, now, `papers:${m.did}:${p.kind}`)) out.notified++;
      }
    }
    /*
     * Round 40 — EVERY SHOP'S TRADING LICENCE (the user: "Expiry, notice, grace"): told thirty days before it runs out, again
     * the day it lapses, and when its fourteen days' grace are over and no new parcel can start there. Once per mark per
     * date, so a renewed licence starts again and an ignored notice is never repeated. A shop that has sent its renewed
     * licence is not told to send it: it has done its part. The day new parcels stop is said whatever it sent, because
     * that is a fact about today.
     */
    for (const a of this.agents?.list() ?? []) {
      if (!approvedShop(a)) continue;
      const l = shopLicenceStanding(a, now);
      if (l.state !== 'due' && l.state !== 'grace' && l.state !== 'stopped') continue;
      if (l.renewalSent && l.state !== 'stopped') continue;
      const words = shopLicenceNotice(l);
      if (await this.tellOnce(`shop:${a.did}:trading_licence:${l.expiresAt}:${l.state}`, a.did, words, l.state === 'due' ? 'papers_due' : 'papers_lapsed', now, `papers:${a.did}:trading_licence`)) out.notified++;
    }
    /*
     * 2026-11-13 — A SCALE'S STAMP (the owner: "shop and hub tools", T5): where the law stamps a scale used for trade (Kenya),
     * the shop or hub is told thirty days before the stamp runs out and on the day — once per mark per date, so a new stamp
     * starts again. Past it, its weights are the sender's word until the new date is recorded (site-tools.ts).
     */
    const sites: Array<{ did: string; tools?: SiteTools; country?: string; approved: boolean }> = [
      ...(this.agents?.list() ?? []).map((a) => ({ did: a.did, tools: a.tools, country: this.agents!.countryOf(a), approved: approvedShop(a) })),
      ...(this.mdps?.list() ?? []).map((h) => ({ did: h.did, tools: h.tools, country: this.mdps!.countryOf(h), approved: true })),
    ];
    for (const site of sites) {
      if (!site.approved || !site.tools?.scale?.stampedUntil) continue;
      const stamp = scaleStanding(site.tools, site.country, now);
      if (stamp.state !== 'due' && stamp.state !== 'lapsed') continue;
      const words = stampNoticeOf(stamp);
      if (await this.tellOnce(`site:${site.did}:scale_stamp:${stamp.stampedUntil}:${stamp.state}`, site.did, words, stamp.state === 'due' ? 'papers_due' : 'papers_lapsed', now, `papers:${site.did}:scale_stamp`)) out.notified++;
    }
    this.lastRun = { at: new Date(now).toISOString(), ...out };
    return out;
  }

  private mailKey(managerDid: string, r: PaperRow): string {
    return `fleet:${managerDid}:${r.subject}:${r.id}:${r.kind}:${r.expiresAt}:${r.state}`;
  }

  private inboxKey(managerDid: string, r: PaperRow): string {
    return `fleetinbox:${managerDid}:${r.subject}:${r.id}:${r.kind}:${r.expiresAt}:${r.state}`;
  }

  /**
   * The fleet's vehicles' and drivers' papers, as ONE notification per sweep rather than one per paper — a
   * fleet of forty lorries whose insurer renews them all on one date would otherwise get forty. Short,
   * because a notification is read on a lock screen: the first three by name, then how many more.
   */
  private async tellFleet(did: string, rows: PaperRow[], now: number): Promise<boolean> {
    if (!this.notifications) return false;
    const lapsed = rows.filter((r) => r.state === 'lapsed').length;
    const title = lapsed ? said('papersWatch.fleet.lapsedTitle', { n: lapsed }) : said('papersWatch.fleet.dueTitle', { n: rows.length });
    const named = rows.slice(0, 3).map((r) => {
      const gone = r.state === 'lapsed';
      const paper = paperSaid(r.kind);
      if (r.expiresAt) return said(gone ? 'papersWatch.fleet.entryLapsedDay' : 'papersWatch.fleet.entryDueDay', { label: r.label, paper, day: shownDay(r.expiresAt) });
      return said(gone ? 'papersWatch.fleet.entryLapsed' : 'papersWatch.fleet.entryDue', { label: r.label, paper });
    });
    const list = named.slice(1).reduce((all, one) => said('papersWatch.fleet.join', { all, one }), named[0]);
    const body = said('papersWatch.fleet.body', { list, more: rows.length > 3 ? said('papersWatch.fleet.more', { n: rows.length - 3 }) : '' });
    try {
      await this.notifications.notify(did, { kind: lapsed ? 'papers_lapsed' : 'papers_due', ...noticeOf(title, body), link: '/', tag: `papers:${did}:fleet`, data: {} });
      for (const r of rows) this.told.set(this.inboxKey(did, r), new Date(now).toISOString());
      return true;
    } catch (err) {
      this.logger.warn(`fleet papers notify failed for ${did}: ${(err as Error).message}`);
      return false;
    }
  }

  private endShift(driverDid: string, body: Said): void {
    try {
      this.fleet.endSession(driverDid, undefined, 'papers');
    } catch (err) {
      this.logger.warn(`could not end the shift of ${driverDid}: ${(err as Error).message}`);
      return;
    }
    void this.notifications?.notify(driverDid, { kind: 'papers_lapsed', ...noticeOf(said('papersWatch.shiftEnded.title'), body), link: '/?go=home', tag: `papers:${driverDid}:shift`, data: {} }).catch(() => undefined);
  }

  /** `link`: where the paper is renewed — 2026-11-02, a driver's licence card on the Driver app's home (one tap). */
  private async tellOnce(key: string, did: string, n: ReturnType<typeof noticeOf>, kind: 'papers_lapsed' | 'papers_due', now: number, tag = `papers:${did}:${kind}`, link = '/'): Promise<boolean> {
    if (!this.notifications || this.told.has(key)) return false;
    try {
      // The tag only collapses PUSH notifications on a lock screen; two different papers need two tags, or
      // the second warning silently replaces the first.
      await this.notifications.notify(did, { kind, ...n, link, tag, data: {} });
      this.told.set(key, new Date(now).toISOString());
      return true;
    } catch (err) {
      this.logger.warn(`papers notify failed for ${did}: ${(err as Error).message}`);
      return false;
    }
  }
}
