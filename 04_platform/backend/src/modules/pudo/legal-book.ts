import { readFileSync } from 'fs';
import { join, resolve } from 'path';
import { EVERY_COUNTRY } from '../../foundation/auth/staff-countries';
import { EU_MEMBERS } from '../../foundation/countries/customs-union';
import { EVERY_NATION, UNION, type LegalArea, type LegalBookQuestion } from './legal.types';

/**
 * 2026-12-30 — THE BOOK OF LEGAL QUESTIONS (assets/legal/questions.json): the questions written while building, one row each. A new one
 * is added there in the same commit as what raises it, with the next free L-number; an id is never used again. What staff write in the
 * console is kept beside it (legal.service.ts), so nothing here ever undoes them.
 */
export interface LegalBook {
  areas: LegalArea[];
  questions: LegalBookQuestion[];
}

export const LEGAL_BOOK_FILE = join(resolve(__dirname, '..', '..', '..'), 'assets', 'legal', 'questions.json');

let held: LegalBook | undefined;

export function legalBook(): LegalBook {
  return (held ??= JSON.parse(readFileSync(LEGAL_BOOK_FILE, 'utf8')) as LegalBook);
}

/** The countries a question or an answer touches, as staff are kept to theirs: every country is `*`, the Union is each of its members. */
export function countriesOfNations(nations: readonly string[]): string[] {
  if (nations.includes(EVERY_NATION)) return [EVERY_COUNTRY];
  return [...new Set(nations.flatMap((n) => (n === UNION ? [...EU_MEMBERS] : [n])))];
}

/** Which of a question's countries its answers cover: an answer for every country covers all of them, one for the Union its members. */
export function coveredBy(nations: readonly string[], answers: ReadonlyArray<readonly string[]>): string[] {
  const said = new Set(answers.flat());
  const members = new Set<string>(EU_MEMBERS);
  return nations.filter((n) => said.has(EVERY_NATION) || said.has(n) || (said.has(UNION) && members.has(n)));
}
