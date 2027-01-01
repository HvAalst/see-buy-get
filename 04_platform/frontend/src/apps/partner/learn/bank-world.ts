import { t } from '../../../shared/i18n';
import type { PracticeAnswer, PracticeCall } from '../../../shared/learn/practice-boot';
import { exampleAt, exampleDay } from '../../../shared/learn/practice-examples';
import { meaningsOf, needsNote, type BankFileRead, type BankLineView, type LineMeaning, type PartnerAccountView, type PartnerBankPage, type PartnerBankView } from '../bank';

/**
 * 2026-12-29 — THE EXAMPLE ACCOUNT of the practice rounds (world.ts): the partner that does work for companies of ours has a confirmed
 * account with one file read, a line our staff ask about and two that look like something; a carrier has none and need not have one, and
 * can go through giving it. Whatever file is chosen, the same example lines come out: the file itself is not looked at and goes nowhere.
 */
const BANK = '/v1/sbg/partner/me/bank';
const round2 = (n: number): number => Math.round(n * 100) / 100;
const refuse = (status: number, code: string): PracticeAnswer => ({ refuse: { status, code, detail: t('learn.practice.notPart') } });
const ENDS = '0000';

export interface ExampleBank {
  page: () => PartnerBankPage;
  answer: (call: PracticeCall, path: string) => PracticeAnswer | null;
}

export function exampleBank(o: { name: () => string; currency: string; unit: number; opened: number; confirmed: boolean; hands: { one: () => string; two: () => string }; seller: () => string }): ExampleBank {
  const u = o.unit;
  const day = (n: number) => exampleDay(n, o.opened);
  const at = (n: number) => exampleAt(n * 24 * 60, o.opened);
  const line = (n: number, days: number, units: number, text: string, more: Partial<BankLineView> = {}): BankLineView => ({ lineId: `bl_practice_${n}`, day: day(days), amount: round2(units * u), text, state: more.match ? 'known' : 'open', ...more });
  const first = (): BankLineView[] => [
    line(1, -13, 30, 'EX-2184', { who: o.seller(), match: { to: 'week', reference: 'EX-2184', name: o.seller() } }),
    line(2, -12, -12, 'TRANSFER 7731', { asked: { question: t('partner.practice.world.question'), at: at(-2) } }),
    line(3, -10, 26, 'PAYOUT 7714', { looksLike: 'provider' }),
    line(4, -9, -8, 'EX-2190', { who: o.hands.two(), match: { to: 'payout', reference: 'EX-2190', name: o.hands.two() } }),
    line(5, -8, -0.5, 'FEE', { looksLike: 'costs' }),
  ];
  const later = (): BankLineView[] => [
    line(6, -6, 24, 'EX-2201', { who: o.seller(), match: { to: 'week', reference: 'EX-2201', name: o.seller() } }),
    line(7, -2, 40, 'PAYOUT 7725', { looksLike: 'provider' }),
    line(8, -1, -6, 'EX-2207', { who: o.hands.one(), match: { to: 'payout', reference: 'EX-2207', name: o.hands.one() } }),
    line(9, -1, -0.5, 'FEE', { looksLike: 'costs' }),
  ];
  // Made at the first read, and not with the world: the words of the reader's language are there by then.
  let made: BankLineView[] | null = null;
  const all = (): BankLineView[] => (made ??= o.confirmed ? first() : []);
  let second = false;
  let waiting: PartnerAccountView['waiting'];

  const totals = (of: readonly BankLineView[]): PartnerBankView['totals'] => {
    const sum = (which: (l: BankLineView) => boolean) => round2(of.filter(which).reduce((s, l) => s + l.amount, 0));
    const provider = sum((l) => l.amount > 0 && (l.as ?? l.looksLike) === 'provider');
    return {
      in: sum((l) => l.amount > 0),
      out: sum((l) => l.amount < 0),
      lines: of.length,
      known: of.filter((l) => l.state === 'known').length,
      said: of.filter((l) => l.state === 'said').length,
      open: of.filter((l) => l.state === 'open').length,
      throughProvider: provider,
      fromProvider: provider,
    };
  };
  const file = (n: number, from: number, to: number, count: number, days: number) => ({ fileId: `bf_practice_${n}`, name: `example-${n}.csv`, kind: 'table' as const, at: at(days), by: t('partner.practice.world.you'), from: day(from), to: day(to), lines: count });
  const bank = (): PartnerBankView => ({
    currency: o.currency,
    files: [...(second ? [file(2, -7, -1, 4, 0)] : []), file(1, -14, -8, 5, -7)],
    from: day(-14),
    to: day(second ? -1 : -8),
    totals: totals(all()),
    open: all().filter((l) => l.state === 'open').sort((a, b) => b.day.localeCompare(a.day)),
    lines: all().filter((l) => l.state !== 'open').sort((a, b) => b.day.localeCompare(a.day)),
    linesAll: all().filter((l) => l.state !== 'open').length,
    notSeen: [],
    gaps: [],
    ...(second ? {} : { fileDueSince: day(-1) }),
    keptMonths: 24,
  });
  const page = (): PartnerBankPage => ({
    account: {
      wanted: o.confirmed ? 'needed' : 'optional',
      currency: o.currency,
      ...(o.confirmed ? { current: { accountId: 'pa_practice_1', bankName: t('partner.practice.world.bank'), holder: o.name(), ends: ENDS, currency: o.currency, givenAt: at(-30), givenBy: t('partner.practice.world.you'), confirmedAt: at(-28) } } : {}),
      ...(waiting ? { waiting } : {}),
    },
    ...(o.confirmed ? { bank: bank() } : {}),
  });

  const answer: ExampleBank['answer'] = (call, path) => {
    const body = (call.body ?? {}) as Record<string, unknown>;
    if (call.method === 'GET' && path === BANK) return { data: page() };
    if (call.method !== 'POST') return null;
    if (path === `${BANK}/account`) {
      waiting = { accountId: 'pa_practice_2', bankName: String(body.bankName ?? ''), holder: String(body.holder ?? ''), ends: String(body.number ?? '').replace(/[^A-Za-z0-9]/g, '').slice(-4), currency: o.currency, givenAt: exampleAt(0), givenBy: t('partner.practice.world.you'), ...(body.signedName ? { agreedBy: String(body.signedName), agreedAt: exampleAt(0) } : {}) };
      return { status: 201, data: page() };
    }
    if (!o.confirmed) return null;
    if (path === `${BANK}/files`) {
      const found = later();
      const sums = totals(found);
      const read: BankFileRead = { kept: Boolean(body.keep), kind: 'table', from: day(-7), to: day(-1), lines: found.length, fresh: second ? 0 : found.length, known: sums.known, unread: 0, in: sums.in, out: sums.out, first: found };
      if (body.keep && !second) {
        second = true;
        made = [...all(), ...found];
      }
      return { status: 201, data: read };
    }
    if (path === `${BANK}/lines`) {
      const ids = (Array.isArray(body.lineIds) ? body.lineIds : []) as string[];
      const as = body.as as LineMeaning;
      const said = all().filter((l) => ids.includes(l.lineId));
      if (!said.length || said.some((l) => l.match || !meaningsOf(l).includes(as)) || (needsNote(as) && !body.note)) return refuse(400, 'VALIDATION_ERROR');
      made = all().map((l) => {
        if (!ids.includes(l.lineId)) return l;
        const { looksLike: _like, note: _note, ...of } = l;
        return { ...of, state: 'said', as, ...(body.note ? { note: String(body.note) } : {}), saidBy: t('partner.practice.world.you'), saidAt: exampleAt(0) };
      });
      return { status: 201, data: page() };
    }
    return null;
  };
  return { page, answer };
}
