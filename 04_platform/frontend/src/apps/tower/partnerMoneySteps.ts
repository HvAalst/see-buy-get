import type { components } from '../../lib/sbg/schema';
import type { AccountStaffView } from './partnerAccounts';
import type { StepState } from './GuidedSteps';

/**
 * 2027-01-01 — A PARTNER'S BANK ACCOUNT AND ITS PAYMENT KEY, STEP BY STEP (the owner: "continue with partner bank account and payment key"):
 * whose turn it is at each step, worked out from what the server has. Four people take part, the partner's own and two of ours, and none of
 * them saw what the others still had to do: the account was checked on one page, the key put in on another, Mollie connected in a third app.
 */
export const MONEY_STEPS = ['given', 'check', 'second', 'counters', 'key', 'live', 'fee'] as const;
export type MoneyStep = (typeof MONEY_STEPS)[number];

export type PayAccount = components['schemas']['PaymentAccountView'];
/** What says where a key stands, of what the server sends of a payment account. */
type KeyStand = Pick<PayAccount, 'keyEnds' | 'keyBy' | 'keyAt' | 'keyFrom' | 'keyMine' | 'keyTest' | 'liveBy' | 'opensHolder' | 'opensEnds' | 'opensSame' | 'next'>;

export interface MoneyFacts {
  account: AccountStaffView;
  pay: PayAccount;
}

/** A partner that sells its own trips where we only match is paid by the sender itself: no payment of its own goes through us. */
export const ownTrips = (f: MoneyFacts): boolean => f.account.wanted === 'optional';

/** Real money goes from a sender into the partner's own account: connected, its own company's, live, and able to take payments. */
export function collectWorks(pay: PayAccount): boolean {
  const c = pay.collect;
  return Boolean(c?.connected && !c.lostAt && !c.testmode && !c.needsRegistration && c.canReceivePayments !== false && c.sameCompany !== 'no');
}

/**
 * Whether an account can be the one its payment key opens: that key pays only from an account at the provider itself. Read from the name of the
 * bank as the company wrote it, so it is said as a warning and stops nobody.
 */
export const keptAtProvider = (bankName: string, provider: PayAccount['payoutProvider']): boolean => provider !== 'revolut' || /revolut|револют/i.test(bankName);

/** The key that has to be switched on: a newer one beside the one in use, or the only one there is. */
export interface KeyFacts {
  ends: string;
  by: string;
  at: string;
  from?: 'partner' | 'staff';
  mine?: boolean;
  opensHolder?: string;
  opensEnds?: string;
  opensSame?: 'yes' | 'no' | 'unknown';
}
export function waitingKey(pay: KeyStand): KeyFacts | null {
  if (pay.next) return pay.next;
  if (!pay.keyEnds || pay.keyTest || pay.liveBy) return null;
  return keptKey(pay);
}
/** The key that is kept, whatever it is for; null where there is none. */
export const keptKey = (pay: KeyStand): KeyFacts | null =>
  pay.keyEnds ? { ends: pay.keyEnds, by: pay.keyBy ?? '', at: pay.keyAt ?? '', from: pay.keyFrom, mine: pay.keyMine, opensHolder: pay.opensHolder, opensEnds: pay.opensEnds, opensSame: pay.opensSame } : null;

export interface MoneyStepRow {
  key: MoneyStep;
  state: StepState;
}

export function moneySteps(f: MoneyFacts): MoneyStepRow[] {
  const { waiting, current, wanted } = f.account;
  const { pay } = f;
  const asked = wanted === 'needed';
  const trips = ownTrips(f);
  const key = waitingKey(pay);
  const before: StepState = current ? 'done' : asked ? 'todo' : 'skip';
  const own: Record<MoneyStep, StepState | 'go'> = {
    given: waiting || current ? 'done' : asked ? 'waits' : 'skip',
    check: !waiting ? before : waiting.firstBy ? 'done' : 'go',
    second: !waiting ? before : !waiting.firstBy ? 'todo' : waiting.firstMine || waiting.bothContacts ? 'waits' : 'go',
    // Its own people connect it; what is missing on its record is ours to put right.
    counters: trips || !pay.collectProvider ? 'skip' : collectWorks(pay) ? 'done' : pay.collect?.needsRegistration ? 'go' : 'waits',
    // The account comes first: until it is given, nothing says whether a key opens the right one.
    key: trips || !pay.payoutProvider ? 'skip' : pay.keyEnds && !pay.keyTest ? 'done' : asked && !waiting && !current ? 'todo' : 'go',
    live: trips || !pay.payoutProvider ? 'skip' : key ? (key.mine ? 'waits' : 'go') : pay.liveBy ? 'done' : 'todo',
    fee: trips ? 'skip' : pay.feePct != null ? 'done' : 'go',
  };
  let found = false;
  return MONEY_STEPS.map((k) => {
    const s = own[k];
    if (s !== 'go') return { key: k, state: s };
    if (found) return { key: k, state: 'todo' as const };
    found = true;
    return { key: k, state: 'now' as const };
  });
}

/** What a colleague did the first part of, and the reader can finish: it goes before anything else. */
export function waitsForMe(f: MoneyFacts): MoneyStep | null {
  const w = f.account.waiting;
  if (w?.firstBy && !w.firstMine && !w.bothContacts) return 'second';
  if (w && !w.firstBy) return 'check';
  const key = waitingKey(f.pay);
  return key && !key.mine && !ownTrips(f) ? 'live' : null;
}

/**
 * The step the steps open at: what waits for the reader; then the account that nobody gave yet, since everything after it rests on it; then the
 * first to be done, what waits for somebody else, else the last.
 */
export function moneyStepToOpen(steps: MoneyStepRow[], f: MoneyFacts): MoneyStep {
  const none = steps.find((s) => s.key === 'given')?.state === 'waits';
  return waitsForMe(f) ?? (none ? 'given' : undefined) ?? steps.find((s) => s.state === 'now')?.key ?? steps.find((s) => s.state === 'waits')?.key ?? 'fee';
}

/** The hour of the day, on the world's clock, that a partner's shops, hubs and drivers are paid (the server's PAYOUT_HOUR_UTC). */
export const PAYOUT_HOUR_UTC = 15;
/** The next time that is, from now. */
export function nextPayout(now: number = Date.now()): string {
  const at = new Date(now);
  at.setUTCHours(PAYOUT_HOUR_UTC, 0, 0, 0);
  if (at.getTime() <= now) at.setUTCDate(at.getUTCDate() + 1);
  return at.toISOString();
}
