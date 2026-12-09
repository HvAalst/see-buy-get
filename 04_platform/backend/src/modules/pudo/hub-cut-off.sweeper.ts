import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { HubLiveWatch } from './hub-live-watch';
import { MdpService } from './mdp.service';

const TICK_MS = 60_000;
/** Every this many ticks, bags held for a hub's hours are asked again whether a driver would find it open now. */
const HOURS_EVERY = 10;

/**
 * 2026-12-08 — OUT ON TIME (hub plan part 5, D9): every minute, the hubs with cut-off times — and only those — are read; half an
 * hour before a stop's cut-off the hub is told to close its bags, and at it they go to drivers, full or not (MdpService.sweepCutOffs).
 * Every ten minutes, bags held because their hub would be closed when a driver got there go on by themselves once it would be open
 * (MdpService.letWaitingGo, which every act that frees a place asks too).
 * 2026-12-09 — and after both, the hubs whose screens are listening are told what changed by the clock or by the sweep — a bag
 * gone late, bags sent at a cut-off or let go, a hold released — one message a hub a sweep (HubLiveWatch; weakness A2).
 */
@Injectable()
export class HubCutOffSweeper implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(HubCutOffSweeper.name);
  private timer?: ReturnType<typeof setInterval>;
  private ticks = 0;

  constructor(
    private readonly mdps: MdpService,
    @Optional() private readonly watch?: HubLiveWatch,
  ) {}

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
    try {
      this.watch?.watch();
    } catch (err) {
      this.logger.warn(`the hubs' screens were not told: ${(err as Error).message}`);
    }
  }
}
