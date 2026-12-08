import { HttpException } from '@nestjs/common';
import { GlosError, type ProblemParams } from '../../../foundation/http/glos-error';
import type { GlosErrorCode } from '../../../foundation/http/error-codes';
import { sayEnglish, type Said } from './say';

/**
 * 2026-11-27 — A REFUSAL IN THE CALLER'S LANGUAGE (the owner: "continue the weak spots"). The apps show the words a refusal
 * comes with; they were English whatever language the app was set to. A refusal made here carries its phrase: its detail is
 * the phrase's English (what a test, a log and an API caller read, word for word as before), and an app that asks in another
 * language is told it in that language, with its country's own words for it (ProblemFilter) — all of it, or the English.
 *
 *   throw refused('PIN_WRONG', said('refuse.person.pinWrong'), { triesLeft });
 */
export function refused(code: GlosErrorCode, s: Said, params?: ProblemParams, opts?: { status?: number; retryable?: boolean }): GlosError {
  return new GlosError(code, sayEnglish(s), params, { ...opts, said: s });
}

/**
 * 2026-12-08 — A REASON SAID TO ITS READER, NOT IN ENGLISH ALONE. A service that answers "why not" beside its data (a preview,
 * a list of what could not be done) is handed one of these by its controller (problem.filter.ts sayWhyFor): a phrase is said in
 * the language the call asks in; words with no phrase (an English refusal nobody wrote a phrase for) as they are.
 */
export type SayWhy = (s: Said | string) => string;

/** English: what a caller that names no reader is told — a phrase's English, and words as they are. */
export const inEnglish: SayWhy = (s) => (typeof s === 'string' ? s : sayEnglish(s));

/**
 * Why something failed, to say to its reader: a refusal's phrase where it has one; else a refusal's own words (an English
 * refusal with no phrase, or a framework's own refusal to the caller — nothing better exists); else, for an internal fault, the
 * `fallback` phrase — never its message.
 */
export function whyOf(e: unknown, fallback: Said): Said | string {
  if (e instanceof GlosError) return e.said ?? e.message;
  if (e instanceof HttpException && e.getStatus() < 500) return e.message;
  return fallback;
}
