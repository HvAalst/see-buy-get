import { Injectable, Optional } from '@nestjs/common';
import { FxService as RateBook } from '../../foundation/money/fx.service';

// Real-time FX engine (SSE-071) for cross-border settlement (SSE-042), with a transparent fixed spread and a 60-second rate lock.
// 2026-12-24 — the rates are the platform's own rate book (foundation/money, read daily: exchange-rates.service.ts). The table below was a
// second book beside it, typed once and never changed; it is what a test without the money module is left with.

const USD_VALUE: Record<string, number> = { USD: 1, EUR: 1.08, GBP: 1.27, SGD: 0.74, CNY: 0.14 };
const SPREAD = 0.005; // 0.5%, transparent

export interface FxQuote {
  from: string;
  to: string;
  rate: number; // mid rate from→to
  spread: number;
  lockedUntilMs: number; // 60s lock
}

@Injectable()
export class FxService {
  constructor(@Optional() private readonly book?: RateBook) {}

  quote(from: string, to: string, now: number = Date.now()): FxQuote {
    const rate = this.midRate(from, to);
    return { from, to, rate: round6(rate), spread: SPREAD, lockedUntilMs: now + 60_000 };
  }

  /** Convert an amount, applying the spread in the recipient's favour-adverse direction. */
  convert(amount: number, from: string, to: string): { converted: number; rate: number; spread: number } {
    if (from === to) return { converted: round2(amount), rate: 1, spread: 0 };
    const rate = this.midRate(from, to);
    const effective = rate * (1 - SPREAD);
    return { converted: round2(amount * effective), rate: round6(rate), spread: SPREAD };
  }

  supported(currency: string): boolean {
    return Boolean(this.book?.point(currency)) || currency in USD_VALUE;
  }

  private midRate(from: string, to: string): number {
    // A currency the book has no rate for is refused, by name: it used to count as worth a dollar.
    if (this.book) return this.book.rateFor(from, to).rate;
    const f = USD_VALUE[from] ?? 1;
    const t = USD_VALUE[to] ?? 1;
    return f / t;
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
