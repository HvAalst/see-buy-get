import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { AgentService } from './agent.service';
import { DriverService } from './driver.service';
import { MdpService } from './mdp.service';
import { noticeOf, said } from './notice-words/say';
import { NotificationService } from './notification.service';
import type { MissingDeclarationRow } from './record-declaration.types';

/**
 * 2026-12-16 — A COUNTRY TURNS THE CRIMINAL RECORD ON AFTER PEOPLE WERE LET IN (E5; the country's tick list, country-checklist.ts).
 *
 * The shops, hubs and drivers let in there before had nothing to declare then, and have no declaration now. By the common practice of
 * re-screening after a rule changes (an existing licensee is asked to bring what new ones bring, and keeps working while it does), none
 * of them is stopped for it:
 *  - each is a line on vetting staff's queue ("declaration missing"), in its own country (GET sbg/record-declarations/missing);
 *  - a shop's or a hub's owner is asked for it once, on their bell, the notice opening their app's home where the declaration is — the
 *    same words as at sign-up, one tick and one tap;
 *  - a driver's record is vetting staff's own check, as at their approval: ticked from the queue.
 * Asked or declared only where the country's law asks it (criminalRecordAsked, one function): anywhere else nothing is kept.
 */
@Injectable()
export class RecordDeclarationService {
  constructor(
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    private readonly drivers: DriverService,
    @Optional() private readonly notifications?: NotificationService,
  ) {}

  /** Every shop, hub and driver whose declaration is missing, each in its country: shops first, then hubs, then drivers, by name. */
  missing(): MissingDeclarationRow[] {
    const shops = this.agents
      .list()
      .filter((a) => this.agents.recordMissing(a))
      .map((a): MissingDeclarationRow => ({ kind: 'shop', id: a.did, name: a.shopName, country: this.agents.countryOf(a), ...(a.recordAskedAt ? { askedAt: a.recordAskedAt } : {}) }));
    const hubs = this.mdps
      .list()
      .filter((m) => this.mdps.recordMissing(m))
      .map((m): MissingDeclarationRow => ({ kind: 'hub', id: m.mdpId, name: m.name, country: this.mdps.countryOf(m), ...(m.recordAskedAt ? { askedAt: m.recordAskedAt } : {}) }));
    const drivers = this.drivers
      .list()
      .filter((d) => this.drivers.recordMissing(d))
      .map((d): MissingDeclarationRow => ({ kind: 'driver', id: d.did, name: d.displayName, country: this.drivers.homeCountryOf(d.did) ?? '' }));
    const byName = (x: MissingDeclarationRow, y: MissingDeclarationRow) => x.name.localeCompare(y.name);
    return [...shops.sort(byName), ...hubs.sort(byName), ...drivers.sort(byName)];
  }

  /** Whether this shop's owner has a declaration to make (the Shop app reads it). */
  shopMissing(did: string): boolean {
    const shop = this.agents.find(did);
    return Boolean(shop && this.agents.recordMissing(shop));
  }

  /** Whether this hub's owner has a declaration to make (the Hub app reads it). */
  hubMissing(mdpId: string): boolean {
    return this.mdps.recordMissing(this.mdps.require(mdpId));
  }

  /**
   * The owners of the shops and hubs whose declaration is missing, asked once each on their bell: the notice opens their app's home,
   * where the declaration is. Answers how many were asked.
   */
  ask(now: number = Date.now()): number {
    let asked = 0;
    for (const shop of this.agents.list()) {
      if (shop.recordAskedAt || !this.agents.recordMissing(shop)) continue;
      this.agents.noteRecordAsked(shop.did, now);
      void this.notifications
        ?.notify(shop.did, { kind: 'record_declaration', ...noticeOf(said('recordDeclaration.title'), said('recordDeclaration.body')), link: '/?go=home', tag: `record-declaration:${shop.did}`, data: { shopDid: shop.did } })
        .catch(() => undefined);
      asked += 1;
    }
    for (const hub of this.mdps.list()) {
      if (hub.recordAskedAt || !this.mdps.recordMissing(hub)) continue;
      this.mdps.noteRecordAsked(hub.mdpId, now);
      void this.notifications
        ?.notify(hub.did, { kind: 'record_declaration', ...noticeOf(said('recordDeclaration.title'), said('recordDeclaration.body')), link: '/?go=home', tag: `record-declaration:${hub.mdpId}`, data: { mdpId: hub.mdpId } })
        .catch(() => undefined);
      asked += 1;
    }
    return asked;
  }
}

/** Hourly: a country's tick list confirmed in the morning has its owners asked within the hour. The sweep itself is cheap. */
const SWEEP_MS = 60 * 60 * 1000;

/** The clock of RecordDeclarationService, kept apart so that a test building the service never starts one. */
@Injectable()
export class RecordDeclarationSweeper implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RecordDeclarationSweeper.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(private readonly declarations: RecordDeclarationService) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      try {
        this.declarations.ask();
      } catch (err) {
        this.logger.warn(`owners were not asked for their declaration: ${(err as Error).message}`);
      }
    }, SWEEP_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }
}
