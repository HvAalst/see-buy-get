import { Injectable } from '@nestjs/common';
import { AgreementService, type AgreedNumbers } from '../../foundation/documents/agreement.service';
import { DocumentsService } from '../../foundation/documents/documents.service';
import { EntityService } from '../../foundation/entity/entity.service';
import type { ConductStanding } from './import.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/** The one document a clearing agent agrees to as a company. */
const CONDUCT = ['conduct'] as const;

/**
 * 2026-12-11 — THE CODE OF CONDUCT A CLEARING AGENT AGREES TO (the clearing-agent plan, part 6; the owner: "build 1 to 7 as
 * recommended").
 *
 * The code is a document line like the terms of use: written by one member of staff, published by a different one, every
 * version kept, a country's own text read together with the general one (in East Africa it names FEAFFA's code). What is
 * new is WHO agrees: the agent's company, under `company:<entityId>`, by whoever of its people publishes what it clears —
 * their name kept with it. It is asked at that door, before anything is written, and asked again when a version since asks
 * everybody to agree again or the agent's country publishes a text of its own.
 *
 * What it changes: where traders look for an agent (the public directory and finder), an agent is listed only while it
 * agreed to the code in force for its country — as only one whose licence was checked is (D4). Files already open stay
 * open, and an agent's record is never touched by it: the code is what it said it keeps, not a mark we award.
 */
@Injectable()
export class ClearingConductService {
  constructor(
    private readonly documents: DocumentsService,
    private readonly agreements: AgreementService,
    private readonly entities: EntityService,
  ) {}

  /** Where a company stands: the code's lines for its country, whether it must agree (again), and its last agreement. */
  standing(entityId: string): ConductStanding {
    const country = this.countryOf(entityId);
    const set = this.documents.agreementSet(country, CONDUCT);
    const subjects = [subjectOf(entityId)];
    const last = this.agreements.latest(subjects);
    return {
      documents: set,
      needed: this.agreements.needed(subjects, set),
      ...(last ? { agreedAt: last.at, agreed: this.agreements.agreed(subjects), ...(last.by ? { agreedBy: last.by } : {}) } : {}),
    };
  }

  /** Listed where traders look: it agreed to the code in force for its country. */
  kept(entityId: string): boolean {
    try {
      return !this.standing(entityId).needed;
    } catch {
      // No code published at all (a server before its first start): nothing to have agreed to, nobody held back by it.
      return true;
    }
  }

  /**
   * 2026-12-12 (part 6's W1) — THE DAY IT AGREED, said where traders look (the finder, the directory): a fact with its day and
   * nothing more — no badge. Only while what it agreed is the version in force; nothing where no code is published.
   */
  agreedOn(entityId: string): string | undefined {
    try {
      const s = this.standing(entityId);
      return !s.needed && s.agreedAt ? s.agreedAt : undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * 2026-12-12 (part 6's W2) — A NEW APPOINTMENT NEEDS THE CODE AGREED, as it needs a checked licence: being left out of the
   * finder was not enough, because a trader who knows an agent appoints it by name. Files under way go on (the fleet-stop
   * pattern); only this, a new appointment, is refused — before anything is written.
   */
  assertKept(entityId: string): void {
    if (this.kept(entityId)) return;
    const name = this.entities.find(entityId)?.name ?? entityId;
    throw refused('INVALID_STATE', said('refuse.conduct.notAgreed', { agent: name }), { field: 'agentEntityId' });
  }

  /**
   * AT THE DOOR THAT PUBLISHES WHAT IT CLEARS — refused before anything is written where the company must agree and did not
   * send the versions shown. Returns what to keep once the offer is written; nothing where nothing is asked.
   */
  requireFor(entityId: string, input: { versions?: Record<string, number> } | undefined): AgreedNumbers | undefined {
    if (!this.standing(entityId).needed) return undefined;
    return this.agreements.require(input, this.countryOf(entityId), CONDUCT, 'conduct');
  }

  /** Keep it against the company, with who agreed for it. `numbers` came through `requireFor`. */
  record(entityId: string, numbers: AgreedNumbers, by: string, now = Date.now()): void {
    this.agreements.record(subjectOf(entityId), numbers, 'app:business', this.countryOf(entityId), now, by);
  }

  private countryOf(entityId: string): string | undefined {
    return this.entities.find(entityId)?.jurisdiction;
  }
}

function subjectOf(entityId: string): string {
  return `company:${entityId}`;
}
