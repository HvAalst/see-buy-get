import { Injectable, Logger, Optional } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { PresenceService } from '../../foundation/presence/presence.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { standsOn, withoutPeople, type AskReply } from './ask-check';
import { AskModel, pagesThatFit } from './ask-model';
import { askBook, askedIn, AskIndex, fold, wordsOfText, type AskBook, type AskLang, type AskPage, type AskSay } from './ask-pages';
import type { AskAiView, AskOutcome, AskPageLink, AskQuestionList, AskQuestionView, AskSettled, AskView, AskWhy } from './ask.types';
import { aiAnswersOn } from './country-checklist';
import { DirectoryService } from './directory.service';
import type { DirectoryEntry } from './directory.types';
import { refused } from './notice-words/refuse';
import { countryName, said, showIn } from './notice-words/say';
import { TrainingService } from './training.service';
import type { TrainingAudience } from './training.types';

/** A question our pages did not answer is deleted this long after it was last asked. */
export const ASK_KEPT_DAYS = 180;
/** Kept at most: past it, the one asked longest ago goes first. */
const KEPT_MOST = 2000;
const WORDS_MOST = 300;
/**
 * How much of a question a page must cover before "these pages come closest" is all that is said, where no AI reads them. Under it the
 * question is one our pages do not answer, and is kept: at half, a word that only looks like one of ours carried it ("plane" and "plan").
 */
const COVERS_ENOUGH = 0.6;
/** The lessons, the directory and the countries are read again this often. */
const LIVE_MS = 5 * 60_000;
const ANSWER_MS = 6 * 3_600_000;
const ANSWERS_MOST = 500;
const ASKED_MS = 3_600_000;
const ASKED_MOST = 5000;
/** Put to the AI in a day where the server sets no other number, and at one moment. */
const DAILY = 500;
const AT_ONCE = 4;
/** Whoever asked waits no longer than this for the AI, whichever models are asked and however often: then they are shown the closest pages. */
const WAIT_MS = 40_000;
const FIRMS_A_PAGE = 30;
const DAY_MS = 86_400_000;

const LANGUAGE: Record<AskLang, string> = { en: 'English', nl: 'Dutch', sw: 'Swahili', am: 'Amharic', bg: 'Bulgarian', fr: 'French', ar: 'Arabic', pl: 'Polish', ru: 'Russian' };
const WHERE: Record<string, string> = {
  home: 'the public website',
  send: 'the Send app, for people who send and collect parcels',
  agent: 'the Shop app, for a shop where parcels are left and collected',
  mdp: 'the Hub app, for a hub where parcels are sorted',
  driver: 'the Driver app',
  fleet: 'the Fleet app, for the office of a fleet',
  vendor: 'the Store app, for an online store',
  business: 'the Business app',
  partner: 'the Partner app, for a partner company’s own people',
  console: 'the staff console, by a member of SeeBuyGet’s own staff',
};
/** Whose lessons are read in which app. */
const LESSONS_IN: Record<TrainingAudience, string> = { shop: 'agent', hub: 'mdp', driver: 'driver', fleet: 'fleet', business: 'business', store: 'vendor', staff: 'console' };

export interface AskedQuestion {
  question: string;
  app: string;
  lang: AskLang;
  country?: string;
}

interface Kept extends Omit<AskQuestionView, 'near'> {
  near: string[];
}

/** What came of one question, before it is said to anybody. */
interface Found {
  outcome: AskOutcome;
  answer?: string;
  pages: string[];
  why?: AskWhy;
  gist?: string;
}

/** Who asked what, with nothing in it that points at them. */
interface Question {
  words: string;
  app: string;
  lang: AskLang;
  country?: string;
  staff: boolean;
}

interface Asked {
  at: number;
  from: Question;
  found: Found;
  kept: boolean;
}

interface Ready {
  at: number;
  mark: string;
  pages: Map<string, AskPage>;
  index: AskIndex;
}

/**
 * 2026-12-24 — QUESTIONS IN THE HELP, ANSWERED FROM WHAT IS INSIDE THE PLATFORM AND FROM NOTHING ELSE.
 *
 * A question is looked up in the help, in the lessons of the app it is asked in, in the directory's firms and in the countries that are open.
 * Where the AI is on (ask-model.ts; a country's own staff may switch it off for theirs), it writes a short answer from the closest pages, and
 * the answer is shown only where it stands on them (ask-check.ts). Where it is off, or does not answer in time, the closest pages are shown.
 *
 * What our pages do not answer is said to be so, and KEPT FOR STAFF: the words, without addresses and long numbers, with the app, the language
 * and the country — never who asked, which this service is not told. It looks into nobody's account.
 */
@Injectable()
export class AskService {
  private readonly logger = new Logger(AskService.name);
  private readonly kept = new PersistentMap<string, Kept>('ask-questions');
  /** What is searched, one a language and the staff's own; the live pages in it are read again every few minutes. */
  private readonly ready = new Map<AskLang | 'staff', Ready>();
  private readonly answers = new Map<string, { at: number; found: Found }>();
  /** The questions of the last hour, for "did this answer your question?". */
  private readonly asked = new Map<string, Asked>();
  private day = '';
  private today = 0;
  private busy = 0;

  constructor(
    private readonly model: AskModel,
    @Optional() private readonly training?: TrainingService,
    @Optional() private readonly directory?: DirectoryService,
    @Optional() private readonly presence?: PresenceService,
  ) {}

  /** A question from an app or from the public site. */
  ask(from: AskedQuestion, now: number = Date.now()): Promise<AskView> {
    return this.answer(from, false, now);
  }

  /** A question from our own staff, answered from the staff's help: in English, and searched for nobody else. */
  askStaff(question: string, now: number = Date.now()): Promise<AskView> {
    return this.answer({ question, app: 'console', lang: 'en' }, true, now);
  }

  private async answer(from: AskedQuestion, staff: boolean, now: number): Promise<AskView> {
    // From here on nobody reads the question as it was typed: an address or a long number is out of it before it is searched, sent or kept.
    const words = withoutPeople(from.question).slice(0, WORDS_MOST).trim();
    if (!wordsOfText(words).length) throw refused('VALIDATION_FAILED', said('refuse.ask.tooShort'), { field: 'question' });
    const q: Question = { words, app: from.app, lang: from.lang, staff, ...(from.country ? { country: from.country } : {}) };
    const lang = staff ? 'staff' : askedIn(words, from.lang);
    const ready = this.readyIn(lang, now);
    const only = (p: AskPage) => p.kind !== 'lesson' || p.apps.includes(q.app);
    const near = ready.index.search(words, { own: q.app, only });
    const closest = near.map((n) => n.page.id);

    const written = await this.written(q, lang, ready, only, now);
    const found: Found = written
      ? { ...written, pages: written.pages.length ? written.pages : closest }
      : (near[0]?.covers ?? 0) >= COVERS_ENOUGH
        ? { outcome: 'pages', pages: closest }
        : { outcome: 'none', pages: closest, why: 'no_page' };

    const askId = randomBytes(9).toString('base64url');
    const kept = found.outcome === 'none';
    if (kept) this.keep(q, found, now);
    this.remember(askId, { at: now, from: q, found, kept }, now);
    return { askId, outcome: found.outcome, ...(found.answer ? { answer: found.answer } : {}), pages: this.links(found.pages, ready, staff ? 'staff' : from.lang, now), kept };
  }

  /** "Did this answer your question?" — a no keeps the question, as one our pages do not answer. */
  helped(askId: string, helped: boolean, now: number = Date.now()): { kept: boolean } {
    const a = this.asked.get(askId);
    if (!a || now - a.at > ASKED_MS) return { kept: false };
    if (!helped && !a.kept) {
      this.keep(a.from, { ...a.found, why: 'not_helped' }, now);
      a.kept = true;
      // It did not help: whoever asks the same next is not given it from memory.
      this.answers.delete(keyOf(a.from));
    }
    return { kept: a.kept };
  }

  /* --------------------------------------------------------------------------------------------- the AI -- */

  /** Whether what people of this country type may be put to the AI. Where no country is known, every country must have it on. */
  private allowed(q: Question): boolean {
    if (q.staff) return true;
    if (q.country) return aiAnswersOn(q.country);
    return (this.presence?.list() ?? []).every((p) => aiAnswersOn(p.jurisdiction));
  }

  private most(): number {
    const set = process.env.ASK_AI_DAILY?.trim();
    const n = set ? Number(set) : DAILY;
    return Number.isInteger(n) && n >= 0 ? n : DAILY;
  }

  private countToday(now: number): number {
    const day = new Date(now).toISOString().slice(0, 10);
    if (day !== this.day) {
      this.day = day;
      this.today = 0;
    }
    return this.today;
  }

  /** What the AI makes of it, or null where it is not asked or does not answer: then the pages are shown as they are found. */
  private async written(q: Question, lang: AskLang | 'staff', ready: Ready, only: (p: AskPage) => boolean, now: number): Promise<Found | null> {
    if (this.model.state() !== 'on' || !this.allowed(q)) return null;
    const key = keyOf(q);
    const before = this.answers.get(key);
    if (before && now - before.at < ANSWER_MS && before.found.pages.every((id) => ready.pages.has(id))) return before.found;
    if (this.countToday(now) >= this.most() || this.busy >= AT_ONCE) return null;
    this.today += 1;
    this.busy += 1;
    const asked = this.askModel(q, lang, ready, only)
      .then((found) => {
        if (found) {
          for (const [k, a] of this.answers) if (now - a.at >= ANSWER_MS || this.answers.size >= ANSWERS_MOST) this.answers.delete(k);
          this.answers.set(key, { at: now, found });
        }
        return found;
      })
      .catch((e: unknown) => {
        this.logger.warn(`a help question could not be answered: ${e instanceof Error ? e.message.slice(0, 200) : 'unknown error'}`);
        return null;
      })
      .finally(() => {
        this.busy -= 1;
      });
    let timer: NodeJS.Timeout | undefined;
    const waited = new Promise<null>((done) => {
      timer = setTimeout(() => done(null), WAIT_MS);
    });
    return Promise.race([asked, waited]).finally(() => clearTimeout(timer));
  }

  private async askModel(q: Question, lang: AskLang | 'staff', ready: Ready, only: (p: AskPage) => boolean): Promise<Found | null> {
    const first = pagesThatFit(ready.index.search(q.words, { own: q.app, most: 8, least: 0.15, only }).map((n) => n.page));
    const titles = [...ready.pages.values()].filter(only).map((p) => ({ id: p.id, title: p.title }));
    const base = { question: q.words, where: WHERE[q.app] ?? WHERE.home, language: lang === 'staff' ? 'English' : LANGUAGE[lang], titles };

    let stands: AskPage[] = [];
    const read = (given: AskPage[], second: boolean) =>
      this.model.ask({ ...base, pages: given, second }, (reply: AskReply): boolean => {
        if (reply.outcome !== 'answer') return true;
        const on = standsOn(reply, given, q.words);
        if ('why' in on) {
          this.logger.warn(`an answer in the help was not shown: ${on.why}`);
          return false;
        }
        stands = on.pages;
        return true;
      });

    let got = await read(first, false);
    if (got && 'reply' in got && got.reply.outcome === 'other_pages') {
      const wanted = got.reply.pages.map((id) => ready.pages.get(id)).filter((p): p is AskPage => Boolean(p && only(p)));
      if (wanted.length) got = await read(pagesThatFit([...new Set([...wanted, ...first])]), true);
    }
    if (!got) return null;
    if ('refused' in got) return { outcome: 'none', pages: [], why: 'unsure', ...(got.gist ? { gist: got.gist } : {}) };
    const gist = got.reply.gist ? { gist: got.reply.gist } : {};
    if (got.reply.outcome === 'answer') return { outcome: 'answer', answer: got.reply.answer, pages: stands.map((p) => p.id), ...gist };
    return { outcome: 'none', pages: [], why: 'not_in_pages', ...gist };
  }

  /* ------------------------------------------------------------------------------------------- the pages -- */

  /** The help in one language with the live pages beside it, ready to be searched. */
  private readyIn(lang: AskLang | 'staff', now: number): Ready {
    const have = this.ready.get(lang);
    if (have && now - have.at < LIVE_MS) return have;
    const help: AskBook = askBook(lang);
    const live = this.livePages(lang, lang === 'staff' ? askBook('en').say : help.say);
    const mark = createHash('sha256').update(JSON.stringify(live)).digest('hex');
    if (have && have.mark === mark) {
      have.at = now;
      return have;
    }
    const pages = [...help.pages, ...live];
    const ready: Ready = { at: now, mark, index: new AskIndex(pages), pages: new Map(pages.map((p) => [p.id, p])) };
    this.ready.set(lang, ready);
    return ready;
  }

  private livePages(which: AskLang | 'staff', say: AskSay): AskPage[] {
    const lang: AskLang = which === 'staff' ? 'en' : which;
    const audiences = (Object.keys(LESSONS_IN) as TrainingAudience[]).filter((a) => (a === 'staff') === (which === 'staff'));
    const lessons = audiences.flatMap((audience) =>
      (this.training?.readable(audience, lang) ?? []).flatMap((m) =>
        m.pages.map(
          (p): AskPage => ({
            id: `lesson:${m.moduleId}:${p.id}`,
            kind: 'lesson',
            title: `${m.title} — ${p.title}`,
            lines: [p.body, ...(p.steps ?? []), p.remember].filter(Boolean),
            apps: [LESSONS_IN[audience]],
            lesson: m.moduleId,
          }),
        ),
      ),
    );
    return [...lessons, ...this.countryPage(lang, say), ...this.firmPages(lang, say)];
  }

  /** Where SeeBuyGet is open, being tested, or open for signing up: as each country stands now. */
  private countryPage(lang: AskLang, say: AskSay): AskPage[] {
    if (!this.presence || !say.countries) return [];
    const all = this.presence.list();
    const line = (words: string, which: typeof all): string[] =>
      which.length
        ? [
            filled(words, {
              countries: which
                .map((p) => nameIn(lang, p.jurisdiction))
                .sort((a, b) => a.localeCompare(b, lang))
                .join(', '),
            }),
          ]
        : [];
    const open = all.filter((p) => p.capabilities.takeIn && !p.testersOnly);
    const lines = [
      say.countriesAbout,
      ...(open.length ? line(say.open, open) : [say.nowhere]),
      ...line(
        say.testing,
        all.filter((p) => p.testersOnly),
      ),
      ...line(
        say.coming,
        all.filter((p) => p.capabilities.signUp && !p.capabilities.takeIn && !p.testersOnly),
      ),
      say.elsewhere,
    ];
    return [{ id: 'countries', kind: 'countries', title: say.countries, lines, apps: [], site: true, href: '/help/country-not-open/' }];
  }

  /** The directory's firms, a country at a time: what that country's public page shows, without how to reach them. */
  private firmPages(lang: AskLang, say: AskSay): AskPage[] {
    if (!say.firms) return [];
    const by = new Map<string, DirectoryEntry[]>();
    for (const e of this.directory?.entries() ?? []) by.set(e.country, [...(by.get(e.country) ?? []), e]);
    const lineOf = (e: DirectoryEntry): string =>
      [
        `${e.name}: ${e.kinds.map((k) => say[`kind.${k}`] ?? k).join(', ')}.`,
        e.words ?? '',
        e.says?.places.length ? filled(say.places, { places: e.says.places.join(', ') }) : '',
        e.says?.clears.length ? filled(say.clears, { what: e.says.clears.map((c) => say[`does.${c}`] ?? c).join(', ') }) : '',
      ]
        .filter(Boolean)
        .join(' ');
    return [...by].flatMap(([country, firms]) => {
      const title = filled(say.firms, { country: nameIn(lang, country) });
      const pages: AskPage[] = [];
      for (let i = 0; i < firms.length; i += FIRMS_A_PAGE) {
        const lines = [say.firmsAbout, ...firms.slice(i, i + FIRMS_A_PAGE).map(lineOf)];
        pages.push({ id: `firms:${country}:${i / FIRMS_A_PAGE + 1}`, kind: 'firms', title, lines, apps: [], site: true, href: `/directory/${country.toLowerCase()}/` });
      }
      return pages;
    });
  }

  /** The pages as links, titled in the reader's own language; a lesson, or a country's firms, once, whichever page of it was read. */
  private links(ids: readonly string[], ready: Ready, reader: AskLang | 'staff', now: number): AskPageLink[] {
    const mine = this.readyIn(reader, now);
    const seen = new Set<string>();
    return ids.flatMap((id) => {
      const p = mine.pages.get(id) ?? ready.pages.get(id);
      const once = p && (p.lesson ?? p.href ?? p.id);
      if (!p || !once || seen.has(once)) return [];
      seen.add(once);
      return [{ id: p.id, kind: p.kind, title: p.title, apps: p.apps, ...(p.site ? { site: true } : {}), ...(p.href ? { href: p.href } : {}), ...(p.lesson ? { lesson: p.lesson } : {}) }];
    });
  }

  /* ----------------------------------------------------------------------------- what our pages do not answer -- */

  private remember(askId: string, a: Asked, now: number): void {
    // The oldest stands first: past the hour, or past the most, it goes.
    for (const [id, old] of this.asked) {
      if (now - old.at <= ASKED_MS && this.asked.size < ASKED_MOST) break;
      this.asked.delete(id);
    }
    this.asked.set(askId, a);
  }

  /** The same question in the same country and language is one row, counted. One said to be covered, and still not answered, opens again. */
  private keep(q: Question, found: Found, now: number): void {
    this.sweep(now);
    const what = [...new Set(wordsOfText(q.words))].sort().join(' ');
    const id = createHash('sha256').update(`${q.staff ? 'staff' : ''}|${q.country ?? ''}|${q.lang}|${what}`).digest('hex').slice(0, 16);
    const at = new Date(now).toISOString();
    const before = this.kept.get(id);
    if (!before && this.kept.size >= KEPT_MOST) {
      const oldest = [...this.kept.values()].reduce((a, b) => (b.lastAt < a.lastAt ? b : a));
      this.kept.delete(oldest.id);
    }
    const row: Kept = before
      ? { ...before }
      : { id, words: q.words, apps: [], lang: q.lang, ...(q.country ? { country: q.country } : {}), ...(q.staff ? { staff: true } : {}), times: 0, firstAt: at, lastAt: at, why: 'no_page', near: [], state: 'open' };
    row.times += 1;
    row.lastAt = at;
    row.why = found.why ?? 'no_page';
    row.near = found.pages.slice(0, 4);
    if (!row.apps.includes(q.app)) row.apps = [...row.apps, q.app];
    if (found.gist) row.gist = found.gist;
    if (found.answer) row.answered = found.answer;
    // What is not about SeeBuyGet stays put away, however often it is asked.
    if (row.settled !== 'not_ours') row.state = 'open';
    this.kept.set(id, row);
  }

  private sweep(now: number): void {
    for (const [id, k] of this.kept) if (now - Date.parse(k.lastAt) > ASK_KEPT_DAYS * DAY_MS) this.kept.delete(id);
  }

  /** For staff: the questions our pages did not answer, the one asked most first. */
  questions(status: 'open' | 'done' = 'open', now: number = Date.now()): AskQuestionList {
    this.sweep(now);
    const items = [...this.kept.values()]
      .filter((k) => k.state === status)
      .sort((a, b) => b.times - a.times || b.lastAt.localeCompare(a.lastAt))
      .map((k) => this.view(k, now));
    return { status, items, ai: this.ai(now), keptDays: ASK_KEPT_DAYS };
  }

  ai(now: number = Date.now()): AskAiView {
    return { state: this.model.state(), today: this.countToday(now), most: this.most() };
  }

  /** Done with, and what was made of it; or open again. */
  settle(id: string, to: { state: 'open' | 'done'; settled?: AskSettled; note?: string }, by: string, now: number = Date.now()): AskQuestionView {
    const k = this.kept.get(id);
    if (!k) throw refused('NOT_FOUND', said('refuse.ask.noSuchQuestion'));
    const row: Kept = { ...k, state: to.state };
    delete row.settled;
    delete row.note;
    delete row.by;
    delete row.doneAt;
    const note = to.note?.trim();
    if (to.state === 'done') Object.assign(row, { settled: to.settled ?? 'covered', by, doneAt: new Date(now).toISOString(), ...(note ? { note } : {}) });
    this.kept.set(id, row);
    return this.view(row, now);
  }

  /** The country a kept question was asked in, for staff separated by country; null when there is no such question. */
  countriesOf(id: string): string[] | null {
    const k = this.kept.get(id);
    return k ? (k.country ? [k.country] : []) : null;
  }

  /** The closest pages by the titles staff know them by: English. */
  private view(k: Kept, now: number): AskQuestionView {
    const pages = this.readyIn(k.staff ? 'staff' : 'en', now).pages;
    return { ...k, near: k.near.flatMap((id) => (pages.has(id) ? [{ id, title: pages.get(id)!.title }] : [])) };
  }
}

const keyOf = (q: Question): string => `${q.app}|${fold(q.words)}`;

const nameIn = (lang: AskLang, code: string): string => showIn(lang, countryName(catalogueEntry(code)?.name ?? code, code));

const filled = (words: string | undefined, into: Record<string, string>): string => (words ?? '').replace(/\{(\w+)\}/g, (_, k: string) => into[k] ?? '');
