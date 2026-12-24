import type { AskPage } from './ask-pages';

/**
 * 2026-12-24 — "IT DOESN'T MAKE UP THINGS" (the owner), HELD BY THE SERVER AND NOT BY A PROMISE IN THE PROMPT.
 *
 * What the AI writes is shown only when it stands on the pages it was given:
 *  - it names the pages it used, and each is one it was given;
 *  - it copies out the words it relied on, and they are found on that page, letter for letter;
 *  - every number in the answer is on those pages, and so is every name of a button or a screen it puts in quotation marks;
 *  - no address, email or phone number is in it that the pages do not carry.
 * Anything else is no answer: the reader sees the closest pages, and the question is kept for our staff.
 */

/** What the AI is asked to answer with, and nothing around it. */
export interface AskReply {
  outcome: 'answer' | 'other_pages' | 'not_in_pages';
  answer: string;
  /** The pages it answers from; or, for `other_pages`, the ones it asks to read first. */
  pages: string[];
  proof: Array<{ page: string; words: string }>;
  /** The question in one line of English, with nobody's name in it: for staff who do not read the language. */
  gist: string;
}

export const ASK_REPLY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['outcome', 'answer', 'pages', 'proof', 'gist'],
  properties: {
    outcome: { type: 'string', enum: ['answer', 'other_pages', 'not_in_pages'] },
    answer: { type: 'string', description: 'The answer, or empty when the outcome is not "answer".' },
    pages: { type: 'array', items: { type: 'string' }, description: 'The ids of the pages the answer is taken from; or, for "other_pages", up to four ids from the list to be shown.' },
    proof: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['page', 'words'],
        properties: { page: { type: 'string' }, words: { type: 'string', description: 'A sentence, or a good part of one, copied from that page exactly as it stands.' } },
      },
    },
    gist: { type: 'string', description: 'The question in one short line of English, without names, numbers or addresses.' },
  },
};

/** The answer read out of what the model sent: bare JSON, or JSON with a fence or a word around it. Null where there is none. */
export function readReply(text: string): AskReply | null {
  const from = text.indexOf('{');
  const to = text.lastIndexOf('}');
  if (from < 0 || to <= from) return null;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text.slice(from, to + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
  const outcome = raw.outcome;
  if (outcome !== 'answer' && outcome !== 'other_pages' && outcome !== 'not_in_pages') return null;
  const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map((x) => x.trim()) : []);
  return {
    outcome,
    answer: typeof raw.answer === 'string' ? raw.answer.trim() : '',
    pages: strings(raw.pages).slice(0, 8),
    proof: (Array.isArray(raw.proof) ? raw.proof : [])
      .filter((p): p is { page: string; words: string } => typeof p?.page === 'string' && typeof p?.words === 'string')
      .slice(0, 8)
      .map((p) => ({ page: p.page.trim(), words: p.words.trim() })),
    gist: typeof raw.gist === 'string' ? withoutPeople(raw.gist).slice(0, 200) : '',
  };
}

/** One spelling for finding words on a page: case, spaces and the kind of quotation mark aside. Accents and letters stay as they are. */
const plain = (s: string): string =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/["\s\u00a0\u202f]+/g, ' ')
    .trim();

const textOf = (p: AskPage): string => [p.title, ...p.lines].join('\n');

/** The least a proof may be: a word or two are on any page. */
const PROOF_LEAST = 12;
export const ANSWER_MOST = 1500;

/** The names of buttons and screens a text puts in quotation marks, whichever kind its language uses. */
export function namesQuoted(text: string): string[] {
  return [...text.matchAll(/“([^”“]+)”|„([^“”„]+)[“”]|«\s*([^»«]+?)\s*»|"([^"\n]+)"/g)].map((m) => (m[1] ?? m[2] ?? m[3] ?? m[4]).trim()).filter(Boolean);
}

/** Why an answer does not stand on its pages, for the log; or the pages it does stand on. */
export function standsOn(reply: AskReply, given: readonly AskPage[], question: string): { pages: AskPage[] } | { why: string } {
  if (!reply.answer) return { why: 'no answer in it' };
  if (reply.answer.length > ANSWER_MOST) return { why: 'too long' };
  const byId = new Map(given.map((p) => [p.id, p]));
  const proved = new Set<string>();
  for (const p of reply.proof) {
    const page = byId.get(p.page);
    if (!page) return { why: `proof from a page it was not given: ${p.page}` };
    const words = plain(p.words.replace(/^["“„«]|["”“»]$/g, ''));
    if (words.length < PROOF_LEAST) continue;
    if (!plain(textOf(page)).includes(words)) return { why: `words that are not on ${p.page}` };
    proved.add(p.page);
  }
  if (!proved.size) return { why: 'no proof' };
  // The pages shown under it are those whose words it could point at, in the order it named them.
  const pages = [...new Set([...reply.pages.filter((id) => proved.has(id)), ...proved])].map((id) => byId.get(id)!);
  const all = pages.map(textOf).join('\n');
  const onPages = plain(all);
  const numbers = new Set(`${all}\n${question}`.match(/\d+/g) ?? []);
  // Steps may be numbered in the answer: those numbers count nothing.
  const unnumbered = reply.answer.replace(/^[ \t]*\(?\d{1,2}[.)][ \t]+/gm, '');
  for (const n of unnumbered.match(/\d+/g) ?? []) if (!numbers.has(n)) return { why: `a number the pages do not have: ${n}` };
  for (const name of namesQuoted(reply.answer)) if (!onPages.includes(plain(name))) return { why: 'a name the pages do not have' };
  for (const link of reply.answer.match(/https?:\/\/\S+|www\.\S+|\S+@\S+\.\S+|\b[a-z0-9-]+\.(?:com|org|net|eu|nl|ke|be|bg|io)\b\S*/gi) ?? []) {
    if (!onPages.includes(plain(link.replace(/[.,;:!?)]+$/, '')))) return { why: 'an address the pages do not have' };
  }
  return { pages };
}

/* -------------------------------------------------------------------------------------- what is never passed on -- */

/**
 * A QUESTION WITHOUT WHAT POINTS AT A PERSON — before it is asked of any AI and before it is kept: email addresses, links, and every number
 * long enough to be a phone number, a PIN, a code, a parcel or a bank account. A name cannot be told from a word, which is why the field
 * says to leave them out.
 */
export function withoutPeople(text: string): string {
  return text
    .replace(/\p{Cc}+/gu, ' ')
    .replace(/\S+@\S+\.\S+/g, '[…]')
    .replace(/(?:https?:\/\/|www\.)\S+/gi, '[…]')
    // Letters and digits together, as a parcel's number, a plate or a bank account has them: "SBG-7K2M9", "NL91ABNA0417164300".
    .replace(/(?<![\p{L}\p{N}])(?=[\p{L}\p{N}-]*\d[\p{L}\p{N}-]*\d)(?=[\p{L}\p{N}-]*\p{L})[\p{L}\p{N}-]{5,}/gu, '[…]')
    // Digits in a row, with the spaces and dashes people write between them, from four up.
    .replace(/\+?\d(?:[\s().-]?\d){3,}/g, '[…]')
    .replace(/\s+/g, ' ')
    .trim();
}
