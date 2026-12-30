import { ibanIn } from '../../foundation/payouts/iban';
import { PAY_WAY_PAUSE_MS } from './carrier.types';
import { readPayCode } from './pay-code';
import { refused } from './notice-words/refuse';
import { said, type Shown } from './notice-words/say';

/** Somebody's own number or code, where others pay them straight: a carrier where we only match, or whoever sells in a chat. Never ours. */
export interface PayWay {
  payTo?: string;
  code?: string;
  /** The name the payer's app will say, read off the code. */
  payee?: string;
  pausedUntil?: string;
  /** What was shown last, before this change: going back to it needs no wait. */
  before?: string;
  /** The name that went with `before`, and whether its owner took it away themselves: then nobody is shown it again while this one waits. */
  beforePayee?: string;
  beforeGone?: true;
}

export type PayWayShown = { payTo?: string; payCode?: string; payee?: string; payPausedUntil?: string };

/** What a payer is shown now: the number, the code and the name their app will say — or, just changed, from when. */
export function payWayShown(w: PayWay | undefined, now: number): PayWayShown {
  if (!w || (!w.payTo && !w.code)) return {};
  if (w.pausedUntil && now < Date.parse(w.pausedUntil)) return { payPausedUntil: w.pausedUntil };
  return { ...(w.payTo ? { payTo: w.payTo } : {}), ...(w.code ? { payCode: w.code } : {}), ...(w.code && w.payee ? { payee: w.payee } : {}) };
}

/**
 * WHAT A BUYER PAYS ON, today: as above, but while a change waits the one shown before it, so that nobody stands at a counter with nothing
 * to pay on. Not one its owner took away: that one is no longer theirs to be paid on.
 */
export function payWayMeanwhile(w: PayWay | undefined, now: number): PayWayShown {
  const shown = payWayShown(w, now);
  if (!shown.payPausedUntil || !w?.before || w.beforeGone) return shown;
  const [payTo, code] = JSON.parse(w.before) as [string, string];
  return { ...(payTo ? { payTo } : {}), ...(code ? { payCode: code } : {}), ...(code && w.beforePayee ? { payee: w.beforePayee } : {}) };
}

const print = (w: { payTo?: string; code?: string } | undefined): string | undefined => (w && (w.payTo || w.code) ? JSON.stringify([w.payTo ?? '', w.code ?? '']) : undefined);

/**
 * A NUMBER OR A CODE SET OR CHANGED BY ITS OWNER. A code is read first: one for another country, another money or a single payment is
 * refused in words, and so is an IBAN with a letter mistyped, which no bank would pay. The first one is shown at once; a change waits a day, but for going back to the one shown before. Undefined: nothing changed.
 */
export function payWayChanged(was: PayWay | undefined, input: { payTo?: string; code?: string }, where: { country: string; currency: string; countrySaid: Shown }, now: number): PayWay | undefined {
  const payTo = input.payTo === undefined ? was?.payTo : input.payTo.trim() || undefined;
  if (payTo && payTo !== was?.payTo && ibanIn(payTo) === 'wrong') throw refused('VALIDATION_FAILED', said('refuse.payWay.iban'), { field: 'payTo' });
  let code = was?.code;
  let payee = was?.payee;
  if (input.code !== undefined) {
    code = payee = undefined;
    if (input.code.trim()) {
      const read = readPayCode(input.code, where);
      if ('refusal' in read) throw refused('VALIDATION_FAILED', read.refusal, { field: 'code' });
      ({ code, payee } = read);
    }
  }
  const next = print({ payTo, code });
  if (next === print(was)) return undefined;
  // What payers were shown last: the one before this change — or, where that one still waited, the one before it.
  const kept = !!was && !!print(was) && !(was.pausedUntil && now < Date.parse(was.pausedUntil));
  const shown = kept ? print(was) : was?.before;
  const shownPayee = kept ? was?.payee : was?.beforePayee;
  const gone = shown !== undefined && !kept && (was?.beforeGone || !print(was));
  const pausedUntil = next && shown && next !== shown ? new Date(now + PAY_WAY_PAUSE_MS).toISOString() : undefined;
  return { ...(payTo ? { payTo } : {}), ...(code ? { code } : {}), ...(payee ? { payee } : {}), ...(pausedUntil ? { pausedUntil } : {}), ...(shown ? { before: shown } : {}), ...(shown && shownPayee ? { beforePayee: shownPayee } : {}), ...(gone ? { beforeGone: true as const } : {}) };
}
