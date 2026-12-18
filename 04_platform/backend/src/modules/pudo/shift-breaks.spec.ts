import { Test } from '@nestjs/testing';
import { AgentService } from './agent.service';
import { MdpService } from './mdp.service';
import { BagClosureService } from './bag-closure.service';
import { RoutingService } from './routing.service';
import { CorridorService } from './corridor.service';
import { ShelfService } from './shelf.service';
import { VendorService } from './vendor.service';
import { ParcelService } from './parcel.service';
import { ToteService } from './tote.service';
import { VehicleService } from './vehicle.service';
import { DriverService } from './driver.service';
import { FleetService } from './fleet.service';
import { DispatchService } from './dispatch.service';
import { RouteConstraintService } from './route-constraint.service';
import { WalletGateService } from './wallet-gate.service';
import { CargoService } from './cargo.service';
import { MediaService } from './media.service';
import { MarketPulseStore } from './market-pulse.store';
import { MarketPulseService } from './market-pulse.service';
import { RatingService } from './rating.service';
import { MonitorService } from './monitor.service';
import { GraduationService } from './graduation.service';
import { VendorCallbackService } from './vendor-callback.service';
import { ConsignmentService } from './consignment.service';
import { BagPlanService } from './bag-plan.service';
import { ForthcomingService } from './forthcoming.service';
import { DockService } from './dock.service';
import { FleetManagerService } from './fleet-manager.service';
import { PersonService } from './person.service';
import { NotificationService } from './notification.service';
import { NotificationDispatcher } from './notification-dispatcher.service';
import { UnclaimedService } from './unclaimed.service';
import { ReturnService } from './return.service';
import { OutboxPushSender } from './push-sender';
import { PUSH_SENDER } from './notification.types';
import { GazetteerGeocoder, GEOCODER } from './geocoder';
import { HeuristicRouter, ROUTER } from './router';
import { DigitalTwinService } from '../m7/digital-twin.service';
import { TrackingService } from '../m4/tracking.service';
import { TrackingContextService } from '../m4/tracking-context.service';
import { NormalizationService } from '../m4/normalization.service';
import { ConnectorRegistry, MobileSdkConnector, RestCarrierConnector } from '../m4/connectors/connectors';
import { WalletService } from '../m1/wallet/wallet.service';
import { DidService } from '../../foundation/did/did.service';
import { AuthService } from '../../foundation/auth/auth.service';
import { EntityService } from '../../foundation/entity/entity.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { BooksService } from '../../foundation/books/books.service';
import { FxService } from '../../foundation/money/fx.service';
import { IdentityVault } from '../../foundation/data-firewall/identity-vault.service';
import { OperationalStore } from '../../foundation/data-firewall/operational-store.service';
import { FieldEncryption } from '../../foundation/data-firewall/field-encryption.service';
import { LedgerService } from '../../foundation/ledger/ledger.service';
import { InMemoryLedgerAdapter } from '../../foundation/ledger/in-memory-ledger.adapter';
import { LEDGER_ADAPTER } from '../../foundation/ledger/ledger.types';
import { EventBus } from '../../foundation/events/event-bus.service';
import { PayoutService } from '../../foundation/payouts/payout.service';
import { SandboxPayoutRail } from '../../foundation/payouts/sandbox-rail.adapter';
import { PAYOUT_RAIL } from '../../foundation/payouts/payout.types';
import { VehicleStandstillService } from './vehicle-standstill.service';
import { DRIVER_HOURS_DEFAULT, ruleBookOf, useCountryRuleBook } from './country-checklist';
import { breakDue, breakLeftMs, breakNow, FORGOTTEN_SHIFT_IDLE_MIN, forgottenAt } from './shift-breaks';
import type { ShiftBreak } from './fleet.types';
import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * 2026-12-18 — A DRIVER'S BREAK WITHIN A SHIFT, AND A SHIFT LEFT RUNNING (the owner: "shouldn't drivers also be able to not end their
 * shift but to 'rest'?" — "build 1 to 5"; shift-breaks.ts).
 */
const MIN = 60_000;
const H = 60 * MIN;
const EU = { breakAfterMinutes: 270, breakMinutes: 45, breakPartMinutes: 15 };
const T0 = Date.parse('2026-12-18T06:00:00.000Z');
const at = (min: number) => new Date(T0 + min * MIN).toISOString();
const brk = (fromMin: number, toMin: number, endedMin?: number): ShiftBreak => ({ from: at(fromMin), until: at(toMin), ...(endedMin != null ? { endedAt: at(endedMin) } : {}) });

describe('when a break is due — counted the EU way (561/2006 art. 7)', () => {
  it('is due after 4½ hours on shift with no break, and not a minute before', () => {
    expect(breakDue(at(0), [], T0 + 269 * MIN, EU)).toMatchObject({ due: false, workedMin: 269, since: at(0), afterBreak: false });
    expect(breakDue(at(0), [], T0 + 270 * MIN, EU)).toMatchObject({ due: true, workedMin: 270, since: at(0), afterBreak: false });
    // The country's own figures, not the EU's: read from what it is given.
    expect(breakDue(at(0), [], T0 + 120 * MIN, { ...EU, breakAfterMinutes: 120 }).due).toBe(true);
  });

  it('a break split 15 + 30 is a whole break: the clock starts again at the end of the second part', () => {
    const breaks = [brk(120, 135), brk(240, 270)];
    const d = breakDue(at(0), breaks, T0 + 400 * MIN, EU);
    expect(d).toMatchObject({ since: at(270), afterBreak: true, workedMin: 130, due: false });
    expect(breakDue(at(0), breaks, T0 + 540 * MIN, EU)).toMatchObject({ due: true, workedMin: 270, since: at(270) });
  });

  it('10 + 35 is not: a part under 15 minutes counts for nothing, so the clock runs on from the start', () => {
    const breaks = [brk(100, 110), brk(200, 235)];
    const d = breakDue(at(0), breaks, T0 + 315 * MIN, EU);
    expect(d.afterBreak).toBe(false);
    expect(d.since).toBe(at(0));
    // …though no minute spent on either is counted as time on shift: 315 − 10 − 35.
    expect(d.workedMin).toBe(270);
    expect(d.due).toBe(true);
  });

  it('a whole 45 resets the clock; time on any break is never time on shift; a break ended early counts as long as it ran', () => {
    // 45 planned, ended after 20: one part of 20. A second of 25 makes the whole.
    const breaks = [brk(60, 105, 80), brk(150, 175)];
    expect(breakDue(at(0), breaks, T0 + 200 * MIN, EU)).toMatchObject({ since: at(175), afterBreak: true, workedMin: 25 });
    expect(breakDue(at(0), [brk(60, 105)], T0 + 300 * MIN, EU)).toMatchObject({ since: at(105), workedMin: 195, due: false });
  });

  it('never due while a break runs, and the running one is known with what is left of it', () => {
    const running = [brk(280, 310)];
    expect(breakNow(running, T0 + 290 * MIN)).toEqual(running[0]);
    expect(breakLeftMs(running, T0 + 290 * MIN)).toBe(20 * MIN);
    expect(breakDue(at(0), running, T0 + 290 * MIN, EU).due).toBe(false);
    // Ended early by the driver: nothing runs, nothing is left.
    expect(breakNow([brk(280, 310, 285)], T0 + 290 * MIN)).toBeUndefined();
    expect(breakLeftMs([brk(280, 310, 285)], T0 + 290 * MIN)).toBe(0);
  });
});

describe('a shift left running — the moment it is ended at, by the rule alone', () => {
  const base = { startedAt: at(0), shiftHours: 13, aboard: false, onBreak: false };
  it('past its limit, nothing aboard, no sign for two hours: ended at the last sign', () => {
    expect(forgottenAt({ ...base, signs: [at(600)] }, T0 + 14 * H)).toBe(at(600));
    expect(FORGOTTEN_SHIFT_IDLE_MIN).toBe(120);
  });
  it('never before the limit, nor within two hours of a sign, nor with anything aboard, nor on a break', () => {
    expect(forgottenAt({ ...base, signs: [at(60)] }, T0 + 13 * H)).toBeUndefined();
    expect(forgottenAt({ ...base, signs: [new Date(T0 + 14 * H - 119 * MIN).toISOString()] }, T0 + 14 * H)).toBeUndefined();
    expect(forgottenAt({ ...base, aboard: true, signs: [at(60)] }, T0 + 20 * H)).toBeUndefined();
    expect(forgottenAt({ ...base, onBreak: true, signs: [at(60)] }, T0 + 20 * H)).toBeUndefined();
  });
  it('with no sign at all, the shift start is the last one', () => {
    expect(forgottenAt({ ...base, signs: [undefined] }, T0 + 14 * H)).toBe(at(0));
  });
});

describe('a break on the real fleet, dispatch and notification services', () => {
  let fleet: FleetService;
  let drivers: DriverService;
  let vehicles: VehicleService;
  let dispatch: DispatchService;
  let notifications: NotificationService;
  let dispatcher: NotificationDispatcher;
  let pushes: OutboxPushSender;
  let events: EventBus;
  let parcels: ParcelService;
  let mdps: MdpService;
  let agents: AgentService;
  let managers: FleetManagerService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        AgentService, WalletGateService, CorridorService, ParcelService, MonitorService, RatingService,
        GraduationService, VendorService, VendorCallbackService, ShelfService, RoutingService, MdpService, BagClosureService,
        BagPlanService, ForthcomingService, DockService, ToteService, ConsignmentService, VehicleService,
        DriverService, FleetService, DispatchService, RouteConstraintService, MarketPulseStore, MarketPulseService, FleetManagerService,
        PersonService, AuthService,
        NotificationService, OutboxPushSender, { provide: PUSH_SENDER, useExisting: OutboxPushSender },
        NotificationDispatcher, UnclaimedService, ReturnService,
        MediaService, CargoService, DigitalTwinService, TrackingService, TrackingContextService, NormalizationService,
        ConnectorRegistry, RestCarrierConnector, MobileSdkConnector,
        WalletService, DidService, IdentityVault, OperationalStore, FieldEncryption, LedgerService, EventBus,
        EntityService, PresenceService, BooksService, FxService,
        PayoutService, SandboxPayoutRail, { provide: PAYOUT_RAIL, useExisting: SandboxPayoutRail },
        { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter },
        GazetteerGeocoder, { provide: GEOCODER, useExisting: GazetteerGeocoder },
        HeuristicRouter, { provide: ROUTER, useExisting: HeuristicRouter },
      ],
    }).compile();
    moduleRef.get(EntityService).seed();
    moduleRef.get(FxService).seed();
    fleet = moduleRef.get(FleetService);
    drivers = moduleRef.get(DriverService);
    vehicles = moduleRef.get(VehicleService);
    dispatch = moduleRef.get(DispatchService);
    notifications = moduleRef.get(NotificationService);
    dispatcher = moduleRef.get(NotificationDispatcher);
    pushes = moduleRef.get(OutboxPushSender);
    events = moduleRef.get(EventBus);
    parcels = moduleRef.get(ParcelService);
    mdps = moduleRef.get(MdpService);
    agents = moduleRef.get(AgentService);
    managers = moduleRef.get(FleetManagerService);
  });

  afterEach(() => dispatcher.onModuleDestroy());

  let seq = 0;
  function aFleet() {
    seq += 1;
    const m = managers.register({ companyName: `Break Haulage ${seq}`, contactPhone: `+25480088${seq}0`, ownerFullName: 'O O', ownerNationalId: `MGR-BR-${seq}`, location: { lat: -1.2, lng: 36.8 }, requirements: { businessRegistrationNo: `BRN-BR-${seq}`, transportOperatorLicence: `TOL-BR-${seq}`, taxId: `TAX-BR-${seq}` } });
    managers.submitKyc(m.did, { businessRegCertRef: 'r', operatorLicenceRef: 'l', ownerIdRef: 'i', proofOfAddressRef: 'a' });
    managers.decideKyc(m.did, true);
    managers.recordBond(m.did);
    return m.did;
  }
  function aDriver(managerDid?: string) {
    seq += 1;
    const d = drivers.register({ displayName: `Driver ${seq}`, fullName: `D ${seq}`, nationalId: `ID-BR-${seq}`, mobile: `+2547660${String(seq).padStart(5, '0')}`, licenceClasses: ['truck'], licenceNumber: `L-BR-${seq}`, licenceExpiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString(), criminalRecordClear: true, ...(managerDid ? { managerDid } : {}) } as never);
    drivers.submitKyc(d.did, { idCopyRef: 'i', licenceCopyRef: 'l' });
    drivers.decideKyc(d.did, true);
    const truck = vehicles.register({ plate: `BR-${seq}`, vehicleClass: 'truck', truckSubtype: 'flatbed', capacityKg: 10_000, ownerName: 'X', equipment: ['TLT'], baseFee: 10, pricePerKm: 0.5, minMultiplier: 0.8, maxMultiplier: 1.5, ...(managerDid ? { managerDid } : {}) } as never);
    fleet.couple(d.did, truck.vehicleId);
    notifications.subscribe(d.did, 'driver', { endpoint: `https://push/br-${seq}`, keys: { p256dh: 'BPk_p256dh_key', auth: 'auth_secret' } });
    return { did: d.did, vehicleId: truck.vehicleId };
  }
  const startedHoursAgo = (did: string, hours: number, now: number) => {
    fleet.activeForDriver(did)!.startedAt = new Date(now - hours * H).toISOString();
  };
  const bell = (did: string, title: string) => notifications.inboxFor(did).filter((n) => n.title === title);
  const rung = (did: string, tagStart: string) => pushes.outboxFor(did).filter((p) => (p.payload.tag ?? '').startsWith(tagStart));

  describe('taking one', () => {
    it('one tap with its minutes: held offers until its end, kept on the shift; refused outside 5 to 120 minutes before anything is written', () => {
      const d = aDriver();
      const now = Date.now();
      expect(() => fleet.snooze(d.did, 3, true, now)).toThrow('A break lasts from 5 to 120 minutes');
      expect(() => fleet.snooze(d.did, undefined, true, now)).toThrow('A break lasts from 5 to 120 minutes');
      expect(() => fleet.snooze(d.did, 121, true, now)).toThrow('A break lasts from 5 to 120 minutes');
      expect(fleet.activeForDriver(d.did)!.breaks).toBeUndefined();

      const a = fleet.snooze(d.did, 30, true, now);
      expect(a.breaks).toEqual([{ from: new Date(now).toISOString(), until: new Date(now + 30 * MIN).toISOString() }]);
      expect(a.snoozedUntil).toBe(new Date(now + 30 * MIN).toISOString());
      // Dispatch offers nothing while it runs: every offer asks acceptingWork.
      expect(fleet.acceptingWork(d.did, now + 10 * MIN)).toBe(false);
      expect(fleet.onBreakUntil(d.did, now + 10 * MIN)).toBe(new Date(now + 30 * MIN).toISOString());
      expect(fleet.acceptingWork(d.did, now + 31 * MIN)).toBe(true);
      expect(fleet.onBreakUntil(d.did, now + 31 * MIN)).toBeUndefined();
    });

    it('ended early in one tap: its real end kept beside the planned one, and work comes again', () => {
      const d = aDriver();
      const now = Date.now();
      fleet.snooze(d.did, 45, true, now);
      fleet.resume(d.did, now + 12 * MIN);
      expect(fleet.activeForDriver(d.did)!.breaks).toEqual([{ from: new Date(now).toISOString(), until: new Date(now + 45 * MIN).toISOString(), endedAt: new Date(now + 12 * MIN).toISOString() }]);
      expect(fleet.acceptingWork(d.did, now + 13 * MIN)).toBe(true);
      expect(fleet.breakLeftMs(d.did, now + 13 * MIN)).toBe(0);
    });

    it('"no new offers until I start again" is not a break, and a snooze taken before breaks existed goes on working', () => {
      const d = aDriver();
      const now = Date.now();
      fleet.snooze(d.did, undefined, false, now);
      expect(fleet.activeForDriver(d.did)!.breaks).toBeUndefined();
      expect(fleet.acceptingWork(d.did, now + H)).toBe(false);
      fleet.resume(d.did, now + H);
      // A shift running at deploy, snoozed the old way for an hour.
      fleet.activeForDriver(d.did)!.snoozedUntil = new Date(Date.now() + H).toISOString();
      expect(fleet.acceptingWork(d.did)).toBe(false);
      expect(fleet.onBreakUntil(d.did)).toBeUndefined();
    });

    it('their office sees until when; only the driver sees that one is due', () => {
      const d = aDriver();
      const now = Date.now();
      startedHoursAgo(d.did, 5, now);
      expect(fleet.breakFor(d.did, true, now)?.due).toMatchObject({ workedMin: 300, afterBreak: false });
      expect(fleet.breakFor(d.did, false, now)).toEqual({});
      fleet.snooze(d.did, 15, true, now);
      expect(fleet.breakFor(d.did, false, now + MIN)).toEqual({ from: new Date(now).toISOString(), until: new Date(now + 15 * MIN).toISOString() });
    });
  });

  describe('the bells', () => {
    it('a break due: said once per stretch of work, in the bell only — never rung', async () => {
      const d = aDriver();
      const now = Date.now();
      startedHoursAgo(d.did, 4, now);
      expect(await dispatcher.sweepBreaks(now)).toBe(0);
      expect(await dispatcher.sweepBreaks(now + 31 * MIN)).toBe(1);
      expect(await dispatcher.sweepBreaks(now + 40 * MIN)).toBe(0);
      const due = bell(d.did, 'Time for a break');
      expect(due).toHaveLength(1);
      expect(due[0]).toMatchObject({ kind: 'shift_hours', title: 'Time for a break', link: '/?go=home' });
      expect(due[0].body).toBe('You have been on shift for 4 hours and 31 minutes without a break. Take one when you can stop safely: nothing new reaches you while it lasts.');
      expect(rung(d.did, 'break:')).toEqual([]);
    });

    it('a break over at its end: rung once, with the offers waiting, opening the offers — never when ended early', async () => {
      const d = aDriver();
      // Begun 15 minutes ago and some seconds, so the sweep at its end runs at the real clock the bell reads too.
      const now = Date.now() - 15 * MIN - 5_000;
      fleet.snooze(d.did, 15, true, now);
      expect(await dispatcher.sweepBreaks(now + 14 * MIN)).toBe(0);
      expect(await dispatcher.sweepBreaks(now + 15 * MIN + 5_000)).toBe(1);
      expect(await dispatcher.sweepBreaks(now + 20 * MIN)).toBe(0);
      const over = bell(d.did, 'Your break is over');
      expect(over).toHaveLength(1);
      expect(over[0]).toMatchObject({ title: 'Your break is over', body: 'Offers reach you again from now.', link: '/?go=route' });
      expect(rung(d.did, 'break:over:')).toHaveLength(1);

      const e = aDriver();
      fleet.snooze(e.did, 15, true, now);
      fleet.resume(e.did, now + 5 * MIN);
      expect(await dispatcher.sweepBreaks(now + 16 * MIN)).toBe(0);
      expect(bell(e.did, 'Your break is over')).toEqual([]);
    });

    it('nothing rings while a break runs: a notice reaches the bell, and no phone', async () => {
      const office = aFleet();
      const d = aDriver(office);
      fleet.snooze(d.did, 30, true);
      await notifications.notify(d.did, { kind: 'load_assigned', title: 'A load for you', body: 'From your office', tag: 'freight:x' });
      expect(bell(d.did, 'A load for you')).toHaveLength(1);
      expect(rung(d.did, 'freight:x')).toEqual([]);
      fleet.resume(d.did);
      await notifications.notify(d.did, { kind: 'load_assigned', title: 'A load for you', body: 'From your office', tag: 'freight:y' });
      expect(rung(d.did, 'freight:y')).toHaveLength(1);
    });
  });

  describe('receivers', () => {
    it('a load on the road is expected later by what is left of its driver\'s break — and nothing said reveals why', () => {
      const d = aDriver();
      const now = Date.now();
      const expected = new Date(now + 3 * H).toISOString();
      const internals = dispatch as unknown as { passages: unknown; laneDriveFor: () => undefined };
      internals.passages = { views: () => [], crossingOf: () => undefined, arrivalOf: () => ({ expectedAt: expected, drive: { kmh: 60, basis: 'standard' } }) };
      internals.laneDriveFor = () => undefined;
      const load = { freightId: 'frt_break', status: 'in_transit', claimedBy: d.did } as never;
      expect(dispatch.passageFacts(load, now).arrival?.expectedAt).toBe(expected);
      fleet.snooze(d.did, 30, true, now);
      const facts = dispatch.passageFacts(load, now + 10 * MIN);
      expect(facts.arrival?.expectedAt).toBe(new Date(now + 3 * H + 20 * MIN).toISOString());
      expect(JSON.stringify(facts)).not.toMatch(/break/i);
    });

    it('the public tracking read and the receivers\' notices carry no word of a break', () => {
      const src = readFileSync(join(__dirname, 'parcel.service.ts'), 'utf8');
      const track = src.slice(src.indexOf('  track(trackingKey: string)'), src.indexOf('  intakeConsumerSend('));
      expect(track).not.toMatch(/break/i);
      // The break's words are said to the driver only: none is a parcel's or a load's notice.
      const words = readFileSync(join(__dirname, 'notice-words', 'en', 'shift-breaks.ts'), 'utf8');
      expect(words).not.toMatch(/'(parcel|load|receiver|sender)\./);
    });
  });

  describe('a shift left running', () => {
    function watch() {
      return new VehicleStandstillService(events, fleet, drivers, vehicles, dispatch, { sitesOf: () => [] } as never, mdps, agents, undefined, parcels, undefined, notifications);
    }

    it('past its limit, nothing aboard, standing two hours: ended where it came to stand — the rest counted from then — and the driver told', () => {
      const d = aDriver();
      const now = Date.now();
      const w = watch();
      startedHoursAgo(d.did, 14, now);
      const home = { lat: -1.3, lng: 36.9 };
      // It came to stand at home three hours ago; the phone left on there goes on sending the same place.
      w.track(d.did, home, now - 3 * H);
      w.track(d.did, home, now - MIN);
      fleet.activeForDriver(d.did)!.lastLocatedAt = new Date(now - MIN).toISOString();
      const ended = w.endForgottenShifts(now);
      expect(ended.map((a) => a.driverDid)).toEqual([d.did]);
      expect(ended[0].endedAt).toBe(new Date(now - 3 * H).toISOString());
      expect(ended[0].endedIdle).toBe(new Date(now).toISOString());
      expect(fleet.activeForDriver(d.did)).toBeUndefined();
      // Their rest counts from the last sign of work: three hours of it are already behind them.
      expect(fleet.restHoursSince(d.did, now)).toBe(3);
      const told = bell(d.did, 'Your shift was ended for you');
      expect(told).toHaveLength(1);
      expect(told[0].title).toBe('Your shift was ended for you');
      expect(told[0].body).toMatch(/^Your shift ran past its limit of 13 hours with nothing aboard and no sign of work for 2 hours, so it was ended at \d\d:\d\d, your last sign of work\. Your rest counts from then\.$/);
    });

    it('its fleet office is told too, quietly: who, and when on the office’s own clock; one tap opens that driver’s line', async () => {
      const office = aFleet();
      managers.setTimeZone(office, 'Asia/Tokyo');
      notifications.subscribe(office, 'fleet', { endpoint: 'https://push/br-office', keys: { p256dh: 'BPk_p256dh_key', auth: 'auth_secret' } });
      const d = aDriver(office);
      const now = Date.now();
      const w = new VehicleStandstillService(events, fleet, drivers, vehicles, dispatch, { sitesOf: () => [] } as never, mdps, agents, undefined, parcels, undefined, notifications, managers);
      startedHoursAgo(d.did, 14, now);
      w.track(d.did, { lat: -1.3, lng: 36.9 }, now - 3 * H);
      w.track(d.did, { lat: -1.3, lng: 36.9 }, now - MIN);
      const [ended] = w.endForgottenShifts(now);
      expect(ended?.driverDid).toBe(d.did);
      await new Promise((r) => setImmediate(r));
      const name = drivers.get(d.did).displayName;
      const told = bell(office, `The shift of ${name} was ended by SeeBuyGet`);
      expect(told).toHaveLength(1);
      // Tokyo keeps no summer time: nine hours ahead of UTC all year.
      const tokyo = new Date(Date.parse(ended.endedAt!) + 9 * H).toISOString().slice(11, 16);
      expect(told[0].body).toContain(`so SeeBuyGet ended it at ${tokyo}, the last sign of work. The rest of ${name} counts from then.`);
      expect(told[0].link).toBe(`/?go=drivers&record=${encodeURIComponent(d.did)}`);
      // A bell, never a sound: nothing was pushed to the office's phone.
      expect(pushes.outboxFor(office)).toEqual([]);
    });

    it('never with anything aboard, never before the limit, never within two hours of a move, never on a break', () => {
      const now = Date.now();
      const w = watch();
      const aboard = aDriver();
      startedHoursAgo(aboard.did, 14, now);
      const claims = jest.spyOn(dispatch, 'claimsFor').mockImplementation((did) => (did === aboard.did ? [{} as never] : []));
      const early = aDriver();
      startedHoursAgo(early.did, DRIVER_HOURS_DEFAULT.shiftHours - 0.5, now);
      const moving = aDriver();
      startedHoursAgo(moving.did, 14, now);
      w.track(moving.did, { lat: -1.3, lng: 36.9 }, now - 30 * MIN);
      const resting = aDriver();
      startedHoursAgo(resting.did, 14, now);
      fleet.snooze(resting.did, 30, true, now - 10 * MIN);
      expect(w.endForgottenShifts(now)).toEqual([]);
      claims.mockRestore();
      expect(fleet.activeForDriver(aboard.did)).toBeDefined();
    });

    it('2026-12-18 — never where the country switched it off: the shift runs on, nobody is told', async () => {
      const d = aDriver();
      const now = Date.now();
      const w = watch();
      startedHoursAgo(d.did, 14, now);
      w.track(d.did, { lat: -1.3, lng: 36.9 }, now - 3 * H);
      useCountryRuleBook(ruleBookOf({ [drivers.countryOfWork(d.did)]: { driver_hours: { ...DRIVER_HOURS_DEFAULT, endForgottenShift: false } as never } }));
      try {
        expect(w.endForgottenShifts(now)).toEqual([]);
        // Nor by the minute's sweep, which asks it.
        w.sweep(now);
        await new Promise((r) => setImmediate(r));
        expect(fleet.activeForDriver(d.did)).toBeDefined();
        expect(bell(d.did, 'Your shift was ended for you')).toEqual([]);
      } finally {
        useCountryRuleBook(undefined);
      }
      // Switched on again: ended.
      expect(w.endForgottenShifts(now).map((a) => a.driverDid)).toEqual([d.did]);
    });

    it('2026-12-18 — several of one office ended in one sweep: one bell — how many, the first names — opening the drivers; the next replaces it', async () => {
      const office = aFleet();
      const crew = [aDriver(office), aDriver(office), aDriver(office), aDriver(office)];
      const now = Date.now();
      const w = new VehicleStandstillService(events, fleet, drivers, vehicles, dispatch, { sitesOf: () => [] } as never, mdps, agents, undefined, parcels, undefined, notifications, managers);
      for (const d of crew) {
        startedHoursAgo(d.did, 14, now);
        w.track(d.did, { lat: -1.3, lng: 36.9 }, now - 3 * H);
      }
      expect(w.endForgottenShifts(now)).toHaveLength(4);
      await new Promise((r) => setImmediate(r));
      const shifts = notifications.inboxFor(office).filter((n) => n.kind === 'shift_hours');
      expect(shifts).toHaveLength(1);
      expect(shifts[0].title).toBe('4 shifts were ended by SeeBuyGet');
      const names = crew.slice(0, 3).map((d) => drivers.get(d.did).displayName).join(', ');
      expect(shifts[0].body).toBe(`The shifts of ${names} and one more driver ran past their limit with nothing aboard and no sign of work for 2 hours, so SeeBuyGet ended each at its last sign of work. Their rest counts from then.`);
      expect(shifts[0].link).toBe('/?go=drivers');
      // Each driver is still told their own.
      for (const d of crew) expect(bell(d.did, 'Your shift was ended for you')).toHaveLength(1);
      // The next sweep's, unread, takes its place: one line in the bell, the one that holds.
      const late = aDriver(office);
      startedHoursAgo(late.did, 14, now);
      w.track(late.did, { lat: -1.3, lng: 36.9 }, now - 3 * H);
      w.endForgottenShifts(now);
      await new Promise((r) => setImmediate(r));
      const after = notifications.inboxFor(office).filter((n) => n.kind === 'shift_hours');
      expect(after.map((n) => n.title)).toEqual([`The shift of ${drivers.get(late.did).displayName} was ended by SeeBuyGet`]);
    });
  });
});
