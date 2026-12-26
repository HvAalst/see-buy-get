import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { BegunFormService } from './begun-form.service';

const SWEEP_MS = 60 * 60 * 1000;

/** 2026-12-26 — the forms begun and never sent, deleted once their three days are over whether or not anybody types another (begun-form.service.ts). */
@Injectable()
export class BegunFormSweeper implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(BegunFormSweeper.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(private readonly forms: BegunFormService) {}

  onApplicationBootstrap(): void {
    // Under jest nothing ticks: a test sweeps when it means to.
    if (process.env.JEST_WORKER_ID) return;
    this.run();
    this.timer = setInterval(() => this.run(), SWEEP_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private run(): void {
    try {
      this.forms.sweep();
    } catch (err) {
      this.logger.warn(`the forms begun and not sent were not cleared: ${(err as Error).message}`);
    }
  }
}
