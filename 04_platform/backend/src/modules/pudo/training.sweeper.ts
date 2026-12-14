import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { TrainingService } from './training.service';

/**
 * 2026-12-14 — every hour: a member of staff is reminded on their bell of a lesson asked of them (once when asked, once a few
 * days before its day, once when the day passed, and once that a role's screens wait for it); and what a member of staff
 * who left a year ago took and passed is deleted (training.service.ts remind, forgetDeparted).
 */
@Injectable()
export class TrainingSweeper implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(TrainingSweeper.name);
  private timer?: ReturnType<typeof setInterval>;
  private running = false;

  constructor(private readonly training: TrainingService) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => void this.sweep(), 3_600_000);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** One sweep at a time: a slow one is never run twice over. */
  async sweep(now: number = Date.now()): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.training.remind(now);
      this.training.forgetDeparted(now);
    } catch (err) {
      this.logger.warn(`the training sweep did not run: ${(err as Error).message}`);
    } finally {
      this.running = false;
    }
  }
}
