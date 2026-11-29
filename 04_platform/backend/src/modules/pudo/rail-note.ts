import { GlosError } from '../../foundation/http/glos-error';
import { checkRailNote, RAIL_PARTICULARS, RAILWAYS, railwayOf } from '../../foundation/carriage-law/rail';
import { normaliseContainerNo, parseContainerNo } from './container-box';
import type { HeldRailNote, RailNoteDto, RailNoteMatch, RailNoteView, RailwayRow } from './rail-note.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * HOLDING A RAILWAY'S NOTE, and reading it back with its check (the user, 2026-10-28: "for now we hold the note but we
 * should be able to see whether it is valid" — and "reduce mistakes and delays … where road and rail comes together").
 * Shared by an export and an import: whichever the box travels on, the note is the railway's, held the same way.
 */
export function railwayRows(): RailwayRow[] {
  return RAILWAYS.map((r) => ({ key: r.key, name: r.name, countries: r.countries, conditions: r.conditions, particularsChecked: Boolean(r.particulars) }));
}

/** What its holder gives, made a held note — or refused, before anything is written. */
export function holdRailNote(dto: RailNoteDto, ctx: { document?: { documentId: string; title: string }; by: string; byEntityId: string; now: number }): HeldRailNote {
  const known = railwayOf(dto.railway);
  if (!known && dto.railway !== 'other') throw refused('NOT_FOUND', said('refuse.railNote.noSuchRailwayPickOne'), { field: 'railway' });
  const railwayName = known?.name ?? dto.railwayName?.trim();
  if (!railwayName) throw refused('FIELD_REQUIRED', said('refuse.railNote.giveTheRailwaySName'), { field: 'railwayName' });
  const station = (s: { name: string; country: string }, which: string) => {
    const name = s?.name?.trim();
    if (!name) throw refused('FIELD_REQUIRED', said(which === 'it left from' ? 'refuse.railNote.nameTheStationFrom' : 'refuse.railNote.nameTheStationTo'), { field: which === 'it left from' ? 'from' : 'to' });
    return { name: name.slice(0, 80), country: s.country.trim().toUpperCase() };
  };
  const from = station(dto.from, 'it left from');
  const to = station(dto.to, 'it goes to');
  if (dto.madeOutOn > new Date(ctx.now).toISOString().slice(0, 10)) throw refused('VALIDATION_FAILED', said('refuse.railNote.aNoteIsMadeOut'), { field: 'madeOutOn' });
  const number = dto.noteNumber?.trim();
  const reference = dto.electronic?.reference?.trim();
  // Something nobody can find again is not held: the copy, its number, or its reference in the railway's system.
  if (!ctx.document && !number && !reference) throw refused('FIELD_REQUIRED', said('refuse.railNote.attachTheRailwaySNote'), { field: 'noteNumber' });
  const seals = (dto.seals ?? []).map((s) => s.trim()).filter(Boolean);
  const containerNo = dto.containerNo?.trim() ? normaliseContainerNo(dto.containerNo) : undefined;
  const grossMassKg = dto.grossMassKg != null && dto.grossMassKg > 0 ? dto.grossMassKg : undefined;
  return {
    railway: known ? known.key : 'other',
    railwayName: railwayName.slice(0, 80),
    from,
    to,
    ...(number ? { noteNumber: number.slice(0, 60) } : {}),
    madeOutOn: dto.madeOutOn,
    load: dto.load,
    ...(dto.dangerous ? { dangerous: true } : {}),
    printed: RAIL_PARTICULARS.filter((p) => dto.printed.includes(p)),
    ...(dto.electronic ? { electronic: { ...(reference ? { reference: reference.slice(0, 80) } : {}), ...(dto.electronic.printoutLine !== undefined ? { printoutLine: dto.electronic.printoutLine } : {}) } } : {}),
    ...(ctx.document ? { documentId: ctx.document.documentId, documentTitle: ctx.document.title } : {}),
    // As printed — never corrected to ours: a difference is exactly what the holder needs to see.
    ...(containerNo ? { containerNo } : {}),
    ...(seals.length ? { seals } : {}),
    ...(grossMassKg ? { grossMassKg } : {}),
    recordedAt: new Date(ctx.now).toISOString(),
    recordedBy: ctx.by,
    recordedByEntityId: ctx.byEntityId,
  };
}

/**
 * A held note with its check, and what it says of the box against our own record of it — the box's number and its seals,
 * where road and rail meet. Derived on read: the law it is checked against is the catalogue's, with the day it was read.
 */
export function railNoteView(n: HeldRailNote, ours: { containerNo?: string; seals?: string[]; grossMassKg?: number }, replaced: number): RailNoteView {
  const check = checkRailNote({
    from: n.from.country,
    to: n.to.country,
    madeOutOn: n.madeOutOn,
    ...(n.railway !== 'other' ? { railway: n.railway } : {}),
    load: n.load,
    ...(n.dangerous ? { dangerous: true } : {}),
    printed: n.printed,
    ...(n.electronic ? { electronic: n.electronic } : {}),
  });
  const matches: RailNoteMatch[] = [];
  if (n.containerNo) {
    const p = parseContainerNo(n.containerNo);
    if (!p.ok) matches.push({ field: 'containerNo', printed: n.containerNo, ...(ours.containerNo ? { ours: ours.containerNo } : {}), agrees: false, why: p.why! });
    else if (ours.containerNo) matches.push({ field: 'containerNo', printed: p.containerNo, ours: ours.containerNo, agrees: p.containerNo === ours.containerNo });
  }
  if (n.seals?.length && ours.seals?.length) {
    const norm = (s: string) => s.replace(/\s+/g, '').toUpperCase();
    const printed = new Set(n.seals.map(norm));
    const own = new Set(ours.seals.map(norm));
    matches.push({ field: 'seals', printed: n.seals.join(', '), ours: ours.seals.join(', '), agrees: printed.size === own.size && [...printed].every((s) => own.has(s)) });
  }
  // The goods' weight against the packing list's, within a percent — as the forwarder's bill is held (the gaps check).
  if (n.grossMassKg != null && ours.grossMassKg != null) {
    const tolerance = Math.max(10, ours.grossMassKg * 0.01);
    matches.push({ field: 'grossMass', printed: `${n.grossMassKg} kg`, ours: `${ours.grossMassKg} kg`, agrees: Math.abs(n.grossMassKg - ours.grossMassKg) <= tolerance });
  }
  return { ...n, check, matches, replaced };
}
