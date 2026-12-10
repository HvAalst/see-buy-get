import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { MdpService } from './mdp.service';

/** A minute after the server starts (a new release of the time-zone database comes with a new server), then twice a day. */
const FIRST_MS = 60_000;
const EVERY_MS = 12 * 60 * 60_000;

/**
 * 2026-12-10 — A HUB'S CLOCK CHOICE, ASKED AGAIN (gap 3; the coordinator): each hub whose owner's choice is no longer one of its
 * country's clocks is told, once for that choice (MdpService.tellLostClocks). Kept out of the service so a test building it never
 * starts a clock.
 */
@Injectable()
export class HubClockSweeper implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(HubClockSweeper.name);
  private first?: ReturnType<typeof setTimeout>;
  private timer?: ReturnType<typeof setInterval>;

  constructor(private readonly mdps: MdpService) {}

  onApplicationBootstrap(): void {
    this.first = setTimeout(() => this.sweep(), FIRST_MS);
    this.first.unref?.();
    this.timer = setInterval(() => this.sweep(), EVERY_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.first) clearTimeout(this.first);
    if (this.timer) clearInterval(this.timer);
  }

  /** One look at every hub with a clock its owner chose. The hubs told. */
  sweep(now: number = Date.now()): string[] {
    try {
      return this.mdps.tellLostClocks(now);
    } catch (err) {
      this.logger.warn(`the hubs' clock choices were not asked again: ${(err as Error).message}`);
      return [];
    }
  }
}
