import type { ClearingConductService } from './clearing-conduct.service';
import type { ClearingLicenceService } from './clearing-licence.service';
import { clearancePlace, type ClearancePlace, type ClearancePlaceActivity } from './clearance-places';
import type { DirectoryService } from './directory.service';
import type { ImportService } from './import.service';

/**
 * 2026-12-28 — WHO A STRANGER MAY FIND AS A CLEARING AGENT, in one place: the finder's list, the count beside a place on its map, and
 * who hears of a clearing job all ask this. A rule kept in one of them only is a rule somebody gets around by the other door.
 *
 *  · it did not take itself off the directory;
 *  · where its country enforces a licence, two of our staff checked it and it runs (2026-12-11, D4);
 *  · it agreed to the code of conduct in force for its country (2026-12-11, part 6).
 */
export interface FinderParts {
  imports: Pick<ImportService, 'findAgents' | 'placesOfAgent'>;
  directory?: Pick<DirectoryService, 'tookItselfOff'>;
  licences?: Pick<ClearingLicenceService, 'listedPublicly'>;
  conduct?: Pick<ClearingConductService, 'kept'>;
}

export interface FinderAsk {
  specialism?: string;
  place?: string;
  placeId?: string;
  country?: string;
}

export type FoundAgent = ReturnType<ImportService['findAgents']>[number];

export function publicAgents(parts: FinderParts, ask: FinderAsk = {}): FoundAgent[] {
  return parts.imports
    .findAgents(ask)
    .filter((r) => !parts.directory?.tookItselfOff(r.entityId))
    .filter((r) => !parts.licences || parts.licences.listedPublicly(r.entityId, r.country))
    .filter((r) => !parts.conduct || parts.conduct.kept(r.entityId));
}

/**
 * WHAT IS FOUND, AND WHERE NOBODY IS: who works elsewhere in the same country. A trader who asks for Lunga Lunga and reads "nobody" has
 * nobody to ring; the agent at Mombasa may well go there, and says so on the telephone. Only for a place we know the country of — a
 * picked one, or words with a country chosen beside them — and never mixed into the list of those who do name the place.
 */
export function findersAnswer(parts: FinderParts, ask: FinderAsk): { rows: FoundAgent[]; place?: ClearancePlace; elsewhere?: FoundAgent[] } {
  const place = clearancePlace(ask.placeId);
  const rows = publicAgents(parts, ask);
  if (rows.length || !(place || ask.place?.trim())) return { rows, ...(place ? { place } : {}) };
  const near = place ? new Set(place.countries) : ask.country?.trim() ? new Set([ask.country.trim().toUpperCase()]) : undefined;
  if (!near) return { rows };
  const elsewhere = publicAgents(parts, { specialism: ask.specialism, country: ask.country }).filter(
    (a) => (a.country && near.has(a.country.toUpperCase())) || [...parts.imports.placesOfAgent(a.entityId)].some((id) => clearancePlace(id)!.countries.some((c) => near.has(c))),
  );
  return { rows, ...(place ? { place } : {}), ...(elsewhere.length ? { elsewhere } : {}) };
}

/** Every known place where an agent works who may be found there, or where clearing work is open (clearing-job.service.ts), and how many. */
export function placesWithAgents(parts: FinderParts, jobs: ReadonlyMap<string, number> = new Map()): ClearancePlaceActivity[] {
  const counted = new Map<string, number>();
  for (const a of publicAgents(parts)) for (const id of parts.imports.placesOfAgent(a.entityId)) counted.set(id, (counted.get(id) ?? 0) + 1);
  return [...new Set([...counted.keys(), ...jobs.keys()])].map((placeId) => ({ placeId, agents: counted.get(placeId) ?? 0, jobs: jobs.get(placeId) ?? 0 })).sort((a, b) => a.placeId.localeCompare(b.placeId));
}
