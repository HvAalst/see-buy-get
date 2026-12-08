import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { MdpService } from './mdp.service';

const TICK_MS = 60_000;
/** Every this many ticks, bags held for a hub's hours are asked again whether a driver would find it open now. */
const HOURS_EVERY = 10;

/**
 * 2026-12-08 — OUT ON TIME (hub plan part 5, D9): every minute, the hubs with cut-off times — and only those — are read; half an
 * hour before a stop's cut-off the hub is told to close its bags, and at it they go to drivers, full or not (MdpService.sweepCutOffs).
 * Every ten minutes, bags held because their hub would be closed when a driver got there go on by themselves once it would be open
 * (MdpService.letWaitingGo, which every act that frees a place asks too).
 */
@Injectable()
export class HubCutOffSweeper implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(HubCutOffSweeper.name);
  private timer?: ReturnType<typeof setInterval>;
  private ticks = 0;

  constructor(private readonly mdps: MdpService) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => this.run(), TICK_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private run(): void {
    this.ticks += 1;
    try {
      this.mdps.sweepCutOffs();
      if (this.ticks % HOURS_EVERY === 0) this.mdps.letWaitingGo();
    } catch (err) {
      this.logger.warn(`the cut-off sweep did not run: ${(err as Error).message}`);
    }
  }
}
