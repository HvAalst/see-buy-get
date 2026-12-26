// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { cash } from '../../shared/money';
import { tap, withText } from '../../shared/taps';
import { payWaySaid } from './carriers';
import { cardReady, changeSaid, costLine, costTag, feeLine, figureOf, parcelSaid, payerLine, readSaid, sourceSaid, wayForm, wayIdOf, wayReady, type PaymentCard, type PayWay } from './countryPayments';
import { CountryPaymentsScreen } from './screens/CountryPaymentsScreen';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-26 — PAYMENTS PER COUNTRY, TAPPED THROUGH (CountryPaymentsScreen.tsx; the owner: "we will lose oversight and margin on PSP's").
 * Every country with who is paid, what is chosen and what the lawyer said; what each way costs on a usual parcel, in words where it is over
 * the limit; a choice over it only with why; a country whose lawyer answers first offers no choice; money corrects, an administrator chooses.
 */
const way = (over: Partial<PayWay> = {}): PayWay => ({ id: 'mollie', name: 'Mollie', step: 3, fixed: 0.32, payer: 0, several: true, from: 'official', link: 'https://www.mollie.com/pricing', cost: 0.32, costPct: 5.33, over: true, built: true, added: false, ...over });
const card = (over: Partial<PaymentCard> = {}): PaymentCard => ({
  country: 'NL',
  currency: 'EUR',
  level: 'established',
  paid: 'us',
  parcel: 6,
  parcelsCounted: 0,
  ceilingPct: 3,
  carriersWithOwn: 0,
  ways: [way({ id: 'bank-qr', name: 'Rabobank payment request (QR)', step: 1, fixed: 0.17, cost: 0.17, costPct: 2.83, over: false, several: false, note: 'Another bank has its own price.' }), way()],
  licence: 'not_asked',
  lawyerFirst: false,
  readOn: '2026-12-26',
  old: false,
  changes: [],
  ...over,
});
const russia = card({ country: 'RU', currency: 'RUB', level: 'observed', paid: 'nobody', parcel: 400, lawyerFirst: true, licence: 'asked', ways: [way({ id: 'sbp', name: 'SBP', step: 1, fixed: undefined, pct: 0.7, cost: 2.8, costPct: 0.7, over: false, from: 'press', link: 'https://kommersant.ru/doc/8954302' })] });
const eur = (n: number) => cash(n, 'EUR');

describe('what a card says', () => {
  it('a fee as the price list says it, what it comes to, and whether that is over the limit — or that nobody publishes it', () => {
    expect(feeLine(way(), 'EUR', t)).toBe(eur(0.32));
    expect(feeLine(way({ pct: 3.5, fixed: 2 }), 'ZAR', t)).toBe(`3.5% + ${cash(2, 'ZAR')}`);
    expect(feeLine(way({ fixed: undefined, pct: 0.55, freeUpTo: 500, most: 200 }), 'KES', t)).toBe(`0.55% · nothing up to ${cash(500, 'KES')} · at most ${cash(200, 'KES')}`);
    expect(feeLine(way({ fixed: 0.19, monthly: 35 }), 'EUR', t)).toBe(`${eur(0.19)} · and ${eur(35)} a month`);
    expect(feeLine(way({ fixed: undefined, pct: 0 }), 'INR', t)).toBe('Nothing');
    expect(feeLine(way({ fixed: undefined }), 'EUR', t)).toBe('No fee is published');
    expect([costLine(way(), 'EUR', t), costLine(way({ cost: 0, costPct: 0 }), 'EUR', t), costLine(way({ cost: undefined }), 'EUR', t)]).toEqual([`${eur(0.32)} (5.33%)`, 'Nothing', 'Not known']);
    expect([costTag(way()), costTag(way({ over: false })), costTag(way({ cost: undefined }))].map((x) => t(x.word))).toEqual(['Over the limit', 'Within the limit', 'Ask for it']);
    expect([payerLine(way(), 'EUR', t), payerLine(way({ payer: 500 }), 'UGX', t), payerLine(way({ payer: undefined }), 'EUR', t)]).toEqual(['Nothing', cash(500, 'UGX'), 'Not known']);
    expect(sourceSaid(way({ from: 'press' }), t)).toBe('Second hand: ask them first');
    expect(sourceSaid(way({ editedBy: 'Kim', editedAt: '2026-12-27T08:00:00Z' }), t)).toMatch(/^Corrected by Kim, /);
  });

  it('a usual parcel is an example until enough were sold; figures of long ago, or none, are said to be that', () => {
    expect(parcelSaid(card(), t)).toBe(`${eur(6)}: an example, until enough were sold`);
    expect(parcelSaid(card({ parcel: 7.5, parcelsCounted: 40 }), t)).toBe(`${eur(7.5)}, over 40 parcels sold in 90 days`);
    expect(parcelSaid(card({ parcel: 0 }), t)).toBe('Not known');
    expect(readSaid(card({ old: true }), t)).toMatch(/long ago, read them again$/);
    expect(readSaid(card({ readOn: undefined }), t)).toBe('Nobody looked into this country yet');
  });

  it('what changed, a line each, with what was written behind it', () => {
    const at = '2026-12-27T08:00:00Z';
    expect(changeSaid({ at, by: 'Ada', what: 'chosen', name: 'Mollie', note: 'It works today' }, t)).toBe('Ada chose Mollie: It works today');
    expect(changeSaid({ at, by: 'Ada', what: 'ceiling', note: '4%' }, t)).toBe('Ada set the limit to 4%');
    expect(changeSaid({ at, by: 'Ada', what: 'licence', name: 'clear', note: 'For showing a code only' }, t)).toBe('Ada on the lawyer: May go ahead: For showing a code only');
    expect(changeSaid({ at, by: 'Kim', what: 'way', name: 'Mollie' }, t)).toBe('Kim wrote down the figures of Mollie');
  });

  it('a figure with a comma or a point; an empty box is one nobody publishes; a fee needs its page', () => {
    expect([figureOf('0,32'), figureOf(' 1 000 '), figureOf(''), figureOf('abc'), figureOf('-1')]).toEqual([0.32, 1000, undefined, null, null]);
    const f = wayForm(way());
    expect(wayReady(f)).toEqual({ id: 'mollie', body: { name: 'Mollie', step: 3, fixed: 0.32, payer: 0, several: true, link: 'https://www.mollie.com/pricing' } });
    expect(wayReady({ ...f, link: '' })).toBeNull();
    expect(wayReady({ ...f, link: 'mollie.com' })).toBeNull();
    expect(wayReady({ ...f, fixed: '', link: '' })?.body).toEqual({ name: 'Mollie', step: 3, payer: 0, several: true });
    expect(wayReady({ ...f, most: 'x' })).toBeNull();
    expect(wayReady({ ...wayForm(), name: 'Zanaco, Lusaka' })?.id).toBe('own-zanaco-lusaka');
    expect(wayReady(wayForm())).toBeNull();
    // Only letters of another alphabet: still a key the server takes, and not the same for two of them.
    expect(wayIdOf('Банк')).toMatch(/^own-[a-z0-9]{2,50}$/);
    expect(wayIdOf('Банк')).not.toBe(wayIdOf('Поща'));
  });

  it('the lawyer’s answer only with what they said', () => {
    expect(cardReady('3', 'asked', '')).toEqual({ ceilingPct: 3, licence: 'asked', licenceNote: '' });
    expect(cardReady('3', 'clear', 'yes')).toBeNull();
    expect(cardReady('3,5', 'clear', ' Showing a code is fine ')).toEqual({ ceilingPct: 3.5, licence: 'clear', licenceNote: 'Showing a code is fine' });
    expect([cardReady('', 'asked', ''), cardReady('51', 'asked', '')]).toEqual([null, null]);
  });

  it('a carrier’s record says where its senders pay it, who set it, and that a change waits', () => {
    const v = { payWay: { payTo: 'Till 1', code: 'W:1', payee: 'NILE LTD', setAt: '2026-12-27T08:00:00Z', setBy: 'Chantal', pausedUntil: '2026-12-28T08:00:00Z' } } as never;
    expect(payWaySaid(v, t)).toMatch(/^Till 1 · Its own payment code, for NILE LTD · set by Chantal, .* · changed: shops show it from /);
    expect(payWaySaid({} as never, t)).toBe('');
    expect(payWaySaid({ payWay: {} } as never, t)).toBe('');
  });
});

describe('payments per country, in the console', () => {
  let host: HTMLElement;
  let calls: Array<[string, ...unknown[]]>;
  let answer: { data?: unknown; error?: unknown };
  let actions: TowerActions;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    calls = [];
    answer = { data: card() };
    const did = (name: string) => async (...args: unknown[]) => {
      calls.push([name, ...args]);
      return answer;
    };
    const api = { countryPayments: async () => ({ data: { countries: [card(), russia] } }), setCountryPayment: did('card'), setCountryPayWay: did('figures'), removeCountryPayWay: did('remove'), chooseCountryPayWay: did('choose') };
    const client = { api };
    actions = { client: () => client } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });
  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
  const mount = async (roles: string[] = ['admin', 'money']) => {
    await act(async () => render(<CountryPaymentsScreen state={{ who: { mode: 'operator', name: 'Ada', roles }, picked: null } as unknown as TowerState} actions={actions} />, host));
    await settle();
  };
  const all = () => document.body;
  const open = async (name: string) => {
    await tap(withText(host, 'button.ctbl__pick', name));
    await settle();
  };
  const inWay = (id: string, word: string) => withText(all().querySelector(`[data-way="${id}"]`)!, 'button', word);
  const sheet = () => [...all().querySelectorAll<HTMLElement>('.sheet')].pop()!;
  const typeInto = async (el: HTMLInputElement, value: string) =>
    act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });

  it('every country by its name: who is paid, what is chosen, what the lawyer said — and that nothing is chosen before the answer', async () => {
    await mount();
    const row = (c: string) => host.querySelector(`[data-country="${c}"]`)!.textContent;
    expect(row('NL')).toContain('Netherlands');
    expect(row('NL')).toContain('A company of ours');
    expect(row('NL')).toContain('Nothing chosen yet');
    expect(row('NL')).toContain('Not asked yet');
    expect(row('RU')).toContain('Asked, no answer yet');
    expect(row('RU')).toContain('Nothing is chosen before the answer');
    expect(row('NL')).not.toContain('Nothing is chosen before the answer');
  });

  it('over the limit it is chosen only with why; what the server answers is what is shown', async () => {
    await mount();
    await open('Netherlands');
    await tap(inWay('mollie', t('tower.payways.choose')));
    const send = () => withText(sheet(), 'button.cbtn--primary', t('tower.payways.choose')) as HTMLButtonElement;
    expect(sheet().textContent).toContain('more than the limit of 3%');
    expect(sheet().textContent).toContain(t('tower.payways.chooseHint'));
    expect(send().disabled).toBe(true);
    await typeInto(sheet().querySelector('input')!, 'It works in the apps today');
    expect(send().disabled).toBe(false);
    answer = { data: card({ ways: [card().ways[0], way({ chosen: { by: 'Ada', at: '2026-12-27T08:00:00Z', reason: 'It works in the apps today' } })] }) };
    await tap(send());
    await settle();
    expect(calls).toEqual([['choose', 'NL', 'mollie', { on: true, reason: 'It works in the apps today', by: 'Ada' }]]);
    expect(host.querySelector('[data-country="NL"]')!.textContent).toContain('Mollie');
    expect(inWay('mollie', t('tower.payways.unchoose'))).toBeTruthy();
  });

  it('within the limit no reason is asked, and a refusal stays in the sheet with what was typed', async () => {
    await mount();
    await open('Netherlands');
    await tap(inWay('bank-qr', t('tower.payways.choose')));
    expect(sheet().textContent).not.toContain('more than the limit');
    answer = { error: { kind: 'problem', status: 400, code: 'INVALID_STATE', title: 'x', detail: 'A lawyer answers first for this country.' } };
    await tap(withText(sheet(), 'button.cbtn--primary', t('tower.payways.choose')));
    await settle();
    expect(sheet().querySelector('[role="alert"]')?.textContent).toContain('A lawyer answers first');
    expect(calls[0]).toEqual(['choose', 'NL', 'bank-qr', { on: true, by: 'Ada' }]);
  });

  it('Russia: said at the top, its figures are there to read, and no way can be chosen', async () => {
    await mount();
    await open('Russia');
    expect(all().querySelector('[data-lawyer-first]')?.textContent).toBe(t('tower.payways.lawyerFirst'));
    expect(all().querySelector('[data-way="sbp"]')?.textContent).toContain('0.7%');
    expect(all().querySelector('[data-way="sbp"]')?.textContent).not.toContain(t('tower.payways.built'));
    expect(inWay('sbp', t('tower.payways.choose'))).toBeFalsy();
    expect(inWay('sbp', t('tower.payways.correct'))).toBeTruthy();
  });

  it('money corrects a figure and does not choose; an administrator the other way round; support reads', async () => {
    await mount(['money']);
    await open('Netherlands');
    expect(inWay('mollie', t('tower.payways.choose'))).toBeFalsy();
    expect(withText(all(), 'button', t('tower.payways.editCard'))).toBeFalsy();
    await tap(inWay('mollie', t('tower.payways.correct')));
    await typeInto(sheet().querySelector('[data-figure="fixed"]')!, '0,29');
    await tap(withText(sheet(), 'button.cbtn--primary', t('common.save')));
    await settle();
    expect(calls).toEqual([['figures', 'NL', 'mollie', { name: 'Mollie', step: 3, fixed: 0.29, payer: 0, several: true, link: 'https://www.mollie.com/pricing', by: 'Ada' }]]);
    await act(async () => render(null, host));
    await mount(['admin']);
    await open('Netherlands');
    expect(inWay('mollie', t('tower.payways.choose'))).toBeTruthy();
    expect(inWay('mollie', t('tower.payways.correct'))).toBeFalsy();
    expect(withText(all(), 'button', t('tower.payways.add'))).toBeFalsy();
    await tap(withText(all(), 'button', t('tower.payways.editCard')));
    await typeInto(sheet().querySelector('[data-figure="limit"]')!, '4');
    await tap(withText(sheet(), 'button.cbtn--primary', t('common.save')));
    await settle();
    expect(calls[1]).toEqual(['card', 'NL', { ceilingPct: 4, licence: 'not_asked', licenceNote: '', by: 'Ada' }]);
  });

  it('what a colleague corrected can be put back to what was researched; what was only read cannot', async () => {
    const corrected = card({ ways: [way({ editedBy: 'Kim', editedAt: '2026-12-27T08:00:00Z' }), way({ id: 'own-x', name: 'Own way', editedBy: 'Kim', editedAt: '2026-12-27T08:00:00Z', added: true })] });
    (actions.client() as unknown as { api: Record<string, unknown> }).api.countryPayments = async () => ({ data: { countries: [corrected] } });
    await mount();
    await open('Netherlands');
    await tap(inWay('own-x', t('tower.payways.correct')));
    expect(withText(sheet(), 'button', t('tower.payways.takeOff'))).toBeTruthy();
    await tap([...all().querySelectorAll<HTMLElement>('.sheet__backdrop')].pop());
    await settle();
    await tap(inWay('mollie', t('tower.payways.correct')));
    await tap(withText(sheet(), 'button', t('tower.payways.backToRead')));
    await settle();
    expect(calls).toEqual([['remove', 'NL', 'mollie']]);
  });
});

vi.setConfig({ testTimeout: 20_000 });
