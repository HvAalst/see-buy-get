import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { AsyncLocalStorage } from 'async_hooks';
import { randomUUID } from 'crypto';
import { afterKept, ifNotKept, inBlock } from '../store/persistent-map';
import { DeadLetter, EventEnvelope, EventHandler, PublishOptions } from './event.types';

interface TraceContext {
  traceId: string;
}

export interface EventBusConfig {
  /** Max delivery attempts per subscriber before dead-lettering (at-least-once). */
  maxAttempts: number;
  /** Backoff in ms for a given attempt number (1-based). Defaults to 0 (sandbox/tests). */
  backoffMs: (attempt: number) => number;
}

/** Optional DI token to override bus config in production wiring. */
export const EVENT_BUS_CONFIG = 'EVENT_BUS_CONFIG';

/**
 * EventBus — the async cascade spine (T-002, INF-1).
 *
 * - Typed pub/sub over EventEnvelope.
 * - At-least-once delivery: each subscriber is retried up to `maxAttempts`; a handler that
 *   never succeeds is moved to the dead-letter queue (one failing subscriber never blocks
 *   the others).
 * - Trace propagation: handlers run inside an AsyncLocalStorage scope carrying the event's
 *   traceId, so any event they publish inherits it automatically — the whole cascade shares
 *   one correlation id without threading it by hand.
 */
@Injectable()
export class EventBus {
  /** Cap on the retained in-memory event log (observability/tests only). Newest kept, oldest dropped. */
  private static readonly LOG_CAP = 10_000;
  private readonly logger = new Logger(EventBus.name);
  private readonly handlers = new Map<string, Set<EventHandler>>();
  /** Handlers that hear every event, whatever its type: see subscribeAll. */
  private readonly everyHandlers = new Set<EventHandler>();
  private readonly log: EventEnvelope[] = [];
  private readonly deadLetters: DeadLetter[] = [];
  private readonly als = new AsyncLocalStorage<TraceContext>();
  private readonly config: EventBusConfig;

  constructor(@Optional() @Inject(EVENT_BUS_CONFIG) config?: Partial<EventBusConfig>) {
    this.config = {
      maxAttempts: config?.maxAttempts ?? 3,
      backoffMs: config?.backoffMs ?? (() => 0),
    };
  }

  /** Subscribe to an event type. Returns an unsubscribe function. */
  subscribe<T = unknown>(type: string, handler: EventHandler<T>): () => void {
    const set = this.handlers.get(type) ?? new Set<EventHandler>();
    set.add(handler as EventHandler);
    this.handlers.set(type, set);
    return () => this.handlers.get(type)?.delete(handler as EventHandler);
  }

  /**
   * Hear every event, whatever its type — for something that reacts to "a thing happened" rather than to what it was
   * (the live view: a console told to look again). Delivered like any subscriber, retried and dead-lettered the same
   * way. Returns an unsubscribe function.
   */
  subscribeAll(handler: EventHandler): () => void {
    this.everyHandlers.add(handler);
    return () => this.everyHandlers.delete(handler);
  }

  /**
   * Publish an event and deliver it to all subscribers (awaiting delivery so callers can
   * rely on completion in tests). The traceId defaults to the ambient cascade trace, then
   * an explicit override, then a fresh id.
   */
  async publish<T = unknown>(type: string, payload: T, options: PublishOptions = {}): Promise<EventEnvelope<T>> {
    const traceId = options.traceId ?? this.als.getStore()?.traceId ?? randomUUID();
    const envelope: EventEnvelope<T> = {
      id: randomUUID(),
      type,
      traceId,
      occurredAt: new Date().toISOString(),
      source: options.source,
      attempt: 0,
      payload,
    };
    // 2026-12-09 — PUBLISHED INSIDE AN ACT'S ONE WRITE (together): told once that write is kept, and never where it was not —
    // nobody hears of a bag loaded, or money paid, that was put back. Answered all the same, so no caller is left waiting.
    if (inBlock()) {
      return new Promise<EventEnvelope<T>>((resolve) => {
        afterKept(() => void this.deliverAll(envelope).then(() => resolve(envelope), () => resolve(envelope)));
        ifNotKept(() => resolve(envelope));
      });
    }
    await this.deliverAll(envelope);
    return envelope;
  }

  private async deliverAll(envelope: EventEnvelope): Promise<void> {
    this.log.push(envelope);
    // Ring buffer: the log is observability/test-only (getLog copies it), so bound it — otherwise a
    // long-running instance grows it without limit (one entry per publish, forever).
    if (this.log.length > EventBus.LOG_CAP) this.log.splice(0, this.log.length - EventBus.LOG_CAP);

    const subscribers = [...(this.handlers.get(envelope.type) ?? []), ...this.everyHandlers];
    await Promise.all(subscribers.map((handler) => this.deliver(handler, envelope)));
  }

  /** All events ever published (newest last). For observability/tests. */
  getLog(): ReadonlyArray<EventEnvelope> {
    return [...this.log];
  }

  /** Events whose delivery to a subscriber exhausted all attempts. */
  getDeadLetters(): ReadonlyArray<DeadLetter> {
    return [...this.deadLetters];
  }

  private async deliver(handler: EventHandler, envelope: EventEnvelope): Promise<void> {
    for (let attempt = 1; attempt <= this.config.maxAttempts; attempt += 1) {
      try {
        const attempted: EventEnvelope = { ...envelope, attempt };
        // Run inside the trace scope so downstream publishes inherit the traceId.
        await this.als.run({ traceId: envelope.traceId }, () => Promise.resolve(handler(attempted)));
        return;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (attempt >= this.config.maxAttempts) {
          this.logger.warn(`Dead-lettering ${envelope.type} (${envelope.id}) after ${attempt} attempts: ${message}`);
          this.deadLetters.push({ envelope, error: message, failedAt: new Date().toISOString() });
          return;
        }
        const wait = this.config.backoffMs(attempt);
        if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      }
    }
  }
}
