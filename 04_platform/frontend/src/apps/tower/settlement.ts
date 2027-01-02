import type { MessageKey, Translate } from '../../shared/i18n';

/**
 * Paying the people the network owes — the state machine, and what a run actually did.
 *
 * The rule the whole screen rests on: NOTHING HERE MOVES MONEY. A run RAISES payouts, a payment rail
 * carries them, and only the rail's answer changes what the books say. In this sandbox that answer is a
 * person pressing Settle; in a live deployment it is the provider's callback; it is deliberately the
 * same door, so the console can never become a place where money is declared paid because somebody
 * pressed a button on a screen.
 */

export interface PayoutRow {
  payoutId: string;
  payeeDid?: string;
  /** 2027-01-02 — who it is for, by name: an id says nothing to whoever looks for it on a statement. */
  payeeName?: string;
  /** 2027-01-02 — what one of us said of it, waiting for a second person. */
  waitsFor?: 'paid' | 'failed' | 'back';
  amount?: number;
  currency?: string;
  day?: string;
  status: string;
  providerRef?: string;
  requestedBy?: { name: string };
  approvedBy?: { name: string };
  /** How it is paid — its country's way — and, by M-Pesa, the payee's own number it was raised to, masked. */
  way?: 'mpesa' | 'by_hand';
  destination?: { masked: string };
  /**
   * What it pays: a provider's earnings, or what a person is owed back from a load to their door they paid for first (2026-10-27),
   * or what a shop asked to take out of its balance (2026-12-15, E2).
   */
  owed?: 'payable.provider' | 'payable.person' | 'payable.agent';
  /** Our id for its request to a live rail: present once it went through M-Pesa itself, not a stand-in. */
  railRef?: string;
  /** What the rail left unsaid: no answer, a queue that timed out, a result not taken at its word. */
  railNote?: string;
  submittedAt?: string;
  /** 2026-12-16 — cancelled: stopped before it was sent, by the shop (its own take-out), SeeBuyGet staff, or three morning runs. */
  cancelledBy?: 'shop' | 'staff' | 'runs';
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * M-PESA IS WORKING ON IT: sent through M-Pesa itself, nothing unsaid, and less than a day ago. Its own result settles or
 * fails it, so the row offers staff nothing to press (the server would refuse a "failed" anyway). Once M-Pesa says it could
 * not tell, or a day passes in silence, one of us says what became of it, step by step (payoutSteps.ts).
 */
export function waitsForRail(row: Pick<PayoutRow, 'status' | 'railRef' | 'railNote' | 'submittedAt'>, now: number = Date.now()): boolean {
  if (row.status !== 'submitted' || !row.railRef || row.railNote) return false;
  const at = Date.parse(row.submittedAt ?? '');
  return Number.isFinite(at) && now - at < DAY_MS;
}

/**
 * 2027-01-02 — THE WAY INTO THE STEPS for what became of it (payoutSteps.ts), where there is something to say: one on its way that M-Pesa is not
 * answering by itself, one that was paid and may have come back, and one that waits for a second person. In place of three buttons of which one
 * press closed it. Nothing for any other state.
 */
export function payoutAsks(row: Pick<PayoutRow, 'status' | 'railRef' | 'railNote' | 'submittedAt' | 'waitsFor'>, now: number = Date.now()): { labelKey: MessageKey; primary: boolean } | null {
  if (row.status !== 'submitted' && row.status !== 'settled') return null;
  if (row.waitsFor) return { labelKey: 'tower.jn.panel', primary: true };
  if (row.status === 'settled') return { labelKey: 'tower.money.act.reverse', primary: false };
  return waitsForRail(row, now) ? null : { labelKey: 'tower.po.open', primary: true };
}

/**
 * HOW, under the payee: by M-Pesa to the number the payee set (masked), or by hand — staff pay it outside SeeBuyGet and
 * record the reference. Nothing for a payout raised before there were ways.
 */
export function payoutHow(row: Pick<PayoutRow, 'way' | 'destination'>, t: Translate): string | null {
  if (row.way === 'mpesa') return row.destination ? t('tower.money.how.mpesa', { number: row.destination.masked }) : t('tower.money.how.mpesaNoNumber');
  if (row.way === 'by_hand') return t('tower.money.how.byHand');
  return null;
}

/** The name the system's morning payout run raises under (MorningPayoutRun on the server). */
export const MORNING_RUN = 'SeeBuyGet morning run';

/**
 * WHO, under a payout's state: who raised it and, once it went to the rail, who approved it — two different members of
 * staff, or the morning run and one member of staff. A raised one says plainly that somebody else approves it, so the
 * person who raised it is not left wondering why the button refuses them.
 */
export function payoutWho(row: Pick<PayoutRow, 'status' | 'requestedBy' | 'approvedBy'>, t: Translate): string | null {
  if (row.approvedBy) return t('tower.money.who.approved', { raised: row.requestedBy?.name ?? '—', approved: row.approvedBy.name });
  // Raised by the system every morning (2026-10-27: "Morning run, one approves"): one member of staff approves it.
  if (row.status === 'requested' && row.requestedBy?.name === MORNING_RUN) return t('tower.money.who.morning');
  if (row.status === 'requested' && row.requestedBy) return t('tower.money.who.raised', { name: row.requestedBy.name });
  return null;
}

/** The system's morning run for one company: the hour it raises at, and the day it last did (its own clock's). */
export interface MorningRun {
  at: string;
  lastRanOn: string | null;
}

/** Over the payouts: the system raises this run every morning, and when it last did — staff see whether six o'clock came. */
export function morningRunLine(run: MorningRun | null, t: Translate): string | null {
  if (!run) return null;
  return run.lastRanOn ? t('tower.money.morning.ran', { at: run.at, day: run.lastRanOn }) : t('tower.money.morning.notYet', { at: run.at });
}

export type PayoutAction = 'submit' | 'fail';

/**
 * THE ONE HONEST NEXT STEP for each state, and never more than one path forward.
 *
 * A payout that has been raised can only be handed to the rail. What became of one the rail has, or of one
 * that was paid, is no press of a button: 2027-01-02 — it is said step by step (payoutAsks above).
 *
 * A state this build has never heard of gets NO buttons: offering an action against a status we cannot
 * reason about is how somebody advances a payment nobody understands.
 */
export const PAYOUT_ACTIONS: Record<string, Array<{ action: PayoutAction; labelKey: MessageKey; tone?: 'danger'; reasonKey?: MessageKey }>> = {
  requested: [{ action: 'submit', labelKey: 'tower.money.act.submit' }],
  submitted: [],
  settled: [],
  failed: [],
  reversed: [],
  // 2026-12-16 — stopped before it was sent: nothing went, so nothing is left to do with it.
  cancelled: [],
};

/**
 * 2026-12-15 (E2) — the next steps for this payout. A shop's take-out still only raised may also be REFUSED by staff before it is
 * handed over: the shop asked for it itself, and a refusal puts it straight back into its balance (said on the shop's bell).
 */
export function payoutActionsFor(row: { status: string; owed?: string }): Array<{ action: PayoutAction; labelKey: MessageKey; tone?: 'danger'; reasonKey?: MessageKey }> {
  const steps = PAYOUT_ACTIONS[row.status] ?? [];
  if (row.owed === 'payable.agent' && row.status === 'requested') return [...steps, { action: 'fail', labelKey: 'tower.money.act.refuseTakeOut', tone: 'danger', reasonKey: 'tower.money.reason.refusedTakeOut' }];
  return steps;
}

/**
 * The colour a state is read in. Nothing is green until the money has actually left. 2026-12-16 — a cancelled payout is quiet, never
 * a warning: it was stopped before it was sent, which is no failure.
 */
export function payoutTone(status: string): 'ok' | 'warn' | 'info' | 'quiet' {
  if (status === 'settled') return 'ok';
  if (status === 'cancelled') return 'quiet';
  if (status === 'failed' || status === 'reversed') return 'warn';
  if (status === 'submitted') return 'info';
  return 'quiet';
}

const CANCELLED_BY: Record<NonNullable<PayoutRow['cancelledBy']>, MessageKey> = {
  shop: 'tower.money.cancelledBy.shop',
  staff: 'tower.money.cancelledBy.staff',
  runs: 'tower.money.cancelledBy.runs',
};

/**
 * 2026-12-17 (y6) — A PAYOUT'S STATE IN WORDS. A shop's take-out the shop called back reads "Called back by the shop", the word the shop
 * itself reads on its button and bell; every other payout reads its state as it always did ("Cancelled" where staff or the runs
 * stopped it).
 */
export function payoutStateWord(row: Pick<PayoutRow, 'status' | 'cancelledBy' | 'owed'>, t: Translate): string {
  if (row.status === 'cancelled' && row.cancelledBy === 'shop' && row.owed === 'payable.agent') return t('tower.money.state.calledBack');
  return t(`tower.money.state.${row.status}` as never);
}

/** 2026-12-16 — under a cancelled payout: who stopped it before it was sent, in the reader's words. Nothing for any other state. */
export function payoutCancelledLine(row: Pick<PayoutRow, 'status' | 'cancelledBy'>, t: Translate): string | null {
  if (row.status !== 'cancelled') return null;
  return t(CANCELLED_BY[row.cancelledBy ?? 'staff'] ?? 'tower.money.cancelledBy.staff');
}

export interface RunResult {
  day?: string;
  raised?: unknown[];
  skipped?: Array<{ payeeDid?: string; reason?: string }>;
}

/**
 * What a run DID — and, above all, who it skipped and why.
 *
 * A run that quietly pays four of six people is how somebody discovers on Friday that they have not been
 * paid since Tuesday. So the skipped are named in the same sentence as the raised, and a run that raised
 * nothing at all says so rather than reporting a cheerful zero.
 */
export function runSummary(result: RunResult, t: Translate): string {
  const raised = result.raised?.length ?? 0;
  const skipped = result.skipped ?? [];
  const head = raised
    ? t('tower.money.runRaised', { n: raised, day: result.day ?? '' })
    : t('tower.money.runRaisedNone', { day: result.day ?? '' });
  if (!skipped.length) return head;
  const who = skipped.map((s) => `${(s.payeeDid ?? '?').slice(0, 12)}… — ${s.reason ?? '?'}`).join('; ');
  return `${head} ${t('tower.money.runSkipped', { n: skipped.length, who })}`;
}

/* ------------------------------------------------------- and the money coming IN -- */

/**
 * A top-up or prepayment somebody has asked to make.
 *
 * The inbound mirror of PayoutRow, and it rests on the same rule read backwards: **nothing on this screen
 * creates money either.** A shop asks, a payment provider confirms, and only the confirmation moves the
 * books. Before 2026-09-22 the shop's own app created the entry, which made the held-cash figure at the
 * top of this screen a claim by the party who benefits from it.
 */
export interface FundingRow {
  fundingId: string;
  payerKind?: string;
  payerDid?: string;
  /** The shop or store by NAME. The console's standing rule: never an id where a name belongs. */
  payerName?: string;
  amount?: number;
  /** What actually arrived. Differs from `amount` when somebody paid less than they said they would. */
  confirmedAmount?: number;
  currency?: string;
  status: string;
  reference?: string;
  provider?: string;
  providerRef?: string;
  openedAt?: string;
  fee?: number;
}

/**
 * 2026-11-01 — A PAYBILL PAYMENT HELD UNTIL IT IS CHECKED: M-Pesa's notice proves only where it came from, so it is asked
 * about; one M-Pesa would not confirm waits here for a person who reads the statement.
 */
export interface HeldRow {
  id: string;
  payment: { provider?: string; providerRef?: string; reference?: string; amount?: number; currency?: string; payerLabel?: string; paidAt?: string };
  at?: string;
  fundingId?: string;
  askedAt?: string;
  askFailed?: string;
  answer?: { at: string; paid: boolean; words: string };
}

/** Where the check stands, in words: being asked, asked and not yet answered, could not ask, or what M-Pesa answered. */
export function heldLine(row: HeldRow, t: Translate): string {
  if (row.answer) return t('tower.money.in.held.answered', { words: row.answer.words });
  if (row.askFailed) return t('tower.money.in.held.askFailed', { why: row.askFailed });
  if (row.askedAt) return t('tower.money.in.held.asked');
  return t('tower.money.in.held.asking');
}

export type FundingAction = 'confirm' | 'simulate' | 'expire' | 'reverse';

/**
 * THE ONE HONEST NEXT STEP, inbound.
 *
 * A request still waiting can be confirmed from a statement (a person naming a line they can point at),
 * stood in for by the sandbox's provider, or closed because nobody paid it. A confirmed payment can only
 * be reversed, because money that arrived and went back is a new fact rather than an undo.
 *
 * There is deliberately no "mark it paid". Both confirm paths demand a provider reference — without one
 * this console would be a place where money is created because somebody pressed a button, which is the
 * arrangement the funding rail exists to end.
 */
export const FUNDING_ACTIONS: Record<string, Array<{ action: FundingAction; labelKey: MessageKey; tone?: 'danger'; reasonKey?: MessageKey; needsRef?: boolean }>> = {
  awaiting: [
    { action: 'confirm', labelKey: 'tower.money.in.act.confirm', needsRef: true },
    { action: 'simulate', labelKey: 'tower.money.in.act.simulate', needsRef: true },
    { action: 'expire', labelKey: 'tower.money.in.act.expire', tone: 'danger', reasonKey: 'tower.money.in.reason.expired' },
  ],
  confirmed: [{ action: 'reverse', labelKey: 'tower.money.in.act.reverse', tone: 'danger', reasonKey: 'tower.money.in.reason.reversed' }],
  failed: [],
  expired: [],
  reversed: [],
};

/** The colour a state is read in. Nothing is green until a rail has confirmed the payment. */
export function fundingTone(status: string): 'ok' | 'warn' | 'info' | 'quiet' {
  if (status === 'confirmed') return 'ok';
  if (status === 'failed' || status === 'reversed') return 'warn';
  if (status === 'awaiting') return 'info';
  return 'quiet';
}

/**
 * What a confirmed payment actually says, in one line.
 *
 * Three facts belong together and are useless apart: what arrived, what the rail took, and — when they
 * differ — what was asked for. A shop that asked for 5,000 and paid 500 is the case this line exists to
 * make visible; showing only the asked-for amount is how a half-paid top-up looks settled.
 */
export function fundingLine(row: FundingRow, t: Translate): string {
  const money = (n?: number) => `${row.currency ?? ''} ${(n ?? 0).toFixed(2)}`.trim();
  if (row.status !== 'confirmed' && row.status !== 'reversed') return t('tower.money.in.asked', { amount: money(row.amount) });
  const parts = [t('tower.money.in.arrived', { amount: money(row.confirmedAmount) })];
  if (row.fee) parts.push(t('tower.money.in.fee', { amount: money(row.fee) }));
  if (row.confirmedAmount != null && row.amount != null && Math.abs(row.confirmedAmount - row.amount) > 0.001) {
    parts.push(t('tower.money.in.short', { amount: money(row.amount) }));
  }
  return parts.join(' · ');
}
