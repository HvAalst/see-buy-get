import { existsSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
import type { NoticeLang } from './notice-words/say';

/**
 * 2026-12-24 — THE PAGES A QUESTION IS ANSWERED FROM, AND HOW THE CLOSEST ARE FOUND (the owner: "answer questions based on the help,
 * training and directory pages … it doesn't make up things").
 *
 * The help's words live with the apps; the server's copy of them is written from there, one file a language (`npm run ask-pages` in the
 * frontend writes assets/ask/<lang>.json, and a test there fails when the copy is behind). The lessons and the directory are read live
 * (ask.service.ts) and searched the same way.
 *
 * THE SEARCH KNOWS NO LANGUAGE. Words are compared by the runs of letters they share, so "natuma" finds "kutuma" and "pakketje" finds
 * "pakket" with no word list per language; how rare a word is in the help says how much it counts. A page is offered only when enough of
 * what was asked is found on it: a question about something else finds nothing, and that is the honest answer.
 */
export type AskLang = NoticeLang;
export type AskPageKind = 'help' | 'lesson' | 'firms' | 'countries';

export interface AskPage {
  id: string;
  kind: AskPageKind;
  title: string;
  /** Its words, line by line: what it is about first, then what to do and what to know. */
  lines: string[];
  /** The apps that show it. */
  apps: string[];
  /** On the public site too, at its own address. */
  site?: true;
  /** For our staff alone: never searched for anybody else. */
  staff?: true;
  /** A country's firms, the countries that are open: the page on the public site, when it is no help article. */
  href?: string;
  /** The lesson it is a page of. */
  lesson?: string;
}

/** The sentences the live pages are made of (which countries are open, whose firms), in the reader's language. */
export type AskSay = Record<string, string>;
export interface AskBook {
  pages: AskPage[];
  say: AskSay;
}

const PACKAGE_ROOT = resolve(__dirname, '..', '..', '..');
export const ASK_DIR = join(PACKAGE_ROOT, 'assets', 'ask');

const books = new Map<string, AskBook>();

/** One language's pages; `staff` is the staff's own, in English. English where a file is not there: a page in another language beats none. */
export function askBook(which: AskLang | 'staff', dir: string = ASK_DIR): AskBook {
  const key = `${dir}|${which}`;
  const have = books.get(key);
  if (have) return have;
  const file = join(dir, `${which}.json`);
  if (!existsSync(file)) return which === 'en' || which === 'staff' ? { pages: [], say: {} } : askBook('en', dir);
  const raw = JSON.parse(readFileSync(file, 'utf8')) as { say?: AskSay; pages: Array<Omit<AskPage, 'kind' | 'staff'>> };
  const book: AskBook = { say: raw.say ?? {}, pages: raw.pages.map((p) => ({ ...p, kind: 'help' as const, ...(which === 'staff' ? { staff: true as const } : {}) })) };
  books.set(key, book);
  return book;
}

/* ------------------------------------------------------------------------------------------------- the search -- */

/** One spelling for comparing: lower case, no accents or vowel marks, one kind of quotation mark. */
export function fold(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ـ/g, '');
}

/**
 * An Amharic letter carries its vowel, and a word's ending changes it (ጥቅል, ጥቅሌ): for the search each stands for its consonant, the first
 * of its row of eight.
 */
const consonants = (w: string): string => w.replace(/[\u1200-\u135a]/g, (c) => String.fromCharCode(c.charCodeAt(0) - ((c.charCodeAt(0) - 0x1200) % 8)));

/** Words that say how somebody asks, not what about: in each language the apps speak. */
const ASKED_WITH: Readonly<Record<AskLang, string>> = {
  en: 'a an and any are as at be been but by can could did do does for from get got had has have how i if in is it its me my no not of on or our should so some that the their them then there they this to was we were what when where which who why will with would you your am im dont cant please want need',
  nl: 'aan al als bij dan dat de den der deze die dit door een en er gaat geen had heb hebben heeft het hier hij hoe hun ik in is ja je jij jouw kan kunnen mag me met mij mijn moet na naar nee niet nog nu of om onze ook op over s te tot u uit van voor waar waarom wat we wel welke wie wij wil word wordt ze zijn zo',
  sw: 'au ama ambao cha gani hadi hii hiyo huu ili ipi je kama katika kila kitu ku kuna kwa kwamba kwangu kwenye la lini mimi moja na naweza nani ni nini ninaweza ninawezaje nina ninaomba nitafanya nitafanyaje pia sana si sina ule vipi wa wangu wapi wewe ya yangu za zangu',
  bg: 'аз ако бе беше бъде в във да до е един една за и или им има имам искам как каква какво кога кое които кой къде ли ме ми мога може можете моя моят моята моето моите на не ни но от по при с са се си след съм със така там те ти това той трябва тя че ще защо',
  fr: 'a ai au aux avec c ce ces cette comment d dans de des du elle en est et être faire faut il ils j je l la le les leur ma mais me mes moi mon n ne nous on ou où par pas peut peux pour pourquoi puis qu quand que quel quelle qui quoi s sa se ses si son sont sur t ta te tu un une vos votre vous y',
  ar: 'في من على الى إلى عن مع هل ما ماذا كيف متى اين أين لماذا هو هي هذا هذه ذلك التي الذي ان أن إن لا لم لن قد كان يكون انا أنا لي او أو ثم كل اذا إذا يمكن يمكنني اريد أريد',
  pl: 'a aby ale bez bo by być co czy dla do gdy gdzie go i ich ile im ja jak jaka jaki jakie je jego jej jest jestem jeśli już kiedy kto która które który ma mam mi mnie mną moja moje moją mogę mój może można muszę na nad nie niż o od on ona oni po pod potrzebuję przed przez przy są się ta tak tam te tego ten to tu tutaj tym w więc wszystko z za zamiast ze zrobić żeby',
  ru: 'а без бы был была было в вам вас вот вы где да для до его ее если есть еще же за и из или им их к как какая какие какой когда кому которая которые который кто куда ли мне меня мной могу мое моей мой моя мы на надо нам нас не нет ни но нужно о об он она они от по под почему при с сколько со так там то тогда только тут у уже хочу чего чем что чтобы это этот эту я',
  am: 'እንዴት ምን ማን የት መቼ ለምን ነው ናቸው እና ወይም ግን ከ ወደ ላይ ውስጥ ስለ ይህ ያ እኔ የእኔ አለ የለም እችላለሁ ይቻላል እፈልጋለሁ ነኝ',
};
const askedWith = Object.fromEntries(Object.entries(ASKED_WITH).map(([lang, words]) => [lang, new Set(words.split(' ').map(fold))])) as Record<AskLang, Set<string>>;
const ASKING = new Set(Object.values(askedWith).flatMap((words) => [...words]));

/**
 * THE LANGUAGE A QUESTION IS TYPED IN, which is not always the one the app is set to: read off its letters, and among the languages that
 * share an alphabet off the small words every question has. The reader's own where the question does not say.
 */
export function askedIn(question: string, reader: AskLang): AskLang {
  if (/\p{Script=Ethiopic}/u.test(question)) return 'am';
  if (/\p{Script=Arabic}/u.test(question)) return 'ar';
  // Two languages share the letters: it is Russian where the reader chose it, or typed letters Bulgarian does not have.
  if (/\p{Script=Cyrillic}/u.test(question)) return reader === 'ru' || /[ыэё]/i.test(question) ? 'ru' : 'bg';
  const words = fold(question).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const small = (lang: AskLang): number => words.filter((w) => askedWith[lang].has(w)).length;
  let best = reader;
  for (const lang of ['en', 'nl', 'sw', 'fr'] as const) if (small(lang) > small(best)) best = lang;
  return best;
}

/** What people call a thing that the help calls something else: searched for where their own word is on no page. */
const CALLED: Readonly<Record<string, string>> = { sms: 'text code', otp: 'code', refund: 'money back', track: 'follow parcel', tracking: 'follow parcel', package: 'parcel', postcode: 'address', login: 'sign', password: 'pin' };

/** The words of a text that say what it is about. */
export function wordsOfText(text: string): string[] {
  return fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !ASKING.has(w))
    .map(consonants);
}

/** A word's runs of letters: three at a time; two for scripts that write a syllable or leave out vowels, whose words are short. */
function runs(w: string): string[] {
  const n = /[\p{Script=Ethiopic}\p{Script=Arabic}]/u.test(w) ? 2 : 3;
  if (w.length <= n) return [w];
  const out: string[] = [];
  for (let i = 0; i + n <= w.length; i++) out.push(w.slice(i, i + n));
  return out;
}

/** How alike two words are, 0 to 1: the same is 1, and under the bar for words that short is 0. */
export function alike(a: string, b: string): number {
  if (a === b) return 1;
  if (/^\d+$/.test(a) || /^\d+$/.test(b)) return 0;
  const short = Math.min(a.length, b.length);
  if (short < 3) return 0;
  const x = runs(a);
  const y = runs(b);
  const left = [...y];
  let shared = 0;
  for (const r of x) {
    const at = left.indexOf(r);
    if (at >= 0) {
      shared++;
      left.splice(at, 1);
    }
  }
  const dice = (2 * shared) / (x.length + y.length);
  // Short words share a run by chance ("lost", "post"): more of them must be the same.
  return dice >= (short <= 5 ? 0.57 : 0.45) ? 0.5 + dice * 0.4 : 0;
}

interface Doc {
  page: AskPage;
  /** Each word on it, with how much it stands out: a title's words count most, then what the page is about. */
  words: Map<string, number>;
  length: number;
}

const TITLE = 4;
const ABOUT = 2;

function docOf(page: AskPage): Doc {
  const words = new Map<string, number>();
  let length = 0;
  const put = (text: string, weight: number) => {
    for (const w of wordsOfText(text)) {
      words.set(w, (words.get(w) ?? 0) + weight);
      length += 1;
    }
  };
  put(page.title, TITLE);
  page.lines.forEach((line, i) => put(line, i === 0 ? ABOUT : 1));
  return { page, words, length };
}

/** Pages made ready to be searched, once. */
export class AskIndex {
  private readonly docs: Doc[];
  /** Each run of letters → the words that have it. */
  private readonly byRun = new Map<string, string[]>();
  /** Each word → how many pages have it. */
  private readonly pagesWith = new Map<string, number>();
  private readonly average: number;

  constructor(pages: readonly AskPage[]) {
    this.docs = pages.map(docOf);
    for (const d of this.docs) {
      for (const w of d.words.keys()) {
        const n = this.pagesWith.get(w) ?? 0;
        this.pagesWith.set(w, n + 1);
        if (n) continue;
        for (const r of new Set(runs(w))) {
          const list = this.byRun.get(r);
          if (list) list.push(w);
          else this.byRun.set(r, [w]);
        }
      }
    }
    this.average = this.docs.length ? this.docs.reduce((n, d) => n + d.length, 0) / this.docs.length : 1;
  }

  /** The words here that are the asked one, or near enough to it. */
  private near(asked: string): Map<string, number> {
    const out = new Map<string, number>();
    if (this.pagesWith.has(asked)) out.set(asked, 1);
    const seen = new Set<string>();
    for (const r of runs(asked)) {
      for (const w of this.byRun.get(r) ?? []) {
        if (seen.has(w)) continue;
        seen.add(w);
        const a = alike(asked, w);
        if (a > 0) out.set(w, Math.max(a, out.get(w) ?? 0));
      }
    }
    return out;
  }

  /**
   * The pages closest to a question, best first, each with how much of the question it covers (0 to 1, a rare word counting for more).
   * `own` is the reader's app: its pages come first among equals; `only` leaves out what is not for them.
   */
  search(question: string, opts: { own?: string; most?: number; least?: number; only?: (p: AskPage) => boolean } = {}): Array<{ page: AskPage; score: number; covers: number }> {
    const asked = [...new Set(wordsOfText(question).flatMap((w) => (CALLED[w] && !this.pagesWith.has(w) ? CALLED[w].split(' ') : [w])))].slice(0, 24);
    if (!asked.length || !this.docs.length) return [];
    const total = this.docs.length;
    const terms = asked.map((w) => {
      const near = this.near(w);
      // How rare: read off the pages that have the word itself, or its nearest where it is not here as it was typed.
      const best = Math.max(0, ...near.values());
      const having = [...near].filter(([, a]) => a >= best - 0.05).reduce((n, [v]) => Math.max(n, this.pagesWith.get(v) ?? 0), 0);
      return { near, rare: Math.log(1 + (total - having + 0.5) / (having + 0.5)) };
    });
    const whole = terms.reduce((n, t) => n + t.rare, 0) || 1;
    const out: Array<{ page: AskPage; score: number; covers: number }> = [];
    for (const d of this.docs) {
      if (opts.only && !opts.only(d.page)) continue;
      let score = 0;
      let found = 0;
      for (const t of terms) {
        let count = 0;
        let best = 0;
        for (const [w, a] of t.near) {
          const n = d.words.get(w);
          if (!n) continue;
          count += n * a;
          best = Math.max(best, a);
        }
        if (!count) continue;
        score += (t.rare * (count * 2.2)) / (count + 1.2 * (0.4 + (0.6 * d.length) / this.average));
        found += t.rare * best;
      }
      if (!found) continue;
      const covers = found / whole;
      if (covers < (opts.least ?? ASK_LEAST)) continue;
      out.push({ page: d.page, score: score * (0.5 + covers) * (isOwn(d.page, opts.own) ? 1.35 : 1), covers });
    }
    return out.sort((a, b) => b.score - a.score || a.page.title.localeCompare(b.page.title)).slice(0, opts.most ?? 4);
  }
}

/** Whether a page is one the reader's own app shows; the public site shows the site's. */
const isOwn = (p: AskPage, own: string | undefined): boolean => Boolean(own && (p.apps.includes(own) || (own === 'home' && p.site)));

/** How much of a question a page must cover before it is offered as near to it. */
export const ASK_LEAST = 0.3;
