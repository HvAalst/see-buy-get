import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { refused } from '../../modules/pudo/notice-words/refuse';
import { said } from '../../modules/pudo/notice-words/say';

/**
 * A rate limit for a PUBLIC endpoint — the thing that makes "unauthenticated" different from "free".
 *
 * An endpoint anybody can call is an endpoint anybody can call a million times. Everything public in this
 * system until now was cheap and read-only; a shipment quote plans a route, so it is neither, and it is the
 * first surface a stranger can make the network do real work on.
 *
 * This is a per-caller sliding window, held in memory. That is honest for one instance and no more: behind
 * two of them a caller gets two windows, and the fix is a shared counter, not a cleverer local one. Stated
 * here rather than discovered later.
 *
 * The caller is the request IP, which is the only identity a public endpoint has. When merchant keys land,
 * the key becomes the caller and the limit becomes per-merchant — the guard does not change, only what it
 * keys on.
 */

export interface RateLimitSpec {
  /** How many requests one caller may make inside the window. */
  limit: number;
  /** The window, in seconds. */
  windowSec: number;
}

export const RATE_LIMIT_KEY = 'rateLimit';

/** Limit a route (or a whole controller) to `limit` requests per caller per `windowSec`. */
export const RateLimit = (limit: number, windowSec: number) => SetMetadata(RATE_LIMIT_KEY, { limit, windowSec } as RateLimitSpec);

/** One caller's hits inside the current window, newest last. */
type Hits = number[];

/**
 * 2026-12-08 — THE CEILING OVER AN ACCOUNT'S PEOPLE (hub plan part 0): where each of a hub's or a shop's people is counted as
 * themselves (`sbgRateKey`), all of them together may make this many times one person's limit (`sbgRateCeilingKey`) — so a
 * floor of ten works as ten, and one account cannot become a hundred callers by adding people.
 */
export const PEOPLE_CEILING = 10;

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly hits = new Map<string, Hits>();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const spec = this.reflector.getAllAndOverride<RateLimitSpec | undefined>(RATE_LIMIT_KEY, [context.getHandler(), context.getClass()]);
    if (!spec) return true;

    const req = context.switchToHttp().getRequest<{ sbgRateKey?: string; sbgRateCeilingKey?: string; ip?: string; socket?: { remoteAddress?: string }; route?: { path?: string }; url?: string }>();
    // An identified caller is counted as THEMSELVES; everyone else shares an IP bucket. `sbgRateKey` is set
    // by whatever guard ran first and worked out who this is — this one deliberately does not know or care
    // what an identity is, which is what keeps it in the foundation and out of the domain.
    const caller = req.sbgRateKey || req.ip || req.socket?.remoteAddress || 'unknown';
    const route = req.route?.path ?? req.url ?? '';
    const now = Date.now();
    const windowMs = spec.windowSec * 1000;
    // The ceiling first: refused there, the person's own count is not spent.
    if (req.sbgRateKey && req.sbgRateCeilingKey) this.count(`${req.sbgRateCeilingKey}:${route}`, { limit: spec.limit * PEOPLE_CEILING, windowSec: spec.windowSec }, now, true);
    this.count(`${caller}:${route}`, spec, now, false);
    if (req.sbgRateKey && req.sbgRateCeilingKey) this.count(`${req.sbgRateCeilingKey}:${route}`, { limit: spec.limit * PEOPLE_CEILING, windowSec: spec.windowSec }, now, false);
    if (this.hits.size > 10_000) this.sweep(now, windowMs); // a crude cap, so a flood of one-shot callers cannot pin memory
    return true;
  }

  /** One count: refused when full; `lookOnly` checks without counting this call. */
  private count(key: string, spec: RateLimitSpec, now: number, lookOnly: boolean): void {
    const windowMs = spec.windowSec * 1000;
    // Drop anything that has aged out, then decide. Pruning on read is what keeps the map from growing
    // without bound: a caller who never comes back leaves at most one stale entry, cleared below.
    const recent = (this.hits.get(key) ?? []).filter((at) => now - at < windowMs);
    if (recent.length >= spec.limit) {
      this.hits.set(key, recent);
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000));
      throw refused('RATE_LIMITED', said('refuse.rateLimit.tooManyRequestsTryAgain', { retryAfterSec }), { limit: spec.limit, windowSec: spec.windowSec, retryAfterSec });
    }
    if (lookOnly) return;
    recent.push(now);
    this.hits.set(key, recent);
  }

  private sweep(now: number, windowMs: number): void {
    for (const [key, hits] of this.hits) {
      if (hits.every((at) => now - at >= windowMs)) this.hits.delete(key);
    }
  }
}
