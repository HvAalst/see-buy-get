import createClient, { type Client, type Middleware } from 'openapi-fetch';
import type { paths } from './schema';
import type { SbgConfig } from './config';
import type { Session } from './session';
import { type SbgError, clientError, toSbgError } from './errors';
import { offlineFetch, startOutbox } from '../../shared/outbox';
import { PICKED_COUNTRY_HEADER, pickedCountry } from './pickedCountry';
import { CACHED_AT_HEADER, cachedFetch } from '../../shared/readcache';
import { isBrowserOffline } from '../../shared/connectivity';
import { getLocale } from '../../shared/i18n';
import { firstGuess } from '../../shared/phone/dial';
import { countHeader } from '../../shared/counting';
import { startFaults } from '../../shared/faults';
import { startSteps, stepsSignedInAs, waitFor, wentWrong } from '../../shared/steps';

/** 2026-11-26 — the language the app speaks, on every call (read by the server's notifications: notifications.controller.ts). */
export const LANG_HEADER = 'x-sbg-lang';
/**
 * 2026-11-27 — and, in a language other than English, the country whose review of it the app reads its words in (the same
 * country shared/i18n asks version 2 for): the server lays that country's own words for a notice's phrases over version 1.
 */
export const WORDS_COUNTRY_HEADER = 'x-sbg-words-country';

/**
 * The two above, as they are now: on every call (the middleware below), and — 2026-12-08 — on every step the phone kept while
 * it had no signal, when it sends it later (startOutbox, and the driver app's own send before a shift ends), so the server
 * writes a refusal of a kept step in the reader's language as well. The queue sent neither, and was answered in English.
 * 2026-12-27 — and "do not count me", where they turned the counting off (shared/counting.ts).
 */
export function readerHeaders(): Record<string, string> {
  const locale = getLocale();
  return { [LANG_HEADER]: locale, ...(locale === 'en' ? {} : { [WORDS_COUNTRY_HEADER]: firstGuess() }), ...countHeader() };
}

/**
 * 2026-12-27 — an app starts counting how far people get in it (shared/steps.ts), the errors in it and how long people wait (shared/faults.ts): once,
 * as it opens, and never in a practice round (main.tsx).
 */
export function countSteps(config: SbgConfig): void {
  startSteps({ baseUrl: config.baseUrl, clientId: config.clientId, headers: readerHeaders });
  startFaults();
}

/**
 * How long somebody waits for the server's answer: every request that left the phone, by when its answer began to come. One that ran out of time is
 * the longest there is; one that never left (no signal) is no wait for us. A photo or a paper on its way up says how big it is and not how fast we are.
 */
export async function timedAnswer<T>(url: string, ask: () => Promise<T>, ranOut: () => boolean): Promise<T> {
  const came = /\/sbg\/media(\/|\?|$)/.test(url) ? null : waitFor('answer');
  try {
    const answer = await ask();
    came?.();
    return answer;
  } catch (e) {
    if (ranOut()) came?.(true);
    throw e;
  }
}

/**
 * Result envelope — a business failure is DATA, never an exception. Every call resolves to exactly one
 * of these; call sites branch on `error` instead of try/catch. This is the single divergence that lets
 * a low-literacy UI render an icon for a 402/409 the same way it renders a success.
 */
export interface Ok<T> {
  data: T;
  error: null;
  status: number;
  /** Set when the network could not be reached and this is what the phone last knew — see shared/readcache.ts. */
  cachedAt?: string;
}
export interface Err {
  data: null;
  error: SbgError;
  status: number;
}
export type Result<T> = Ok<T> | Err;

/** The raw openapi-fetch result shape (resolves for HTTP errors; rejects only on network/abort). */
type Raw<T> = { data?: T; error?: unknown; response: Response };

export interface SbgClientOptions {
  config: SbgConfig;
  session: Session;
  /** Override the trace-id generator (deterministic in tests). */
  traceId?: () => string;
  /** Override fetch (for tests / a custom transport). */
  fetch?: typeof fetch;
}

export interface SbgClient {
  /** The typed openapi-fetch client — call `client.GET('/v1/sbg/...', {...})`. */
  raw: Client<paths>;
  /**
   * Run a typed call through the envelope + resilience layer: injects auth/version/trace headers,
   * enforces the timeout, re-mints once on 401, and normalizes every outcome to a Result.
   */
  request<T>(fn: (raw: Client<paths>) => Promise<Raw<T>>): Promise<Result<T>>;
}

const HEX = '0123456789abcdef';
function defaultTraceId(): string {
  // Vary without Math.random dependency concerns; good enough for correlation, not security.
  let s = 'trc_';
  const seed = (typeof performance !== 'undefined' ? performance.now() : 0) * 1000;
  for (let i = 0; i < 16; i++) s += HEX[Math.floor((seed + i * 7.13) % 16)];
  return s;
}

export function createSbgClient(opts: SbgClientOptions): SbgClient {
  const { config, session } = opts;
  const genTrace = opts.traceId ?? defaultTraceId;
  const baseFetch = opts.fetch ?? fetch;

  // Per-request timeout — a hung socket on EDGE must not wedge the UI.
  const timeoutFetch: typeof fetch = async (input, init) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);
    try {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      return await timedAnswer(url, () => baseFetch(input as RequestInfo, { ...init, signal: controller.signal }), () => controller.signal.aborted);
    } finally {
      clearTimeout(timer);
    }
  };

  /**
   * …and then the outbox, OUTSIDE the timeout, so a request that ran out of time on a bad connection is
   * queued rather than lost. A timeout on EDGE is not a refusal, it is the network being what it is here.
   *
   * Wrapping at the fetch layer rather than at each call site is the whole reason this is one change and
   * not thirty: every custody write in every app becomes offline-capable without a line moving, and the
   * list of what may be queued stays in one readable place instead of being a property of whoever
   * remembered to ask for it.
   */
  // …and under it the read cache: a GET that cannot leave the phone is answered with what it last got back, marked
  // as such. Reads inside, writes outside — a queued write and a remembered read are two different promises.
  const transport = offlineFetch(cachedFetch(timeoutFetch, () => config.baseUrl), () => config.baseUrl);

  const headerMiddleware: Middleware = {
    async onRequest({ request }) {
      const token = await session.getToken();
      stepsSignedInAs(token);
      request.headers.set('Authorization', `Bearer ${token}`);
      request.headers.set('X-SBG-Client', config.clientId);
      request.headers.set('X-SBG-Trace-Id', genTrace());
      // The console's picked country, narrowing a member of staff's lists to one of their countries (pickedCountry.ts).
      const country = pickedCountry();
      if (country) request.headers.set(PICKED_COUNTRY_HEADER, country);
      // 2026-11-26 — the app's language, so the server says notices in it (the bell, and a phone's pushes once it subscribes).
      for (const [name, value] of Object.entries(readerHeaders())) request.headers.set(name, value);
      return request;
    },
  };

  const raw = createClient<paths>({ baseUrl: config.baseUrl, fetch: transport });
  raw.use(headerMiddleware);

  /**
   * …and keep whatever is already queued moving.
   *
   * Started HERE for the same reason the outbox is wrapped here: this is the one place that holds both
   * the API base and a way to get a token, and every app reaches it by a different route. `startOutbox`
   * keeps a single loop per page, so a second client replaces the drain rather than racing it.
   *
   * Guarded on `addEventListener` because this module is also constructed in the node test environment,
   * where there is no page to come back into focus.
   */
  if (typeof addEventListener === 'function') {
    startOutbox({ baseUrl: config.baseUrl, token: () => session.getToken(), headers: readerHeaders });
  }

  async function request<T>(fn: (c: Client<paths>) => Promise<Raw<T>>): Promise<Result<T>> {
    let outcome = await attempt(fn);
    // Re-mint once on 401: the middleware injects a fresh token on the retry via session.getToken().
    if (outcome.kind === 'http' && outcome.response.status === 401) {
      session.clear();
      outcome = await attempt(fn);
    }
    const answer = normalize<T>(outcome);
    // 2026-12-27 — by its code, on the step now on screen (shared/steps.ts): also what never reached the server, as no signal.
    if (answer.error) wentWrong(answer.error.code);
    return answer;
  }

  async function attempt<T>(fn: (c: Client<paths>) => Promise<Raw<T>>): Promise<Attempt<T>> {
    try {
      const r = await fn(raw);
      return { kind: 'http', data: r.data, error: r.error, response: r.response };
    } catch (e) {
      return { kind: 'thrown', error: e };
    }
  }

  return { raw, request };
}

type Attempt<T> = { kind: 'http'; data?: T; error?: unknown; response: Response } | { kind: 'thrown'; error: unknown };

function normalize<T>(a: Attempt<T>): Result<T> {
  if (a.kind === 'thrown') {
    const aborted = a.error instanceof Error && a.error.name === 'AbortError';
    // Reaching here means neither the outbox nor the read cache could answer: this call NEEDS a connection. When the
    // phone itself says the radio is off, it is said in those words rather than as a generic failure.
    const code = aborted ? 'TIMEOUT' : isBrowserOffline() ? 'OFFLINE' : 'NETWORK';
    return { data: null, error: clientError(code, String((a.error as Error)?.message ?? a.error)), status: 0 };
  }
  const status = a.response.status;
  if (status === 426) {
    return { data: null, error: clientError('CLIENT_OUTDATED', 'This app must be updated to continue.'), status };
  }
  if (a.error !== undefined || !a.response.ok) {
    return { data: null, error: toSbgError(a.error, status), status };
  }
  const cachedAt = a.response.headers.get(CACHED_AT_HEADER);
  return { data: (a.data ?? null) as T, error: null, status, ...(cachedAt ? { cachedAt } : {}) };
}
