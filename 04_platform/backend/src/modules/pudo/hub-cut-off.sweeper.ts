import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { HubLiveWatch } from './hub-live-watch';
import { MdpService } from './mdp.service';
import { DispatchService } from './dispatch.service';

const TICK_MS = 60_000;

/**
 * 2026-12-08 — OUT ON TIME (hub plan part 5, D9): every minute, the hubs with cut-off times — and only those — are read; half an
 * hour before a stop's cut-off the hub is told to close its bags, and at it they go to drivers, full or not (MdpService.sweepCutOffs).
 * 2026-12-09 — and every minute, every bag held on the network is asked again (the owner's answer H1): an act on a hub's floor lets
 * go only the bags held for that hub, so a bag held for another hub this one could take, a bag held for a hub's hours, or room freed
 * by a bag that went elsewhere goes here — up to a minute later than before (MdpService.letWaitingGo, asked with no hub).
 * 2026-12-09 — and after both, the hubs whose screens are listening are told what changed by the clock or by the sweep — a bag
 * gone late, bags sent at a cut-off or let go, a hold released — one message a hub a sweep (HubLiveWatch; weakness A2).
 * 2026-12-09 — and first, every claim that lapsed lets go: a bag or a load claimed and not collected in its time goes back on the
 * board, its driver and their office told — on the clock, not only when somebody reads the board (DispatchService).
 */
@Injectable()
export class HubCutOffSweeper implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(HubCutOffSweeper.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly mdps: MdpService,
    @Optional() private readonly watch?: HubLiveWatch,
    // Optional so a sweeper built without it still sweeps the hubs; the module gives it.
    @Optional() private readonly dispatch?: DispatchService,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => this.sweep(), TICK_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** One minute's sweep: the cut-offs, then every bag held on the network, then the screens told. The codes let go. */
  sweep(now: number = Date.now()): string[] {
    let gone: string[] = [];
    try {
      // A lapsed claim first: a bag it lets go is offered at once, and may then go at a cut-off below.
      this.dispatch?.releaseNoShowBags(now);
      this.dispatch?.publishReadyFreight(now);
    } catch (err) {
      this.logger.warn(`the lapsed claims were not let go: ${(err as Error).message}`);
    }
    try {
      this.mdps.sweepCutOffs(now);
    } catch (err) {
      this.logger.warn(`the cut-off sweep did not run: ${(err as Error).message}`);
    }
    try {
      gone = this.mdps.letWaitingGo(now);
    } catch (err) {
      this.logger.warn(`the bags held were not asked again: ${(err as Error).message}`);
    }
    try {
      this.watch?.watch(now);
    } catch (err) {
      this.logger.warn(`the hubs' screens were not told: ${(err as Error).message}`);
    }
    return gone;
  }
}
