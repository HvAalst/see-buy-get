import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { ClearingJobService } from './clearing-job.service';
import { ClearingLicenceService } from './clearing-licence.service';
import { ClearingMandateService } from './clearing-mandate.service';

/**
 * 2026-12-11 — BEFORE A LICENCE OR AN AUTHORISATION RUNS OUT (the clearing-agent plan, part 3's weaknesses; the owner: "go ahead and
 * fix the weaknesses as well"). Nothing happens on the day a licence or an authorisation ends, so it is looked for: every hour, an
 * agent whose checked licence runs out within 30 days, then 7, is told once each, and once on the day it stops; both companies
 * under an authorisation that ends within 30 days, then 7, likewise. Each warning is kept on the record it is about.
 *
 * 2026-12-28 — and clearing work that is over, ended (clearing-job.service.ts): its days are up, its file has an agent or is closed.
 */
@Injectable()
export class ClearingExpirySweeper implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ClearingExpirySweeper.name);
  private timer?: ReturnType<typeof setInterval>;
  private first?: ReturnType<typeof setTimeout>;

  constructor(
    @Optional() private readonly licences?: ClearingLicenceService,
    @Optional() private readonly mandates?: ClearingMandateService,
    @Optional() private readonly jobs?: ClearingJobService,
  ) {}

  onApplicationBootstrap(): void {
    const run = () => {
      try {
        this.sweep();
      } catch (err) {
        this.logger.warn(`the clearing expiry sweep did not run: ${(err as Error).message}`);
      }
    };
    // Once a minute after start as well: a server restarted more often than hourly (each deploy) would otherwise never sweep.
    this.first = setTimeout(run, 60_000);
    this.first.unref?.();
    this.timer = setInterval(run, 3_600_000);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.first) clearTimeout(this.first);
    if (this.timer) clearInterval(this.timer);
  }

  /** Tell what is due; how many licences and authorisations were told about. */
  sweep(now: number = Date.now()): { licences: number; mandates: number } {
    this.jobs?.settle(now);
    return { licences: this.licences?.warnRunningOut(now) ?? 0, mandates: this.mandates?.warnRunningOut(now) ?? 0 };
  }
}
