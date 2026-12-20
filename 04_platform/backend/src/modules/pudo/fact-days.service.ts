import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { cityNamed, cityOfPlace, dayOf, factDayOf, rollUp, windowDays, type FactContext, type FactDay, type FactPlace, type FactRow } from './fact-days';
import { MdpService } from './mdp.service';
import { ParcelService } from './parcel.service';

/** How often the counts are worked out again: hourly (a report of yesterday is final by morning; today's moves through the day). */
export const FACT_SWEEP_MS = 60 * 60 * 1000;

/**
 * 2026-12-20 — THE STORE OF FACTS, KEPT (fact-days.ts says what it holds and why it holds no people). One record per day in `fact-days`,
 * written with setMany — one write for every day that changed, never one per row. Idempotent: a quiet hour writes nothing.
 *
 * 2026-12-20 (the weaknesses of 12-20) — TWO KINDS OF RUN, the common practice of a daily roll-up on a growing store (the recent part
 * hourly, the whole of it nightly): the first run of each UTC day, and the first after a start, read every live parcel and work out
 * the whole window again — what changed on an older day (a late fee, a shop's city) is counted by then. Every other hour works out
 * only yesterday and today, from the parcels that ended on them (ParcelService.endedOn, an index): it never reads the others.
 */
@Injectable()
export class FactDaysService {
  private readonly days = new PersistentMap<string, FactDay>('fact-days');
  /** When the last sweep ran, and how many days it wrote: said on the Figures screen. */
  private last?: { at: string; written: number };
  /** The UTC day the whole window was last worked out on: a new day works it out whole again. */
  private wholeOn?: string;

  constructor(
    private readonly parcels: ParcelService,
    private readonly agents: AgentService,
    // 2026-12-20 — a hub's own town, for its counter (Mdp.town, given beside its address in the Hub app).
    @Optional() private readonly mdps?: MdpService,
  ) {}

  /**
   * Work out the days again and write those that changed; returns the days written. The whole window on the day's first run (or when
   * asked); else only yesterday and today, from the parcels that ended on them.
   */
  sweep(now: number = Date.now(), whole?: boolean): string[] {
    const window = windowDays(now);
    const today = dayOf(now);
    const all = whole || this.wholeOn !== today;
    const days = all ? window : window.slice(-2);
    const built = rollUp(all ? this.parcels.list() : this.parcels.endedOn(days), days, this.context());
    if (all) this.wholeOn = today;
    const written = this.write(built, now);
    this.last = { at: new Date(now).toISOString(), written: written.length };
    return written;
  }

  /**
   * 2026-12-20 (the weaknesses of 12-20) — A PLACE'S DAYS WORKED OUT AGAIN AT ONCE, when the town it is counted in changes (a shop says
   * its town; a hub gives a new one): the days of the window its parcels ended on, from the parcels that ended on those days. Returns
   * the days written.
   */
  recountPlace(did: string, now: number = Date.now()): string[] {
    const window = new Set(windowDays(now));
    const days = [...new Set(this.parcels.list({ agentDid: did }).filter((p) => p.destAgentDid === did).map((p) => factDayOf(p)))].filter((d): d is string => Boolean(d && window.has(d))).sort();
    if (!days.length) return [];
    return this.write(rollUp(this.parcels.endedOn(days), days, this.context()), now);
  }

  /** The days built that are not what is kept, written in one go; the days written. */
  private write(built: Map<string, FactRow[]>, now: number): string[] {
    const at = new Date(now).toISOString();
    const changed: Array<[string, FactDay]> = [];
    for (const [day, rows] of built) {
      const kept = this.days.get(day);
      // A day with nothing, never kept: nothing to write. A day kept, now empty (its parcels reopened): written empty.
      if (!kept && !rows.length) continue;
      if (kept && same(kept.rows, rows)) continue;
      changed.push([day, { day, builtAt: at, rows }]);
    }
    if (changed.length) this.days.setMany(changed);
    return changed.map(([d]) => d);
  }

  /** The days kept from `from` to `to` (inclusive, `YYYY-MM-DD`), in order. A day never built is simply absent. */
  between(from: string, to: string): FactDay[] {
    return [...this.days.values()].filter((d) => d.day >= from && d.day <= to).sort((a, b) => (a.day < b.day ? -1 : 1));
  }

  /** The first day the sweep still works out again: days before it are kept as they were last built. */
  windowStart(now: number = Date.now()): string {
    return windowDays(now)[0];
  }

  /** When the counts were last worked out, if since the server started. */
  lastSweep(): { at: string; written: number } | undefined {
    return this.last;
  }

  private context(): FactContext {
    const places = new Map<string, FactPlace | undefined>();
    const placeOf = (did: string | undefined): FactPlace | undefined => {
      if (!did) return undefined;
      if (!places.has(did)) {
        const a = this.agents.find(did);
        const country = a ? this.agents.countryOf(a) : undefined;
        // A hub's counter: its hub's own town where it gave one, else where it stands.
        const hubTown = a?.hubCounterOf ? cityNamed(this.mdps?.find(a.hubCounterOf)?.town ?? '', country) : '';
        places.set(did, a && country ? { country, city: hubTown || cityOfPlace(a, country), kind: a.hubCounterOf ? 'hub' : 'shop' } : undefined);
      }
      return places.get(did);
    };
    return {
      placeOf,
      originCountryOf: (p) => placeOf(p.originAgentDid)?.country,
      currencyOf: (country) => catalogueEntry(country)?.currency,
    };
  }
}

/** The same rows, in the same order (the roll-up sorts them by key). */
function same(a: FactRow[], b: FactRow[]): boolean {
  return a.length === b.length && JSON.stringify(a) === JSON.stringify(b);
}

/** 2026-12-20 — the counts worked out hourly (pattern of the other sweepers; under jest nothing ticks: a test sweeps when it means to). */
@Injectable()
export class FactDaysSweeper implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(FactDaysSweeper.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(private readonly facts: FactDaysService) {}

  onApplicationBootstrap(): void {
    if (process.env.JEST_WORKER_ID) return;
    this.timer = setInterval(() => this.run(), FACT_SWEEP_MS);
    this.timer.unref?.();
    // The first run a minute after start, not during it: the server answers first.
    setTimeout(() => this.run(), 60_000).unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private run(): void {
    try {
      this.facts.sweep();
    } catch (err) {
      this.logger.warn(`the daily counts were not worked out: ${(err as Error).message}`);
    }
  }
}
