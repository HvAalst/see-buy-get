import { safeHref } from '../../shared/documents/markdown';
import { inEu } from '../../shared/eu';
import type { StepState } from './GuidedSteps';
import { textDiff } from './textDiff';

/**
 * 2027-01-01 — A TEXT EVERYBODY AGREES TO, PUBLISHED STEP BY STEP (the owner: "after the push continue with publishing terms", and of the check
 * in the steps for exchange rates: "serves as a guard. We keep that as a guide whenever applicable"). Whose turn it is at each step, and what
 * may be wrong with a text before anybody reads it. Pure, so that every trap found by walking it is a test here:
 *  - a text says 60 days and the system keeps to 90: nobody would know until somebody holds us to it;
 *  - the terms of one country pasted under another, naming the company of the first;
 *  - a place left open for the lawyer, "[name of the company]", published with the rest;
 *  - a text pasted from Word without its lists and its headings, or without a whole part;
 *  - a draft begun from version 3, sent after somebody else published version 4: what was new in 4 is gone without a word.
 */
export type DocumentKind = 'terms' | 'privacy' | 'cookies' | 'conduct';
/** 2026-12-11 — the clearing agents' code of conduct is written, proposed and published here like the others (part 6). */
export const KINDS: readonly DocumentKind[] = ['terms', 'privacy', 'cookies', 'conduct'];

export interface DocVersion {
  versionId: string;
  kind: DocumentKind;
  country?: string;
  number?: number;
  title: string;
  body: string;
  changeNote: string;
  askAgain: boolean;
  /** `announced` (2027-01-01): a second person approved it, everybody was told, and it starts on its day. */
  status: 'proposed' | 'announced' | 'published' | 'declined';
  basedOn?: string;
  writtenBy: string;
  writtenAt: string;
  decidedBy?: string;
  decidedAt?: string;
  reason?: string;
  publishedAt?: string;
  source?: 'seed';
  mine?: boolean;
  agreed?: number;
  /** Where the text comes from, or who checked it, as its writer said it; and where it can be read there. */
  from?: string;
  link?: string;
  /** How many days ahead everybody is told; and the day it starts, once it was announced. */
  noticeDays?: number;
  startsOn?: string;
  /** Put forward as the system's own text, word for word; `outdated`: a release changed that text since. */
  system?: string;
  outdated?: boolean;
}

/** One line: the general text of a document, or a country's own. A country's has nothing published until its first is. */
export interface DocEntry {
  key: string;
  kind: DocumentKind;
  country?: string;
  path: string;
  current?: DocVersion;
  pending?: DocVersion;
  /** The waiting version names a company of ours still in draft: the approval that switches it on publishes it. */
  heldFor?: { company: string; country: string };
  /**
   * The system's own text of a general document, where the version in force no longer reads as it (2026-12-08, W2): a
   * release changed it. Normalised as the server keeps a proposal; `since`, when this server first had it so. `reads` says
   * which text it is, and `news` is the note it carries: with both it can be published as it is (2026-12-28).
   */
  system?: { title: string; body: string; since?: string; reads?: string; news?: { changeNote: string; askAgain: boolean } };
  /** A version everybody was told of, that starts on its day. */
  next?: DocVersion;
  /** How many people a version of it is told to; how many agreed to any version; who of ours could publish it beside the reader. */
  people?: number;
  agreedEver?: number;
  seconds?: string[];
  versions: DocVersion[];
}

/** A company of ours, by every name a text may call it. */
export interface NamedCompany {
  country: string;
  names: string[];
}

/** A line's name: `terms`, or `terms@KE` for Kenya's own. */
export const textKey = (kind: DocumentKind, country?: string): string => (country ? `${kind}@${country}` : kind);
/** A country's line before anything was ever written on it: the steps write its first version. */
export const emptyEntry = (kind: DocumentKind, country: string): DocEntry => ({ key: textKey(kind, country), kind, country, path: `/${kind}/?country=${country}`, versions: [] });
export function kindAndCountry(key: string): { kind: DocumentKind; country?: string } | null {
  const [kind, country] = key.split('@');
  return (KINDS as readonly string[]).includes(kind) ? { kind: kind as DocumentKind, ...(country ? { country } : {}) } : null;
}

/* ------------------------------------------------------------------------------ what is being written -- */

/** How many days ahead everybody is told; 0: it starts the moment a second person publishes it. */
export const NOTICE = [0, 15, 30] as const;
export type Notice = (typeof NOTICE)[number];

/** A text somebody began, kept in this browser until it is sent: an afternoon's wording is never lost to a closed tab. */
export interface TextDraft {
  title: string;
  body: string;
  note: string;
  from: string;
  link: string;
  /** Does it ask something new of people? Undefined: not answered yet, and nothing is chosen for them. */
  asks?: boolean;
  notice?: Notice;
  /** The system's own text, word for word: which one. Its title, text and note are then the server's. */
  system?: string;
  /** The version in force it was begun from, to tell when another was published meanwhile. */
  basedOn?: string;
  /** What was found in it and looked at, as it then read: anything new has to be looked at again. */
  looked?: string;
}
export const draftText = (over: Partial<TextDraft> = {}): TextDraft => ({ title: '', body: '', note: '', from: '', link: '', ...over });

const DRAFT_KEY = (key: string) => `sbg-document-draft:${key}`;
export function readDraft(key: string): TextDraft | null {
  try {
    const raw = globalThis.localStorage?.getItem(DRAFT_KEY(key));
    if (!raw) return null;
    // One kept before the steps had its note under another name, and `askAgain` as a tick nobody had to answer.
    const was = JSON.parse(raw) as Partial<TextDraft> & { changeNote?: string };
    return draftText({ ...was, note: was.note ?? was.changeNote ?? '' });
  } catch {
    return null;
  }
}
export function keepDraft(key: string, draft: TextDraft | null): void {
  try {
    if (draft) globalThis.localStorage?.setItem(DRAFT_KEY(key), JSON.stringify(draft));
    else globalThis.localStorage?.removeItem(DRAFT_KEY(key));
  } catch {
    /* a private window keeps nothing: the steps still work */
  }
}

/** The draft as it would be sent: one of the system's text has the words the server has now. */
export function wordsOf(d: TextDraft, e: DocEntry): Pick<TextDraft, 'title' | 'body' | 'note' | 'asks'> {
  return d.system && e.system ? { title: e.system.title, body: e.system.body, note: e.system.news?.changeNote ?? '', asks: e.system.news?.askAgain ?? false } : d;
}
/** A release changed the system's text since it was chosen here, or it is published already: it is read once more. */
export const systemMoved = (d: TextDraft, e: DocEntry): boolean => Boolean(d.system && d.system !== e.system?.reads);
/** Another version was published since this was begun: what was new in it is not in here. */
export const overtaken = (d: TextDraft, e: DocEntry): boolean => Boolean(!d.system && d.basedOn && e.current && d.basedOn !== e.current.versionId);

/** A text that was given back after the version in force: gone on with, with its reason in sight. The system's own is simply chosen again. */
export function givenBack(e: DocEntry): DocVersion | undefined {
  const last = [...e.versions].filter((v) => v.status === 'declined').sort((a, b) => (b.decidedAt ?? '').localeCompare(a.decidedAt ?? ''))[0];
  return last && !last.system && (last.decidedAt ?? '') > (e.current?.publishedAt ?? '') ? last : undefined;
}

/* -------------------------------------------------------------------------- what may be wrong with it -- */

const WORD_NUMBERS: Record<string, string> = { two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12', fifteen: '15', twenty: '20', thirty: '30', sixty: '60', ninety: '90' };
const NUMBER = new RegExp(`\\d+(?:[.,]\\d+)*|\\b(?:${Object.keys(WORD_NUMBERS).join('|')})\\b`, 'gi');
/** The figures in a sentence, in order, a number in words as its figure. */
export const figuresIn = (text: string): string[] => (text.match(NUMBER) ?? []).map((n) => WORD_NUMBERS[n.toLowerCase()] ?? n);

/** The sentences of a text, without the marks of a list, a heading or bold. */
export function sentencesOf(body: string): string[] {
  return body
    .split('\n')
    .flatMap((line) =>
      line
        .replace(/^\s*(?:[-*•·▪‣◦●○–—]|\d+[.)]|#{1,3})\s+/, '')
        .replace(/\*\*/g, '')
        .split(/(?<=[.!?])\s+/),
    )
    .map((s) => s.trim())
    .filter(Boolean);
}

const bareWords = (s: string): Set<string> => new Set(s.toLowerCase().replace(NUMBER, ' ').split(/[^\p{L}]+/u).filter((w) => w.length > 1));
/** How much two sentences have in common besides their figures: 0 nothing, 1 the same words. */
function alike(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let both = 0;
  for (const w of a) if (b.has(w)) both += 1;
  return (2 * both) / (a.size + b.size);
}
/** As much in common as this, and it is the same sentence written anew. */
const SAME_SENTENCE = 0.6;

export interface FigurePair {
  was: string;
  is: string;
}
/** The sentences of `after` that say another figure than the same sentence in `before`; and those with a figure that `before` has nowhere. */
export function figureChanges(before: string, after: string): { other: FigurePair[]; fresh: string[] } {
  const was = sentencesOf(before);
  const is = sentencesOf(after);
  const [had, has] = [new Set(was), new Set(is)];
  const gone = was.filter((s) => !has.has(s)).map((s) => ({ s, words: bareWords(s) }));
  const other: FigurePair[] = [];
  const fresh: string[] = [];
  for (const s of new Set(is.filter((x) => !had.has(x)))) {
    const words = bareWords(s);
    let best = -1;
    let most = SAME_SENTENCE;
    gone.forEach((g, i) => {
      const much = alike(words, g.words);
      if (much >= most) {
        most = much;
        best = i;
      }
    });
    const figures = figuresIn(s);
    if (best < 0) {
      if (figures.length) fresh.push(s);
      continue;
    }
    const [twin] = gone.splice(best, 1);
    if (figuresIn(twin.s).join(' ') !== figures.join(' ')) other.push({ was: twin.s, is: s });
  }
  return { other, fresh };
}

/** A place left open: square or curly brackets that are no link, a row of lines or dots to write on, and the usual words. */
const OPEN_PLACE = /\[[^\]\n]*\](?!\()|\{[^}\n]*\}|<[^<>\n]{2,}>|_{3,}|\.{4,}|\b(?:TODO|TBD|TBC)\b|\b[xX]{2,}\b|lorem ipsum/g;
const ANY_LINK = /\[([^\]\n]+)\]\(([^)\n]*)\)/g;
/** What Word, a PDF or an email makes of a list: read here as plain text, all its lines in one paragraph. */
const LOST_BULLET = /^([ \t]*)(?:[•·▪‣◦●○–—]|o(?=\t))[ \t]+/gm;
const HEADING = /^\s*#{1,3}\s+(.*)$/;

/** The lines of a list that lost its marks, with them again. */
export const mendLists = (body: string): string => body.replace(LOST_BULLET, '$1- ');

/** The parts of a text by their headings, each with its lines. */
function partsOf(body: string): Array<{ name: string; lines: string[] }> {
  const parts: Array<{ name: string; lines: string[] }> = [];
  for (const line of body.split('\n')) {
    const h = HEADING.exec(line);
    if (h) parts.push({ name: h[1].trim(), lines: [] });
    else if (line.trim()) parts[parts.length - 1]?.lines.push(line.trim());
  }
  return parts;
}

export type Found =
  /** A place left open. Nobody can send it so: whoever reads it would read the brackets. */
  | { kind: 'open'; said: string[] }
  | { kind: 'link'; said: string[] }
  | { kind: 'lists'; n: number }
  | { kind: 'headings'; n: number }
  /** Another figure than the system's own text, which the system keeps to. */
  | { kind: 'figure'; pairs: FigurePair[] }
  /** Figures with nothing here to hold them against: they are held against where the text comes from. */
  | { kind: 'fresh'; said: string[] }
  | { kind: 'company'; name: string; country: string }
  | { kind: 'noCompany'; names: string[] }
  | { kind: 'parts'; names: string[] }
  | { kind: 'overtaken' };
/** Not a matter of looking: it is put right before it is sent. */
export const MUST_MEND: ReadonlySet<Found['kind']> = new Set(['open', 'link', 'lists']);

export function findIn(text: { title: string; body: string }, e: DocEntry, companies: NamedCompany[], isOvertaken = false): Found[] {
  const { body } = text;
  const whole = `${text.title}\n${body}`;
  const found: Found[] = [];
  const open = [...new Set(whole.match(OPEN_PLACE) ?? [])];
  if (open.length) found.push({ kind: 'open', said: open });
  const links = [...body.matchAll(ANY_LINK)].filter((m) => /\s/.test(m[2].trim()) || !safeHref(m[2])).map((m) => m[0]);
  if (links.length) found.push({ kind: 'link', said: [...new Set(links)] });
  const lists = body.match(LOST_BULLET)?.length ?? 0;
  if (lists) found.push({ kind: 'lists', n: lists });
  if (isOvertaken) found.push({ kind: 'overtaken' });

  const now = e.current?.body ?? '';
  const had = partsOf(now);
  const has = partsOf(body);
  if (had.length > 1 && !has.length && body.trim()) found.push({ kind: 'headings', n: had.length });
  else {
    const names = new Set(has.map((p) => p.name.toLowerCase()));
    const lines = new Set(body.split('\n').map((l) => l.trim()));
    // A heading that only changed its words still has its lines: a part is gone when hardly any of them are there.
    const gone = had.filter((p) => !names.has(p.name.toLowerCase()) && p.lines.filter((l) => lines.has(l)).length <= p.lines.length / 4);
    if (gone.length && body.trim()) found.push({ kind: 'parts', names: gone.map((p) => p.name) });
  }

  // The system's own text says what the system does. Where the version in force reads as it, that is the one to hold it against.
  const keepsTo = e.country ? '' : (e.system?.body ?? now);
  const { other, fresh } = figureChanges(keepsTo || now, body);
  if (other.length && keepsTo) found.push({ kind: 'figure', pairs: other });
  const held = keepsTo ? fresh : [...other.map((p) => p.is), ...fresh];
  if (held.length) found.push({ kind: 'fresh', said: held });

  const low = whole.toLowerCase();
  const ours = companies.filter((c) => c.country === e.country).flatMap((c) => c.names);
  const named = companies
    .filter((c) => c.country !== e.country)
    .map((c) => ({ country: c.country, name: [...c.names].sort((a, b) => b.length - a.length).find((n) => low.includes(n.toLowerCase()) && !ours.some((o) => o.toLowerCase().includes(n.toLowerCase()))) }));
  for (const c of named) if (c.name) found.push({ kind: 'company', name: c.name, country: c.country });
  if (e.country && e.kind === 'terms' && body.trim() && ours.length && !ours.some((n) => low.includes(n.toLowerCase()))) found.push({ kind: 'noCompany', names: [...new Set(ours)] });
  return found;
}

/** What was found, as one word to keep beside the draft: whoever looked at it looked at exactly this. */
export const foundKey = (found: Found[]): string => JSON.stringify(found);
export const mustMend = (found: Found[]): boolean => found.some((f) => MUST_MEND.has(f.kind));

/* ---------------------------------------------------------------------------------- what it asks of people -- */

/** How many words were put in or taken out, all lines together. */
export function wordsChanged(before: string, after: string): number {
  const count = (s: string) => s.split(/\s+/).filter(Boolean).length;
  return textDiff(before, after).reduce((n, l) => n + (l.kind === 'same' ? 0 : l.kind === 'changed' ? l.parts.reduce((m, p) => m + (p.kind === 'same' ? 0 : count(p.text)), 0) : count(l.text)), 0);
}
/** As few as this is a matter of wording: nobody is stopped for it without a second thought. */
const FEW_WORDS = 12;

/** The figures that change for people and are not in the note they read. */
export function unsaidFigures(before: string, after: string, note: string): FigurePair[] {
  const said = new Set(figuresIn(note));
  return figureChanges(before, after).other.filter((p) => {
    const was = new Set(figuresIn(p.was));
    return figuresIn(p.is).some((f) => !was.has(f) && !said.has(f));
  });
}

/** Texts somebody who sells to people through us works by: in the European Union a change of them is told 15 days ahead (question L127). */
export const toldAhead = (e: Pick<DocEntry, 'kind' | 'country'>): boolean => (e.kind === 'terms' || e.kind === 'conduct') && (!e.country || inEu(e.country));

/** What to think of once more at the choice, or nothing. Nothing stops anybody. */
export type Doubt = { kind: 'figures'; pairs: FigurePair[] } | { kind: 'few'; n: number } | { kind: 'early' };
export function doubtsOf(e: DocEntry, body: string, asks: boolean | undefined, notice: number | undefined, asItIs = false): Doubt[] {
  const out: Doubt[] = [];
  if (!e.current) return out;
  // The system's own text brings its answer with it, and nobody can give another here: only the day is theirs to choose.
  if (!asItIs) {
    const { other } = figureChanges(e.current.body, body);
    if (asks === false && other.length) out.push({ kind: 'figures', pairs: other });
    const n = wordsChanged(e.current.body, body);
    if (asks && !other.length && n <= FEW_WORDS) out.push({ kind: 'few', n });
  }
  if (asks && notice === 0 && toldAhead(e)) out.push({ kind: 'early' });
  return out;
}

const DAY_MS = 86_400_000;
/** The first day it can start if a second person says yes now: whole days, as the server counts them. */
export const startsOnAfter = (days: number, now: number = Date.now()): string => new Date(Math.ceil((now + days * DAY_MS) / DAY_MS) * DAY_MS).toISOString().slice(0, 10);

/* ---------------------------------------------------------------------------------------- where it stands -- */

export const TEXT_STEPS = ['look', 'text', 'say', 'ask', 'second', 'use'] as const;
export type TextStep = (typeof TEXT_STEPS)[number];

const LINK = /^https:\/\/[^\s/]+\.[^\s]+$/;
export const linkFits = (link: string): boolean => !link.trim() || LINK.test(link.trim());
const squeezed = (s: string): string => s.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
/** Nothing in it differs from the version in force. */
export const sameAsNow = (d: Pick<TextDraft, 'title' | 'body'>, e: DocEntry): boolean => Boolean(e.current && d.title.trim() === e.current.title.trim() && squeezed(d.body) === squeezed(e.current.body));

/** Is the text itself there: written, looked at where something was found, and said where it comes from? */
export function textReady(d: TextDraft, e: DocEntry, companies: NamedCompany[]): boolean {
  if (systemMoved(d, e)) return false;
  const words = wordsOf(d, e);
  if (!words.title.trim() || !words.body.trim() || sameAsNow(words, e)) return false;
  const found = findIn(words, e, companies, overtaken(d, e));
  if (mustMend(found) || (found.length > 0 && d.looked !== foundKey(found))) return false;
  return Boolean(d.system) || (d.from.trim().length >= 2 && linkFits(d.link));
}
/** A note of a word or two says nothing to whoever reads it in their bell. */
export const noteReady = (d: TextDraft, e: DocEntry): boolean => wordsOf(d, e).note.trim().length >= 10;
export const askReady = (d: TextDraft, e: DocEntry): boolean => (Boolean(d.system) || !e.current || d.asks !== undefined) && d.notice !== undefined;

export function textSteps(e: DocEntry, d: TextDraft | null, companies: NamedCompany[]): Array<{ key: TextStep; state: StepState }> {
  const row = (...states: StepState[]) => TEXT_STEPS.map((key, i) => ({ key, state: states[i] }));
  if (e.pending) return row('done', 'done', 'done', 'done', e.pending.mine || e.heldFor ? 'waits' : 'now', 'todo');
  if (e.next) return row('done', 'done', 'done', 'done', 'done', 'waits');
  if (d) {
    if (!textReady(d, e, companies)) return row('done', 'now', 'todo', 'todo', 'todo', 'todo');
    return noteReady(d, e) ? row('done', 'done', 'done', 'now', 'todo', 'todo') : row('done', 'done', 'now', 'todo', 'todo', 'todo');
  }
  // In force, and the system's own text reads the same: nothing has to be done, and the steps say so.
  return e.system || !e.current ? row('now', 'todo', 'todo', 'todo', 'todo', 'todo') : row('done', 'skip', 'skip', 'skip', 'skip', 'done');
}

export function textStepToOpen(e: DocEntry, d: TextDraft | null, companies: NamedCompany[]): TextStep {
  if (e.pending) return 'second';
  if (e.next) return 'use';
  if (!d) return 'look';
  return !textReady(d, e, companies) ? 'text' : noteReady(d, e) ? 'ask' : 'say';
}
