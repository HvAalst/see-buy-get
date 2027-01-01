import { t } from '../../../shared/i18n';
export { wordsFirst } from '../../../shared/learn/practice-words';
import type { SettlementRow } from '../../../shared/carrierPay';
import type { PracticeAnswer, PracticeCall, PracticeLesson } from '../../../shared/learn/practice-boot';
import { exampleAt, exampleDay, practiceCountry, practiceCurrency } from '../../../shared/learn/practice-examples';
import type { PartnerOwedRow, PartnerWork } from '../../../shared/partnerOwed';
import type { Membership, PartnerMe, PartnerMollie, PartnerMoney, PartnerOffice, PartnerOwed, PartnerPayouts, PartnerStatements } from '../api';
import { PAYS, SIZES, type CarrierAccounts, type CarrierFee, type CarrierPermit, type CarrierPrices, type HandAccount, type Pay, type Size } from '../carrier';
import { exampleBank } from './bank-world';
import { exampleMail, noMail } from './mail-world';
import { PRACTICE_PARTNER_ID } from './boot';

/**
 * 2026-12-29 — THE EXAMPLE WORLDS OF THE PARTNER APP'S TWO PRACTICE ROUNDS: what SeeBuyGet's server would have said, for an example
 * company the reader is invited to. It answers the real Partner app (shared/learn/practice-boot.ts puts it in the server's place), so
 * each answer has the shape the server's own has. Nothing here is kept beyond the page, and nothing is sent or paid anywhere.
 *
 * `carrier`: a company that sells its own trips, where we only match. It starts with nothing set. It sets its prices, asks for the
 * permission, says where senders pay it — and then two weeks have gone by: the staff said yes, a first week was paid and a second is to
 * be paid, one hand says its money never came, and one shop says it handed over the cash it held.
 * `partner`: a company that does the work for companies of ours, with what it owes, its payouts and its money to read, and the account it
 * keeps for that money alone (bank-world.ts).
 *
 * The examples are in the money and the country of whoever practises (the address says them; a name never). Their numbers and
 * references are ones nobody has.
 */

/** The first figure an example price is made of, in each money: a small parcel to a shop nearby is twenty of them. */
const UNIT: Record<string, number> = { KES: 10, ETB: 10, UGX: 300, TZS: 250, RWF: 100, EUR: 0.25, BGN: 0.5, RON: 1 };
export const exampleUnit = (currency: string): number => UNIT[currency] ?? UNIT.KES;
const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Example prices, for the reader to type: the four sizes near, and the four farther. */
export function examplePrices(currency: string): { near: number[]; far: number[] } {
  const u = exampleUnit(currency);
  return { near: [20, 26, 36, 60].map((n) => round2(n * u)), far: [30, 40, 56, 90].map((n) => round2(n * u)) };
}
/** What the example company pays for each step: filled in already, so the reader types prices only. */
const STEP_UNITS: Record<Pay, number> = { takeIn: 3, handover: 1, shelving: 1, release: 2, bagLoad: 2 };

export const SHOP_ONE = 'did:practice:shop-one';
export const SHOP_TWO = 'did:practice:shop-two';
export const HUB = 'did:practice:hub';
export const DRIVER = 'did:practice:driver';
/** The first week's payment the driver says never came, and the cash the second shop says it handed over. */
export const DENIED = 'cs_practice_denied';
export const HANDED = 'cs_practice_handed';
/** What SeeBuyGet charges the example carrier of each price. */
export const FEE_PCT = 10;
const PAY_DAYS = 7;

/** The countries of the example rounds where counters are paid into the partner's own Mollie account. */
export const COUNTER_COUNTRIES = ['NL', 'BG', 'RO'];

const refuse = (status: number, code: string, detail: string): PracticeAnswer => ({ refuse: { status, code, detail } });

const kindOf = (id: string): PartnerOwedRow['payeeKind'] => (id === HUB ? 'hub' : id === DRIVER ? 'driver' : 'shop');
const names = (): Record<string, string> => ({
  [SHOP_ONE]: t('partner.practice.world.shopOne'),
  [SHOP_TWO]: t('partner.practice.world.shopTwo'),
  [HUB]: t('partner.practice.world.hub'),
  [DRIVER]: t('partner.practice.world.driver'),
});

/** How many days ago this week's Sunday was: a week runs Sunday to Saturday, as the server counts it. */
const sundayAgo = (now: number): number => new Date(now).getUTCDay();

type Answer = PracticeLesson['answer'];

/** What both kinds of company share: the invitation, the session, the office, and everything a round does not open. */
function company(asked: URLSearchParams, name: () => string, inside: (call: PracticeCall, path: string) => PracticeAnswer | null): Answer {
  const country = practiceCountry(asked);
  const currency = practiceCurrency(asked);
  let state: 'invited' | 'joined' | 'declined' = 'invited';

  const office = (): PartnerOffice => ({ company: t('partner.practice.world.office'), phone: '+000 000 0000', email: 'office@example.com' });
  const membership = (): Membership => ({ memberId: 'mem_practice', entityId: PRACTICE_PARTNER_ID, name: name(), country, state: state === 'joined' ? 'joined' : 'invited', office: office() });
  const me = (): PartnerMe => ({ entityId: PRACTICE_PARTNER_ID, name: name(), country, currency, memberName: t('partner.practice.world.you'), office: office(), contact: t('partner.practice.world.contact') });

  return (call) => {
    const { method } = call;
    const path = decodeURIComponent(call.path);
    // The live view is not opened in a round: nothing would come down it.
    if (path === '/v1/sbg/live') return refuse(403, 'FORBIDDEN', '');
    if (method === 'GET' && path === '/v1/sbg/partner/mine') return { data: { items: state === 'declined' ? [] : [membership()] } };
    if (method === 'POST' && path === '/v1/sbg/partner/invitations/mem_practice/accept') {
      state = 'joined';
      return { status: 201, data: membership() };
    }
    if (method === 'POST' && path === '/v1/sbg/partner/invitations/mem_practice/decline') {
      state = 'declined';
      return { status: 201, data: { declined: true } };
    }
    if (state !== 'joined') return null;
    if (method === 'POST' && path === `/v1/sbg/partner/${PRACTICE_PARTNER_ID}/session`) return { status: 201, data: { token: { access_token: 'practice', expires_in: 3600 }, partner: me() } };
    if (method === 'GET' && path === '/v1/sbg/partner/me') return { data: me() };
    if (method === 'GET' && path === '/v1/sbg/notifications/inbox') return { data: { items: [], unread: 0, total: 0 } };
    // No invoices are made for an example company: the card about them stays away, as it does where a country makes none.
    if (method === 'GET' && path === `/v1/sbg/self-billing/partner/${PRACTICE_PARTNER_ID}`) return { data: { on: false, details: {}, invoices: [] } };
    return inside(call, path);
  };
}

/* ------------------------------------------------------------------ sells its own trips -- */

/** The figures a request gives for these keys, none below nothing — or null where one is not a figure. */
function figures<K extends string>(from: unknown, keys: readonly K[]): Record<K, number> | null {
  const of = (from ?? {}) as Record<string, unknown>;
  const out = keys.map((k) => [k, Number(of[k])] as const);
  return out.every(([, n]) => Number.isFinite(n) && n >= 0) ? (Object.fromEntries(out) as Record<K, number>) : null;
}

export function carrierWorld(asked: URLSearchParams): Answer {
  const country = practiceCountry(asked);
  const currency = practiceCurrency(asked);
  const u = exampleUnit(currency);
  const carrierName = () => t('partner.practice.world.carrier');
  const opened = Date.now();
  const back = sundayAgo(opened);
  /** A day of the week that is over, or the one before it (`ago` 1 or 2), counted from its Sunday. */
  const dayOf = (ago: number, day: number): string => exampleDay(day - back - 7 * ago, opened);
  const at = (day: string, hour = '10'): string => `${day}T${hour}:00:00.000Z`;

  let set: Pick<CarrierPrices, 'near' | 'far' | 'cashLimit' | 'setAt'> | null = null;
  let pays = Object.fromEntries(PAYS.map((k) => [k, round2(STEP_UNITS[k] * u)])) as Record<Pay, number>;
  let way: { payTo?: string; code?: string; setAt: string } | null = null;
  let askedAt: string | null = null;
  /** Where senders pay it was said after the permission was asked: what the round waits with for the two weeks to go by. */
  let wayAfter = false;
  let gone = false;
  let nextPaid = 1;
  // It need not have an account for this money alone; it can go through giving one.
  const bank = exampleBank({ name: carrierName, currency, unit: u, opened, confirmed: false, hands: { one: () => names()[SHOP_ONE], two: () => names()[SHOP_TWO] }, seller: () => t('partner.practice.world.seller') });

  /** One payment between the company and a hand, as the server lists it. */
  const payment = (p: Partial<SettlementRow> & Pick<SettlementRow, 'settlementId' | 'payeeId' | 'amount' | 'state' | 'saidAt'>, week: number): SettlementRow => ({
    carrierEntityId: PRACTICE_PARTNER_ID,
    carrierName: carrierName(),
    payeeKind: kindOf(p.payeeId),
    name: names()[p.payeeId],
    currency,
    from: 'carrier',
    steps: 8,
    earned: p.amount,
    cash: 0,
    firstDay: dayOf(week, 1),
    lastDay: dayOf(week, 5),
    way: 'phone',
    ...p,
  });
  let payments: SettlementRow[] = [];
  /** What each hand is owed for the week that is over, until it is said to be paid. */
  const due = new Map<string, { earned: number; cash: number; steps: number }>();

  /** Two weeks later: the staff said yes, trips were sold, the first week was paid and the second is to be paid. */
  const goBy = () => {
    gone = true;
    due.set(SHOP_ONE, { earned: round2(36 * u), cash: round2(10 * u), steps: 14 });
    due.set(HUB, { earned: round2(20 * u), cash: 0, steps: 10 });
    due.set(DRIVER, { earned: round2(44 * u), cash: 0, steps: 4 });
    const paidOn = at(dayOf(1, 1));
    payments = [
      payment({ settlementId: HANDED, payeeId: SHOP_TWO, amount: round2(18 * u), from: 'hand', reference: 'EX-4401', state: 'said', saidAt: exampleAt(-120, opened), earned: round2(12 * u), cash: round2(30 * u), steps: 9 }, 1),
      payment({ settlementId: DENIED, payeeId: DRIVER, amount: round2(30 * u), reference: 'EX-3303', state: 'not_received', saidAt: paidOn, answeredAt: exampleAt(-24 * 60, opened), note: t('partner.practice.world.notCome'), stopsOn: exampleDay(6, opened), steps: 3 }, 2),
      payment({ settlementId: 'cs_practice_hub', payeeId: HUB, amount: round2(14 * u), way: 'cash', reference: 'EX-3302', state: 'received', saidAt: paidOn, answeredAt: at(dayOf(1, 2)), steps: 7 }, 2),
      payment({ settlementId: 'cs_practice_shop', payeeId: SHOP_ONE, amount: round2(22 * u), reference: 'EX-3301', state: 'received', saidAt: paidOn, answeredAt: at(dayOf(1, 2)), steps: 11 }, 2),
    ];
  };
  /** After each act: once all three are done, the two weeks go by, and the app reads them in the same breath. */
  const maybeGone = () => {
    if (!gone && askedAt && set && wayAfter) goBy();
  };

  const permit = (): CarrierPermit => ({
    entityId: PRACTICE_PARTNER_ID,
    name: carrierName(),
    country,
    state: gone ? 'given' : askedAt ? 'asked' : 'none',
    sells: gone,
    pauses: [],
    possible: true,
    missing: gone ? [] : [...(set ? [] : [{ key: 'carrier_prices', met: false, label: '' }]), ...(askedAt ? [] : [{ key: 'carrier_agreed', met: false, label: '' }])],
    ...(askedAt ? { askedAt, agreedAt: askedAt } : {}),
    ...(gone ? { givenAt: at(dayOf(2, 0)), terms: { feePct: FEE_PCT, arrivals: false } } : {}),
  });

  const prices = (): CarrierPrices => ({
    currency,
    ...(set ? { near: set.near, far: set.far, ...(set.cashLimit ? { cashLimit: set.cashLimit } : {}), setAt: set.setAt, setBy: t('partner.practice.world.you') } : {}),
    nearKm: 25,
    pays,
    paysSet: true,
    payWay: way ? { ...(way.payTo ? { payTo: way.payTo } : {}), ...(way.code ? { code: way.code } : {}), setAt: way.setAt, setBy: t('partner.practice.world.you') } : {},
  });

  /** The numbers two of them asked to be paid on; the hub has set none yet, which the screen says: it was paid in cash before. */
  const PAY_ON = new Map([
    [SHOP_ONE, '+000 000 0001'],
    [DRIVER, '+000 000 0002'],
  ]);
  const NOTHING = { amount: 0, steps: 0, earned: 0, cash: 0 };
  const accountOf = (id: string): HandAccount => {
    const d = due.get(id);
    const open = payments.filter((p) => p.payeeId === id && (p.state === 'said' || p.state === 'not_received')).sort((a, b) => a.saidAt.localeCompare(b.saidAt))[0];
    // The second shop took a sender's cash this week and has earned nothing yet: it holds it for the company.
    const holds = round2(6 * u);
    return {
      carrierEntityId: PRACTICE_PARTNER_ID,
      carrierName: carrierName(),
      payeeId: id,
      payeeKind: kindOf(id),
      name: names()[id],
      currency,
      due: d ? { amount: round2(d.earned - d.cash), steps: d.steps, earned: d.earned, cash: d.cash, firstDay: dayOf(1, 1), lastDay: dayOf(1, 6) } : NOTHING,
      running: id === SHOP_TWO ? { amount: -holds, steps: 1, earned: 0, cash: holds, firstDay: exampleDay(0, opened), lastDay: exampleDay(0, opened) } : NOTHING,
      // Whoever set no number has no day yet: the days to pay start when it does (E14).
      ...(d && PAY_ON.has(id) ? { payBy: dayOf(1, 6 + PAY_DAYS) } : {}),
      overdue: false,
      ...(d && PAY_ON.has(id) ? { payOn: PAY_ON.get(id) } : {}),
      // None set: asked for one in its own app the morning the week was over, as a real one is.
      ...(d && !PAY_ON.has(id) ? { waitsForNumber: true, numberAskedAt: at(dayOf(0, 0), '06') } : {}),
      ...(open ? { open } : {}),
    };
  };
  const accounts = (): CarrierAccounts => {
    const hands = gone ? [DRIVER, SHOP_ONE, HUB, SHOP_TWO].map(accountOf).filter((h) => h.open || h.due.steps > 0 || h.running.steps > 0) : [];
    const toPay = hands.filter((h) => h.due.amount > 0.005);
    return {
      currency,
      payDays: PAY_DAYS,
      toPay: round2(toPay.reduce((s, h) => s + h.due.amount, 0)),
      toPayHands: toPay.length,
      cashOut: round2(hands.reduce((s, h) => s + h.due.cash + h.running.cash, 0)),
      overdue: 0,
      overdueHands: 0,
      hands,
      history: [...payments].sort((a, b) => b.saidAt.localeCompare(a.saidAt)),
    };
  };

  const fee = (): CarrierFee => ({ currency, feePct: FEE_PCT, counting: gone ? round2(26 * u) : 0, parcels: gone ? 11 : 0, waiting: 0, unpaid: 0, invoices: [] });

  const owed = (): PartnerOwed => {
    const step = stepOf(carrierName(), currency, u);
    const lines = !gone
      ? []
      : [
          step(6, SHOP_TWO, 'release', 2, at(dayOf(1, 6), '15')),
          step(5, DRIVER, 'road', 11, at(dayOf(1, 5), '13')),
          step(4, HUB, 'sort', 2, at(dayOf(1, 5), '09')),
          step(3, SHOP_ONE, 'bag_load', 2, at(dayOf(1, 4), '16')),
          step(2, SHOP_ONE, 'shelving', 1, at(dayOf(1, 3), '11')),
          step(1, SHOP_ONE, 'take_in', 3, at(dayOf(1, 2), '10')),
        ].map((l) => ({ ...l, carrier: true }));
    return owedOf(lines, carrierName(), currency);
  };

  return company(asked, carrierName, (call, path) => {
    const { method } = call;
    const body = (call.body ?? {}) as Record<string, unknown>;
    if (method === 'GET') {
      if (path === '/v1/sbg/partner/me/permit') return { data: permit() };
      if (path === '/v1/sbg/partner/me/prices') return { data: prices() };
      if (path === '/v1/sbg/partner/me/accounts') return { data: accounts() };
      if (path === '/v1/sbg/partner/me/fee') return { data: fee() };
      if (path === '/v1/sbg/partner/me/owed') return { data: owed() };
      if (path === '/v1/sbg/partner/me/statements') return { data: { statements: [], unpaid: {} } satisfies PartnerStatements };
      // The email of a country is answered by the partner that stands in for us, and not by a company that sells its own trips.
      if (path === '/v1/sbg/partner/me/messages') return { data: noMail };
      return bank.answer(call, path);
    }

    if (method === 'PUT' && path === '/v1/sbg/partner/me/prices') {
      const near: Record<Size, number> | null = figures(body.near, SIZES);
      const far: Record<Size, number> | null = figures(body.far, SIZES);
      const steps = figures(body.pays, PAYS);
      if (!near || !far || !steps) return refuse(400, 'VALIDATION', t('learn.practice.notPart'));
      set = { near, far, setAt: exampleAt(0), ...(Number(body.cashLimit) > 0 ? { cashLimit: Number(body.cashLimit) } : {}) };
      pays = steps;
      maybeGone();
      return { data: prices() };
    }
    if (method === 'PUT' && path === '/v1/sbg/partner/me/pay-way') {
      const text = (key: 'payTo' | 'code') => (typeof body[key] === 'string' ? (body[key] as string).trim() || undefined : way?.[key]);
      way = { payTo: text('payTo'), code: text('code'), setAt: exampleAt(0) };
      wayAfter = Boolean(askedAt);
      maybeGone();
      return { data: prices() };
    }
    if (method === 'POST' && path === '/v1/sbg/partner/me/permit/ask') {
      if (gone || body.agreed !== true) return refuse(409, 'INVALID_STATE', t('learn.practice.notPart'));
      askedAt = exampleAt(0);
      return { status: 201, data: permit() };
    }

    const paid = /^\/v1\/sbg\/partner\/me\/accounts\/([^/]+)\/paid$/.exec(path);
    if (paid && method === 'POST') {
      const d = due.get(paid[1]);
      if (!d) return refuse(409, 'INVALID_STATE', t('learn.practice.notPart'));
      const row = payment({ settlementId: `cs_practice_${nextPaid++}`, payeeId: paid[1], amount: round2(d.earned - d.cash), state: 'said', saidAt: exampleAt(0), way: body.way as SettlementRow['way'], ...(body.reference ? { reference: String(body.reference) } : {}), steps: d.steps, earned: d.earned, cash: d.cash }, 1);
      due.delete(paid[1]);
      payments = [row, ...payments];
      return { status: 201, data: row };
    }
    const said = /^\/v1\/sbg\/partner\/me\/payments\/([^/]+)\/(again|answer)$/.exec(path);
    if (said && method === 'POST') {
      const row = payments.find((p) => p.settlementId === said[1]);
      const again = said[2] === 'again';
      if (!row || (again ? row.from !== 'carrier' || row.state !== 'not_received' : row.from !== 'hand' || row.state !== 'said')) return refuse(409, 'INVALID_STATE', t('learn.practice.notPart'));
      const { answeredAt: _at, note: _note, stopsOn: _stops, ...of } = row;
      const next: SettlementRow = again
        ? { ...of, state: 'said', saidAt: exampleAt(0), way: body.way as SettlementRow['way'], ...(body.reference ? { reference: String(body.reference) } : {}), again: (row.again ?? 0) + 1 }
        : { ...of, state: body.received ? 'received' : 'not_received', answeredAt: exampleAt(0), ...(body.note ? { note: String(body.note) } : {}) };
      payments = payments.map((p) => (p === row ? next : p));
      return { status: 201, data: next };
    }
    return bank.answer(call, path);
  });
}

/** One step somebody is owed for, as the server lists it. */
const stepOf =
  (partnerName: string, currency: string, unit: number) =>
  (n: number, payeeId: string, work: PartnerWork, units: number, at: string, paid = false): PartnerOwedRow => ({
    lineId: `line_practice_${n}`,
    partnerName,
    payeeId,
    payeeKind: kindOf(payeeId),
    amount: round2(units * unit),
    currency,
    reference: `SBG-TRY-${String(n).padStart(2, '0')}`,
    step: work === 'road' ? 'haul' : work === 'sort' ? 'sort' : 'labour',
    work,
    at,
    ...(paid ? { paid } : {}),
  });

/** What a company owes, from its steps: in all, and per hand — the most first. */
function owedOf(lines: PartnerOwedRow[], partnerName: string, currency: string): PartnerOwed {
  const byPayee = [...new Set(lines.map((l) => l.payeeId))]
    .map((payeeId) => {
      const own = lines.filter((l) => l.payeeId === payeeId);
      const sum = (rows: PartnerOwedRow[]) => round2(rows.reduce((s, l) => s + l.amount, 0));
      return { payeeId, payeeKind: kindOf(payeeId), amount: sum(own), steps: own.length, open: sum(own.filter((l) => !l.paid)) };
    })
    .sort((a, b) => b.amount - a.amount);
  return { partnerEntityId: PRACTICE_PARTNER_ID, partnerName, currency, owed: round2(byPayee.reduce((s, h) => s + h.amount, 0)), byPayee, lines, names: names() };
}

/* ----------------------------------------------------- does the work for companies of ours -- */

export function partnerWorld(asked: URLSearchParams): Answer {
  const country = practiceCountry(asked);
  const currency = practiceCurrency(asked);
  const u = exampleUnit(currency);
  const partnerName = () => t('partner.practice.world.partner');
  const opened = Date.now();
  const back = sundayAgo(opened);
  let connectedAt: string | null = null;
  const bank = exampleBank({ name: partnerName, currency, unit: u, opened, confirmed: true, hands: { one: () => names()[SHOP_ONE], two: () => names()[SHOP_TWO] }, seller: () => t('partner.practice.world.seller') });
  const mail = exampleMail({ opened, people: () => [SHOP_ONE, SHOP_TWO, HUB, DRIVER].map((id) => ({ id, kind: kindOf(id), name: names()[id] })) });

  const owed = (): PartnerOwed => {
    const step = stepOf(partnerName(), currency, u);
    const ago = (minutes: number) => exampleAt(-minutes, opened);
    return owedOf(
      [
        step(7, SHOP_TWO, 'release', 2, ago(25)),
        step(6, SHOP_TWO, 'shelving', 1, ago(180)),
        step(5, DRIVER, 'road', 11, ago(240)),
        step(4, HUB, 'sort', 2, ago(420)),
        step(3, SHOP_ONE, 'bag_load', 2, ago(26 * 60), true),
        step(2, SHOP_ONE, 'handover', 1, ago(27 * 60), true),
        step(1, SHOP_ONE, 'take_in', 3, ago(30 * 60), true),
      ],
      partnerName(),
      currency,
    );
  };
  /** One payout went; one waits because the driver has set no number to be paid on. */
  const payoutRows = (): PartnerPayouts['rows'] => [
    { payoutId: 'po_practice_2', payeeId: DRIVER, payeeKind: 'driver', amount: round2(11 * u), currency, steps: 1, state: 'waiting', why: 'no_number', day: exampleDay(0, opened) },
    { payoutId: 'po_practice_1', payeeId: SHOP_ONE, payeeKind: 'shop', amount: round2(6 * u), currency, steps: 3, state: 'paid', day: exampleDay(-1, opened), paidAt: exampleAt(-20 * 60, opened) },
  ];
  const payouts = (): PartnerPayouts => ({ currency, waiting: 1, waitingAmount: round2(11 * u), shortAmount: 0, paidAmount: round2(6 * u), rows: payoutRows() });
  const money = (): PartnerMoney => ({
    currency,
    balance: round2(58 * u),
    test: true,
    paidIn: round2(66 * u),
    givenBack: round2(2 * u),
    paidOut: round2(6 * u),
    waiting: 1,
    waitingAmount: round2(11 * u),
    shortAmount: 0,
    feeOwed: round2(6 * u),
    ins: [
      { reference: 'SBG-TRY-08', amount: round2(20 * u), currency, state: 'asked', at: exampleAt(-3, opened) },
      { reference: 'SBG-TRY-05', amount: round2(40 * u), currency, state: 'paid', at: exampleAt(-300, opened) },
      { reference: 'SBG-TRY-01', amount: round2(26 * u), currency, state: 'paid', at: exampleAt(-30 * 60, opened) },
    ],
    payouts: payoutRows(),
    names: names(),
  });
  const statements = (): PartnerStatements => {
    const week = (ago: number, units: number, steps: number, closed: boolean, paid?: { paidAt: string; paidReference: string }) => ({ statementId: `st_practice_${ago}`, sellerName: t('partner.practice.world.seller'), weekStart: exampleDay(-back - 7 * ago, opened), weekEnd: exampleDay(6 - back - 7 * ago, opened), amount: round2(units * u), currency, steps, closed, ...paid });
    return { statements: [week(0, 9, 4, false), week(1, 28, 13, true), week(2, 24, 11, true, { paidAt: exampleAt(-6 * 24 * 60, opened), paidReference: 'EX-2201' })], unpaid: { [currency]: round2(28 * u) } };
  };
  const counters = COUNTER_COUNTRIES.includes(country);
  const mollie = (): PartnerMollie =>
    !counters ? { available: false, why: 'country' } : { available: true, via: 'test_key', ...(connectedAt ? { connected: { via: 'test_key', organizationName: partnerName(), testmode: true, connectedAt }, connectedBy: t('partner.practice.world.you') } : {}) };

  return company(asked, partnerName, (call, path) => {
    const { method } = call;
    if (method === 'GET') {
      // It has no permission to ask for: it does not sell trips itself.
      if (path === '/v1/sbg/partner/me/permit') return { data: { entityId: PRACTICE_PARTNER_ID, name: partnerName(), country, state: 'none', sells: false, pauses: [], possible: false, missing: [] } satisfies CarrierPermit };
      if (path === '/v1/sbg/partner/me/owed') return { data: owed() };
      if (path === '/v1/sbg/partner/me/payouts') return { data: payouts() };
      if (path === '/v1/sbg/partner/me/money') return { data: money() };
      if (path === '/v1/sbg/partner/me/statements') return { data: statements() };
      if (path === '/v1/sbg/partner/me/mollie') return { data: mollie() };
      // Its payment key is made at a real bank: there is nothing of it to practise.
      if (path === '/v1/sbg/partner/me/payout-key') return { data: { asked: false } };
      return mail(call, path) ?? bank.answer(call, path);
    }
    if (counters && method === 'POST' && path === '/v1/sbg/partner/me/mollie/connect') {
      connectedAt = exampleAt(0);
      return { status: 201, data: { connected: mollie().connected } };
    }
    if (counters && method === 'DELETE' && path === '/v1/sbg/partner/me/mollie') {
      connectedAt = null;
      return { data: mollie() };
    }
    return mail(call, path) ?? bank.answer(call, path);
  });
}

/** The Partner app's lessons, by name. */
export function partnerLesson(lesson: string, asked: URLSearchParams): PracticeLesson {
  return { answer: lesson === 'partner' ? partnerWorld(asked) : carrierWorld(asked), notPart: () => t('learn.practice.notPart') };
}
