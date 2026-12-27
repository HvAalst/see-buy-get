import { Injectable, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { FX_BASE, FxService } from '../../foundation/money/fx.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { capitalCitiesOf, townCorrectOf, townMergesOf } from './country-checklist';
import { cityKey } from './fact-days';
import { lookupPlace } from './geo-gazetteer';
import { FactDaysService } from './fact-days.service';
import { changesOf } from './figure-changes';
import type { FigureChanges } from './figure-ask.types';
import { answerFigure, townNamed, BUILT_IN_FIGURES, BUILT_IN_IDS, definitionOf, periodOf, type AnswerContext, type FigureAnswer, type FigureDefinition } from './figures';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/** A member of staff: by name for the record, by key to tell two apart (staff-of.ts). */
export interface FigureStaff {
  name: string;
  key: string;
}

/** `proposed`: waits for a second person. `approved`: in use. `withdrawn`: taken out of use by two. `declined`: never used. */
export type FigureState = 'proposed' | 'approved' | 'withdrawn' | 'declined';

interface StoredFigure {
  def: FigureDefinition;
  state: FigureState;
  proposedBy: string;
  proposedByKey: string;
  proposedAt: string;
  approvedBy?: string;
  approvedAt?: string;
  /** Asked to be taken out of use: waits for a second person, the figure in use meanwhile. */
  withdrawAsked?: { by: string; byKey: string; at: string; reason: string };
  withdrawnBy?: string;
  withdrawnAt?: string;
  declined?: { by: string; at: string; reason: string };
}

/** A figure as the console lists it. */
export interface FigureView {
  figure: FigureDefinition;
  state: FigureState | 'built_in';
  builtIn: boolean;
  proposedBy?: string;
  proposedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  withdrawAsked?: { by: string; at: string; reason: string };
  /** Something about it waits for a second person, and the reader is the one who asked: they cannot approve it. */
  mine: boolean;
}

/** A figure asked for that the facts cannot give: what was asked, by whom, when — so staff see what the store would have to keep. */
export interface FigureWish {
  id: string;
  at: string;
  by: string;
  name: string;
  /** The dimension, value or measure asked for that the facts do not carry. */
  wanted: string;
}

/** 2026-12-20 — a town a shop or hub gave that the map does not know: perhaps another town's spelling, to merge in the country's tick list. */
export interface UnknownTown {
  country: string;
  town: string;
  /** How many shops and hub counters gave it, in the days still counted. */
  places: number;
}

export interface FigureList {
  items: FigureView[];
  wishes: FigureWish[];
  /** 2026-12-20 — towns given that the map does not know and nobody marked right, in the reader's countries (at most UNKNOWN_TOWNS_SHOWN). */
  unknownTowns: UnknownTown[];
  /** 2026-12-20 (round 3) — every town given, with how many places gave it (at most TOWNS_GIVEN_SHOWN): what a merge would move, said beside it. */
  townsGiven: UnknownTown[];
  /** When the counts were last worked out since the server started, and the first day still worked out again. */
  counts: { lastAt?: string; windowStart: string };
}

/** Towns the map does not know, said on the list: the first thirty, by country and name. */
const UNKNOWN_TOWNS_SHOWN = 30;
/** Every town given, for what a merge would move: the first five hundred. */
const TOWNS_GIVEN_SHOWN = 500;
/** Wishes kept: the last fifty. */
const WISHES_KEPT = 50;
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

/**
 * 2026-12-20 — THE LIST OF NAMED FIGURES, KEPT (figures.ts says what a figure is and how it is answered).
 *
 * - The BUILT-IN figures are figures.ts's own: listed first, answered like any other, never changed or withdrawn.
 * - A figure staff ADD is proposed by one member of staff and approved by a DIFFERENT one ("a staff account takes two"); declined by
 *   anybody, the proposer included, with why. A proposal is answered before it is approved, so the second person sees what it gives.
 * - TAKEN OUT OF USE the same way: one asks with why, a different one approves; declining the ask keeps it in use.
 * - A proposal the facts cannot give is refused with why, before anything is written — and kept as a wish (`figure-wishes`, the last 50),
 *   the "wanted fact" an assistant will also log through this same door later.
 */
@Injectable()
export class FiguresService {
  private readonly figures = new PersistentMap<string, StoredFigure>('figure-definitions');
  private readonly wishes = new PersistentMap<string, FigureWish>('figure-wishes');

  constructor(
    private readonly facts: FactDaysService,
    @Optional() private readonly fx?: FxService,
    @Optional() private readonly agents?: AgentService,
  ) {}

  /* ------------------------------------------------------------------ read -- */

  list(me?: FigureStaff, now: number = Date.now(), scope: readonly string[] | null = null): FigureList {
    const builtIn: FigureView[] = BUILT_IN_FIGURES.map((f) => ({ figure: f, state: 'built_in', builtIn: true, mine: false }));
    const order: Record<FigureState, number> = { proposed: 0, approved: 1, withdrawn: 2, declined: 3 };
    const own = [...this.figures.values()]
      .filter((s) => s.state === 'proposed' || s.state === 'approved')
      .sort((a, b) => order[a.state] - order[b.state] || (a.proposedAt < b.proposedAt ? 1 : -1))
      .map((s) => this.shown(s, me));
    const last = this.facts.lastSweep();
    return {
      items: [...builtIn, ...own],
      wishes: [...this.wishes.values()].sort((a, b) => (a.at < b.at ? 1 : -1)),
      ...this.towns(scope, now),
      counts: { ...(last ? { lastAt: last.at } : {}), windowStart: this.facts.windowStart(now) },
    };
  }

  /**
   * A FIGURE ANSWERED for a period, over the countries given (the reader's, or the one picked; null: every country). A built-in, one in
   * use, or one proposed (so the second person sees what it gives before approving); never one withdrawn or declined.
   */
  answer(figureId: string, ask: { period?: string; at?: string; from?: string; to?: string }, scope: readonly string[] | null, now: number = Date.now()): FigureAnswer & { places?: Record<string, string> } {
    const def = this.usable(figureId);
    const period = periodOf(ask.period || def.period, ask.at, ask.from, ask.to, now);
    if (!period) throw refused('VALIDATION_FAILED', said('refuse.figures.badPeriod'), { field: 'period' });
    const answered = answerFigure({ ...def, builtIn: BUILT_IN_IDS.has(def.id) }, this.facts.between(period.from, period.to), period, this.context(scope), this.facts.windowStart(now));
    // Split by place: each shop's or hub counter's own name beside its id (a business's name, never a person's).
    const at = answered.how.split.indexOf('place');
    if (at < 0 || !this.agents) return answered;
    const places: Record<string, string> = {};
    for (const c of answered.cells) {
      const id = c.key[at];
      const a = id ? this.agents.find(id) : undefined;
      if (a?.shopName) places[id] = a.shopName;
    }
    return { ...answered, places };
  }

  /** 2026-12-27 — the largest changes of the last whole week, over the reader's countries (figure-changes.ts). */
  changes(scope: readonly string[] | null, now: number = Date.now()): FigureChanges {
    const day = (n: number): string => new Date(now - n * 86_400_000).toISOString().slice(0, 10);
    return changesOf(this.facts.between(day(21), day(0)), this.context(scope), now);
  }

  /** The figures a question can be answered with: built-in and in use. One that waits for a second person is not in use yet. */
  inUse(): FigureDefinition[] {
    return [...BUILT_IN_FIGURES, ...[...this.figures.values()].filter((s) => s.state === 'approved').map((s) => s.def)];
  }

  private context(scope: readonly string[] | null): AnswerContext {
    const fx = this.fx;
    return {
      scope,
      capitalsOf: (country) => capitalCitiesOf(country),
      townMergesOf: (country) => townMergesOf(country),
      ...(fx
        ? {
            convert: (amount: number, from: string) => {
              try {
                return { value: fx.convert(amount, from, FX_BASE), currency: FX_BASE };
              } catch {
                return undefined;
              }
            },
          }
        : {}),
    };
  }

  /* ----------------------------------------------------------------- write -- */

  /** A member of staff proposes a figure: checked whole first; a fact the store does not keep is refused, and the wish kept. */
  propose(raw: unknown, by: FigureStaff, now: number = Date.now()): FigureView {
    const checked = definitionOf(raw);
    if ('refused' in checked) {
      const { field, wanted } = checked.refused;
      if (wanted) {
        // The refusal's own record, nothing else: what was asked that the facts cannot give.
        this.noteWish(text((raw as { name?: unknown } | null)?.name, 80), wanted, by, now);
        throw refused('VALIDATION_FAILED', said('refuse.figures.notAFact', { wanted }), { field });
      }
      throw refused('VALIDATION_FAILED', field === 'name' ? said('refuse.figures.nameLength') : said('refuse.figures.partWrong', { field }), { field });
    }
    const id = `fig-${randomBytes(4).toString('hex')}`;
    const at = new Date(now).toISOString();
    const stored: StoredFigure = { def: { id, ...checked.def }, state: 'proposed', proposedBy: by.name, proposedByKey: by.key, proposedAt: at };
    this.figures.set(id, stored);
    return this.shown(stored, by);
  }

  /** A second, different member of staff approves what waits: a proposal (then in use) or an ask to withdraw (then out of use). */
  approve(figureId: string, by: FigureStaff, now: number = Date.now()): FigureView {
    const s = this.stored(figureId);
    const at = new Date(now).toISOString();
    if (s.state === 'proposed') {
      if (s.proposedByKey === by.key) throw refused('FORBIDDEN', said('refuse.figures.secondPerson'));
      const next: StoredFigure = { ...s, state: 'approved', approvedBy: by.name, approvedAt: at };
      this.figures.set(figureId, next);
      return this.shown(next, by);
    }
    if (s.state === 'approved' && s.withdrawAsked) {
      if (s.withdrawAsked.byKey === by.key) throw refused('FORBIDDEN', said('refuse.figures.secondPerson'));
      const next: StoredFigure = { ...s, state: 'withdrawn', withdrawnBy: by.name, withdrawnAt: at };
      this.figures.set(figureId, next);
      return this.shown(next, by);
    }
    throw refused('INVALID_STATE', said('refuse.figures.nothingWaits'));
  }

  /** Anybody declines what waits — its asker included — with why: a proposal is never used; an ask to withdraw leaves it in use. */
  decline(figureId: string, reason: string | undefined, by: FigureStaff, now: number = Date.now()): FigureView {
    const s = this.stored(figureId);
    const why = text(reason, 500);
    if (s.state !== 'proposed' && !(s.state === 'approved' && s.withdrawAsked)) throw refused('INVALID_STATE', said('refuse.figures.nothingWaits'));
    if (why.length < 5) throw refused('REASON_REQUIRED', said('refuse.figures.reasonNeeded'), { field: 'reason' });
    const at = new Date(now).toISOString();
    const next: StoredFigure = s.state === 'proposed' ? { ...s, state: 'declined', declined: { by: by.name, at, reason: why } } : { ...s, withdrawAsked: undefined };
    this.figures.set(figureId, next);
    return this.shown(next, by);
  }

  /** A member of staff asks to take a figure in use out of use, with why: it waits for a second person. A built-in never. */
  withdraw(figureId: string, reason: string | undefined, by: FigureStaff, now: number = Date.now()): FigureView {
    if (BUILT_IN_IDS.has(figureId)) throw refused('FORBIDDEN', said('refuse.figures.builtInFixed'));
    const s = this.stored(figureId);
    if (s.state !== 'approved') throw refused('INVALID_STATE', said('refuse.figures.notInUse'));
    if (s.withdrawAsked) throw refused('INVALID_STATE', said('refuse.figures.alreadyAsked'));
    const why = text(reason, 500);
    if (why.length < 5) throw refused('REASON_REQUIRED', said('refuse.figures.reasonNeeded'), { field: 'reason' });
    const next: StoredFigure = { ...s, withdrawAsked: { by: by.name, byKey: by.key, at: new Date(now).toISOString(), reason: why } };
    this.figures.set(figureId, next);
    return this.shown(next, by);
  }

  /* --------------------------------------------------------------- helpers -- */

  /**
   * 2026-12-20 — THE TOWNS GIVEN THAT THE MAP DOES NOT KNOW, in the days still counted and the reader's countries, after the country's
   * merges: the likely second spellings. A town the map knows is never listed — it is already counted under the map's name.
   */
  private towns(scope: readonly string[] | null, now: number): { unknownTowns: UnknownTown[]; townsGiven: UnknownTown[] } {
    const within = scope ? new Set(scope.map((c) => c.toUpperCase())) : null;
    const merges = new Map<string, Array<{ from: string; to: string }>>();
    const towns = new Map<string, { country: string; town: string; places: Set<string> }>();
    for (const day of this.facts.between(this.facts.windowStart(now), '9999-12-31'))
      for (const r of day.rows) {
        if (!r.city || !r.place || (within && !within.has(r.country))) continue;
        if (!merges.has(r.country)) merges.set(r.country, townMergesOf(r.country));
        const town = townNamed(r.country, r.city, merges.get(r.country)!);
        const key = r.country + '|' + town.toLowerCase();
        const t = towns.get(key) ?? { country: r.country, town, places: new Set<string>() };
        t.places.add(r.place);
        towns.set(key, t);
      }
    const all = [...towns.values()].sort((a, b) => (a.country === b.country ? a.town.localeCompare(b.town) : a.country < b.country ? -1 : 1)).map((t) => ({ country: t.country, town: t.town, places: t.places.size }));
    // Marked right by the country's staff (round 3): known now, never listed again.
    const right = new Map<string, Set<string>>();
    const markedRight = (t: UnknownTown) => {
      if (!right.has(t.country)) right.set(t.country, new Set(townCorrectOf(t.country).map((c) => cityKey(c, t.country))));
      return right.get(t.country)!.has(cityKey(t.town, t.country));
    };
    return {
      unknownTowns: all.filter((t) => lookupPlace(t.town, [t.country])?.kind !== 'exact' && !markedRight(t)).slice(0, UNKNOWN_TOWNS_SHOWN),
      townsGiven: all.slice(0, TOWNS_GIVEN_SHOWN),
    };
  }

  /** A figure that can be answered: built-in, proposed or in use. */
  private usable(figureId: string): FigureDefinition {
    const built = BUILT_IN_FIGURES.find((f) => f.id === figureId);
    if (built) return built;
    const s = this.figures.get(figureId);
    if (!s || (s.state !== 'proposed' && s.state !== 'approved')) throw refused('NOT_FOUND', said('refuse.figures.noSuchFigure'));
    return s.def;
  }

  private stored(figureId: string): StoredFigure {
    if (BUILT_IN_IDS.has(figureId)) throw refused('FORBIDDEN', said('refuse.figures.builtInFixed'));
    const s = this.figures.get(figureId);
    if (!s) throw refused('NOT_FOUND', said('refuse.figures.noSuchFigure'));
    return s;
  }

  /** What the facts cannot give, kept as a wish: a proposal refused for it, or a question that asked for it (figure-ask.service.ts). */
  noteWish(name: string, wanted: string, by: FigureStaff, now: number): void {
    const at = new Date(now).toISOString();
    const id = `${at}-${randomBytes(3).toString('hex')}`;
    this.wishes.set(id, { id, at, by: by.name, name, wanted });
    const all = [...this.wishes.values()].sort((a, b) => (a.at < b.at ? 1 : -1));
    for (const old of all.slice(WISHES_KEPT)) this.wishes.delete(old.id);
  }

  private shown(s: StoredFigure, me?: FigureStaff): FigureView {
    const waitingKey = s.state === 'proposed' ? s.proposedByKey : s.withdrawAsked?.byKey;
    return {
      figure: s.def,
      state: s.state,
      builtIn: false,
      proposedBy: s.proposedBy,
      proposedAt: s.proposedAt,
      ...(s.approvedBy ? { approvedBy: s.approvedBy, approvedAt: s.approvedAt } : {}),
      ...(s.withdrawAsked ? { withdrawAsked: { by: s.withdrawAsked.by, at: s.withdrawAsked.at, reason: s.withdrawAsked.reason } } : {}),
      mine: Boolean(me && waitingKey && me.key === waitingKey),
    };
  }
}
