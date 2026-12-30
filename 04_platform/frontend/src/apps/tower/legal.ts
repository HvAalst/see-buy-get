import type { components } from '../../lib/sbg';
import { countryNameIn } from '../../shared/documents/documents';
import type { MessageKey, Translate } from '../../shared/i18n';
import type { CtagTone } from '../../shared/ui/ctag';
import { stampDay } from './stamp';

/*
 * 2026-12-30 — THE LEGAL QUESTIONS, RUN FROM THE CONSOLE (the owner: "Legal should be run from within the console and staff grants access to
 * the information, to view / to give comments / to collaborate. Access is by sharing an invitation link with legal advisors for specific
 * questions"; backend legal.types.ts says how it goes). What the screen says and lists, kept apart from it so it can be tested.
 */
export type LegalBoard = components['schemas']['LegalBoardView'];
export type LegalRow = components['schemas']['LegalQuestionRow'];
export type LegalQuestion = components['schemas']['LegalQuestionView'];
export type LegalEntry = components['schemas']['LegalEntryView'];
export type LegalAdviser = components['schemas']['LegalAdviserView'];
export type LegalChange = components['schemas']['LegalChangeView'];
export type LegalLevel = LegalAdviser['level'];
export type LegalState = LegalRow['state'];
export type LegalWhen = LegalRow['when'];
export type LegalMark = LegalQuestion['mark'];

export const LEGAL_LEVELS: readonly LegalLevel[] = ['view', 'comment', 'collaborate'];
export const LEGAL_DAYS = [14, 30, 90, 180] as const;
export type LegalDays = (typeof LEGAL_DAYS)[number];
export const LEGAL_WHENS: readonly LegalWhen[] = ['before-test', 'before-country', 'later'];
export const LEGAL_MARKS: readonly LegalMark[] = ['asked', 'watch', 'dropped'];
/** Every country, and the European Union, as a question or an answer says them. */
export const EVERY_NATION = 'all';
export const UNION = 'EU';

export const STATE_TONE: Record<LegalState, CtagTone> = { open: 'warn', partly: 'info', answered: 'ok', watch: 'info', dropped: 'quiet' };
export const LEVEL_WORDS: Record<LegalLevel, MessageKey> = { view: 'tower.legal.level.view', comment: 'tower.legal.level.comment', collaborate: 'tower.legal.level.collaborate' };
export const LEVEL_HINTS: Record<LegalLevel, MessageKey> = { view: 'tower.legal.level.viewHint', comment: 'tower.legal.level.commentHint', collaborate: 'tower.legal.level.collaborateHint' };

/** What the list shows: what an adviser wrote first, then what still needs an answer. */
export const LEGAL_SHOWS = ['waiting', 'todo', 'answered', 'watch', 'dropped'] as const;
export type LegalShow = (typeof LEGAL_SHOWS)[number];

const IN_SHOW: Record<LegalShow, (q: LegalRow) => boolean> = {
  waiting: (q) => q.waiting > 0,
  todo: (q) => q.state === 'open' || q.state === 'partly',
  answered: (q) => q.state === 'answered',
  watch: (q) => q.state === 'watch',
  dropped: (q) => q.state === 'dropped',
};
export const shownIn = (rows: readonly LegalRow[], show: LegalShow): LegalRow[] => rows.filter(IN_SHOW[show]);

/** The lists there is something in, with how many; what needs an answer always, so that "none left" can be read. */
export function showsOf(rows: readonly LegalRow[]): Array<{ show: LegalShow; n: number }> {
  return LEGAL_SHOWS.map((show) => ({ show, n: shownIn(rows, show).length })).filter((s) => s.n > 0 || s.show === 'todo');
}

/** A country, every country, or the Union, in the reader's language. */
export function nationSaid(code: string, locale: string, t: Translate): string {
  return code === EVERY_NATION ? t('tower.legal.everyCountry') : countryNameIn(code, locale);
}
export const nationsSaid = (codes: readonly string[], locale: string, t: Translate): string => codes.map((c) => nationSaid(c, locale, t)).join(', ');

/** For a list: the first three, and how many more. */
export function nationsShort(codes: readonly string[], locale: string, t: Translate): string {
  if (codes.includes(EVERY_NATION)) return t('tower.legal.everyCountry');
  return codes.length <= 4 ? nationsSaid(codes, locale, t) : t('tower.legal.andMore', { countries: nationsSaid(codes.slice(0, 3), locale, t), n: codes.length - 3 });
}

/** Ticked or unticked, where every country stands for all of them: the two are never ticked together. */
export function tickNation(chosen: readonly string[], code: string, on: boolean): string[] {
  if (!on) return chosen.filter((c) => c !== code);
  return code === EVERY_NATION ? [EVERY_NATION] : [...chosen.filter((c) => c !== EVERY_NATION && c !== code), code];
}

/** The first words of a question, for a list: whole words, and a sign that there is more. */
export function firstWords(text: string, most = 180): string {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= most) return line;
  const cut = line.slice(0, most);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), most - 30))}…`;
}

export const adviserSaid = (a: Pick<LegalAdviser, 'name' | 'firm'>): string => (a.firm ? `${a.name}, ${a.firm}` : a.name);

/** What the link does today. */
export function linkLine(a: Pick<LegalAdviser, 'state' | 'until'>, t: Translate): string {
  return a.state === 'withdrawn' ? t('tower.legal.v.withdrawn') : t(a.state === 'open' ? 'tower.legal.v.open' : 'tower.legal.v.ended', { day: stampDay(a.until) });
}
export const LINK_TONE: Record<LegalAdviser['state'], CtagTone> = { open: 'ok', ended: 'quiet', withdrawn: 'quiet' };

/** One change to a link, in words. */
export function changeSaid(c: LegalChange, t: Translate): string {
  const now = c.act === 'level' && c.now ? t(LEVEL_WORDS[c.now as LegalLevel] ?? 'tower.legal.level.view') : c.act === 'until' && c.now ? stampDay(c.now) : (c.now ?? '');
  return t(`tower.legal.h.${c.act}`, { by: c.by ?? '', now });
}

/** The answers that stand, and those taken back. */
export const answersOf = (q: LegalQuestion): LegalEntry[] => q.entries.filter((e) => e.kind === 'answer' && !e.backAt);
export const pastAnswersOf = (q: LegalQuestion): LegalEntry[] => q.entries.filter((e) => e.kind === 'answer' && e.backAt);
export const notesOf = (q: LegalQuestion): LegalEntry[] => q.entries.filter((e) => e.kind === 'note');
/** What was said with one adviser: their remarks and proposals, and what we wrote back. */
export const threadOf = (q: LegalQuestion, adviserId: string): LegalEntry[] => q.entries.filter((e) => e.adviserId === adviserId && (e.kind === 'message' || e.kind === 'proposal'));
/** A remark nobody of ours has read. A proposal is decided on instead. */
export const unread = (e: LegalEntry): boolean => e.side === 'adviser' && e.kind === 'message' && !e.done;
export const undecided = (e: LegalEntry): boolean => e.kind === 'proposal' && !e.done;

/** The advisers whose words stand with a question: those who have it, and those who wrote about it when they had. */
export function advisersOf(q: LegalQuestion, advisers: readonly LegalAdviser[]): LegalAdviser[] {
  const wrote = new Set(q.entries.map((e) => e.adviserId).filter(Boolean));
  return advisers.filter((a) => a.questionIds.includes(q.id) || wrote.has(a.adviserId));
}
/** We can write to them about it: they have it, and the link works. */
export const reachable = (a: LegalAdviser, q: Pick<LegalRow, 'id'>): boolean => a.state === 'open' && a.questionIds.includes(q.id);
