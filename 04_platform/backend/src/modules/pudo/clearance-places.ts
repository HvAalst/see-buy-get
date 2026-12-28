import { ApiProperty } from '@nestjs/swagger';
import { CLEARANCE_PLACE_LINES } from './clearance-places.data';
import { normalizePlace } from './geo-gazetteer';
import type { GeoPoint } from './pudo.types';

/**
 * 2026-12-28 — THE PLACES WHERE GOODS ARE CLEARED, picked on a map (the owner: "Find a clearing agent … should … open a map with a
 * search and a picker"). Until now the place was words somebody typed, on both sides: the trader's "Mombasa port" had to hold the
 * agent's "Mombasa". A place picked has a number of its own, so both mean the same one.
 *
 * The list itself is data (clearance-places.data.ts, which names its sources). It says where a port, an airport, a border post or an
 * inland customs station is — never that an office is open, nor that anybody there clears a given kind of goods. A place not on it is
 * still written in words and matched as words, as before.
 */
export const CLEARANCE_PLACE_KINDS = ['port', 'airport', 'border', 'inland'] as const;
export type ClearancePlaceKind = (typeof CLEARANCE_PLACE_KINDS)[number];

const KIND_OF: Record<string, ClearancePlaceKind> = { P: 'port', A: 'airport', B: 'border', I: 'inland' };

/** One place, as the finder answers it. */
export class ClearancePlace {
  @ApiProperty() placeId: string;
  @ApiProperty({ enum: CLEARANCE_PLACE_KINDS }) kind: ClearancePlaceKind;
  @ApiProperty() name: string;
  /** Its country — both countries of a border post. */
  @ApiProperty({ type: [String] }) countries: string[];
  @ApiProperty() lat: number;
  @ApiProperty() lng: number;
}

/** How many clearing agents say they work at one place, or were seen working there; and how much clearing work is open there to take. */
export class ClearancePlaceActivity {
  @ApiProperty() placeId: string;
  @ApiProperty() agents: number;
  @ApiProperty() jobs: number;
}

/**
 * THE WHOLE LIST, once, for the map to search and draw by itself: about 50 KB as it travels, kept a day by the phone. One line each,
 * `kind|country[,country]|name|latitude|longitude[|other names by ;]` — see clearance-places.data.ts.
 */
export class ClearancePlaceList {
  @ApiProperty({ type: [String] }) lines: string[];
}

export class ClearancePlaceActivityList {
  @ApiProperty({ type: [ClearancePlaceActivity] }) items: ClearancePlaceActivity[];
}

/** Letters without their marks, lower case: "Durrës" and "Durres" are one place. */
export function foldPlace(s: string): string {
  return normalizePlace(s.normalize('NFD').replace(/\p{M}/gu, ''));
}

/** A place's own number: its kind, its country or countries and its name. The apps make the same one from the same line (shared/clearancePlaces.ts). */
export function placeIdOf(kind: ClearancePlaceKind, countries: readonly string[], name: string): string {
  return `${kind}-${countries.join('-').toLowerCase()}-${foldPlace(name).replace(/ /g, '-')}`;
}

export const CLEARANCE_LINES: string[] = CLEARANCE_PLACE_LINES.split('\n').filter((l) => /^[PABI]\|/.test(l));

interface Known extends ClearancePlace {
  /** Every name it goes by, folded. */
  names: string[];
}

const PLACES = new Map<string, Known>();
for (const line of CLEARANCE_LINES) {
  const [k, where, name, lat, lng, also] = line.split('|');
  const kind = KIND_OF[k];
  const countries = where.split(',');
  const placeId = placeIdOf(kind, countries, name);
  PLACES.set(placeId, { placeId, kind, name, countries, lat: Number(lat), lng: Number(lng), names: [name, ...(also ? also.split(';') : [])].map(foldPlace) });
}

const shown = ({ names: _names, ...place }: Known): ClearancePlace => place;

export function clearancePlace(placeId: string | undefined): ClearancePlace | undefined {
  const p = placeId ? PLACES.get(placeId) : undefined;
  return p && shown(p);
}

export const clearancePlaces = (): ClearancePlace[] => [...PLACES.values()].map(shown);

export const placePoint = (p: ClearancePlace): GeoPoint => ({ lat: p.lat, lng: p.lng });

/** Words that say what kind of place it is and not which one: alone they name no place. */
const GENERIC = new Set(['port', 'airport', 'international', 'border', 'post', 'inland', 'container', 'depot', 'dry', 'station', 'customs', 'icd', 'sea', 'air', 'lake', 'terminal', 'the', 'of', 'and', 'at', 'all', 'any']);

const holds = (words: string, name: string) => ` ${words} `.includes(` ${name} `);

/**
 * WHETHER SOMEBODY'S OWN WORDS MEAN THIS PLACE: "Mombasa", "Port of Mombasa", "MBA". By whole words and never by a piece of one, so
 * that "Lamu" is not found in "Lamutown"; and a word every port has ("airport") names none.
 */
export function wordsMean(said: string, placeId: string): boolean {
  const place = PLACES.get(placeId);
  return place ? means(foldPlace(said), place) : false;
}

function means(words: string, place: Known): boolean {
  const telling = words.split(' ').filter((w) => !GENERIC.has(w));
  if (telling.join('').length < 3) return false;
  const core = telling.join(' ');
  // A name of three letters is an airport's code ("SEA", "MBA"): said on its own it is meant, inside a sentence it may be a word.
  return place.names.some((n) => n === words || n === core || (n.length >= 4 && holds(words, n)) || (core.length >= 4 && holds(n, core)));
}

/** Every place somebody's words mean. Kept, as the same few words come back at each count. */
const meant = new Map<string, string[]>();
export function placesMeant(said: string): string[] {
  const words = foldPlace(said);
  const had = meant.get(words);
  if (had) return had;
  const found = [...PLACES.values()].filter((p) => means(words, p)).map((p) => p.placeId);
  if (meant.size > 2000) meant.clear();
  meant.set(words, found);
  return found;
}

/** What an agent says it works at: the places it picked, and the words it wrote for one that is not on the list. */
export interface PlacesSaid {
  places?: string[];
  placeIds?: string[];
}

/** The words an agent wrote itself: a picked place's name is the picked place and is not read as words again. */
function ownWords(offer: PlacesSaid): string[] {
  const picked = new Set((offer.placeIds ?? []).map((id) => PLACES.get(id)?.name).filter(Boolean));
  return (offer.places ?? []).filter((w) => !picked.has(w));
}

/** Every known place somebody works at, by what it says and by where it was seen working. */
export function worksAt(offer: PlacesSaid | undefined, seen: readonly string[] = []): Set<string> {
  const out = new Set((offer?.placeIds ?? []).filter((id) => PLACES.has(id)));
  for (const words of [...ownWords(offer ?? {}), ...seen]) for (const id of placesMeant(words)) out.add(id);
  return out;
}

/** What an agent's offer keeps of its places: those picked, by number, and every place's name — picked first, then its own words. */
export function placesKept(input: PlacesSaid, max = 20): { places: string[]; placeIds?: string[] } {
  const placeIds = [...new Set(input.placeIds ?? [])].filter((id) => PLACES.has(id)).slice(0, max);
  const names = placeIds.map((id) => PLACES.get(id)!.name);
  const own = (input.places ?? []).map((p) => p.trim()).filter(Boolean);
  return { places: [...new Set([...names, ...own])].slice(0, max), ...(placeIds.length ? { placeIds } : {}) };
}
