import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Request, Response } from 'express';
import { ERROR_CODES, GlosErrorCode, codeForStatus, isRetryable } from './error-codes';
import { GlosError, ProblemParams } from './glos-error';
import { noticeLangOf, sayEnglish, sayIn, type NoticeLang, type NoticeWords, type Said } from '../../modules/pudo/notice-words/say';

/** The RFC 9457 problem+json body every failure renders to. */
interface Problem {
  type: string; // a stable URI per code (RFC 9457 `type`)
  title: string; // stable human title for the code
  status: number;
  code: GlosErrorCode; // the machine code a low-literacy UI maps to an icon
  detail: string; // per-occurrence English explanation
  message: string; // alias of detail — legacy clients read `body.message`
  params?: ProblemParams; // structured data for the client (ids, amounts, violations)
  retryable: boolean; // may the client retry this exact request?
  traceId: string; // correlate the response with server logs
  instance: string; // the request path
}

const PROBLEM_BASE = 'https://glos.dev/problems/';

/**
 * ProblemFilter — the single exit for every error, turning any thrown exception into RFC 9457
 * problem+json with a stable machine `code`. It works before the throw-site codemod lands: a plain
 * Nest exception maps to a generic code by status, a GlosError supplies its own, and ValidationPipe's
 * `message: string[]` is normalized into `params.violations`. The HTTP status is always preserved, so
 * existing status-based tests keep passing.
 */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger('ProblemFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const traceId = `trc_${randomUUID()}`;

    let status = 500;
    let code: GlosErrorCode = 'INTERNAL';
    let detail = 'Something went wrong';
    let params: ProblemParams | undefined;
    let retryable = true;

    if (exception instanceof GlosError) {
      const payload = exception.getResponse() as { detail?: string };
      status = exception.getStatus();
      code = exception.code;
      detail = payload?.detail ?? exception.message;
      params = exception.params;
      retryable = exception.retryable;
      // 2026-11-27 — a refusal made as a phrase is said in the language the app asks in, where all of it is written there.
      if (exception.said) detail = refusalIn(req, exception.said) ?? detail;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      const norm = normalizeHttpBody(status, body);
      code = norm.code;
      detail = norm.detail;
      params = norm.params;
      retryable = isRetryable(code);
    } else if (isClientHttpError(exception)) {
      /*
       * THE BODY PARSER'S OWN REFUSALS (2026-11-02): a body too large, a charset it cannot read. They are not Nest's, so
       * they fell through to the line below and left as a 500 marked retryable: the phone was told to send the same
       * too-large body again, and the person was told nothing true (the owner: "It silently refused"). A refusal its
       * maker meant the caller to see keeps its status, takes the code for it, and is never "send the same again".
       * A body over a route's limit is said with the file's size and the most before it gets here (body-limits.ts).
       */
      status = exception.status;
      code = codeForStatus(status);
      detail = exception.message || ERROR_CODES[code].title;
      retryable = false;
    } else {
      // A non-HTTP exception is a real bug: log it with the trace id, but never leak internals.
      this.logger.error(`Unhandled exception [${traceId}]`, exception instanceof Error ? exception.stack : String(exception));
    }

    const problem: Problem = {
      type: `${PROBLEM_BASE}${code}`,
      title: ERROR_CODES[code].title,
      status,
      code,
      detail,
      message: detail,
      ...(params ? { params } : {}),
      retryable,
      traceId,
      instance: req?.url ?? '',
    };

    // 2026-12-27 — the code beside the answer, for the count of what our apps are refused (use-days.middleware.ts): the code, never the words.
    if (res.locals) res.locals.problemCode = code;
    res.status(status).json(problem);
  }
}

/**
 * 2026-11-27 — A COUNTRY'S OWN WORDS FOR A REFUSAL: told by the part of the system that keeps the review of the phrases
 * (reader-language.service.ts). Without it, version 1 as written.
 */
let refusalWords: ((lang: NoticeLang, wordsCountry: string | undefined) => NoticeWords | undefined) | undefined;
export function useRefusalWords(words: typeof refusalWords): void {
  refusalWords = words;
}

/** A refusal's words in the language the call asks in (its x-sbg-lang header); undefined for English, or where not all written. */
function refusalIn(req: Request | undefined, s: Said): string | undefined {
  const lang = noticeLangOf(req?.headers?.['x-sbg-lang']);
  if (!lang || lang === 'en') return undefined;
  const raw = req?.headers?.['x-sbg-words-country'];
  const country = String((Array.isArray(raw) ? raw[0] : raw) ?? '').trim().toUpperCase();
  return sayIn(lang, s, refusalWords?.(lang, /^[A-Z]{2}$/.test(country) ? country : undefined));
}

/** 2026-11-29 — a phrase in the language the call asks in, or its English: for what a route says beside its data (the board's marks). */
export function saidFor(req: { headers?: unknown } | undefined, s: Said): string {
  return refusalIn(req as Request | undefined, s) ?? sayEnglish(s);
}

/**
 * 2026-12-08 — a reason a route sends beside its data (a preview's "why not", what a list could not do), said for this call:
 * a phrase in the language the call asks in, or its English; words with no phrase as they are (notice-words/refuse.ts SayWhy).
 */
export function sayWhyFor(req: { headers?: unknown } | undefined): (s: Said | string) => string {
  return (s) => (typeof s === 'string' ? s : saidFor(req, s));
}

/** An http-errors refusal meant for the caller (body-parser, raw-body): a 4xx with `expose` set by whoever made it. */
function isClientHttpError(e: unknown): e is { status: number; message: string } {
  if (!e || typeof e !== 'object') return false;
  const r = e as { status?: unknown; expose?: unknown };
  return typeof r.status === 'number' && r.status >= 400 && r.status < 500 && r.expose === true;
}

/** Extract a code + detail from a plain Nest HttpException body (string, `{message}`, or ValidationPipe's `{message: string[]}`). */
function normalizeHttpBody(status: number, body: unknown): { code: GlosErrorCode; detail: string; params?: ProblemParams } {
  if (typeof body === 'string') return { code: codeForStatus(status), detail: body };

  if (body && typeof body === 'object') {
    const rec = body as { message?: unknown; error?: unknown };
    // ValidationPipe reports an array of violations — surface them structurally, not as a blob.
    if (Array.isArray(rec.message)) {
      const violations = rec.message.map(String);
      return { code: 'VALIDATION_FAILED', detail: violations.join('; '), params: { violations } };
    }
    if (typeof rec.message === 'string') return { code: codeForStatus(status), detail: rec.message };
  }

  return { code: codeForStatus(status), detail: ERROR_CODES[codeForStatus(status)].title };
}
