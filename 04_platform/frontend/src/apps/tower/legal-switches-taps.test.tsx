// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import type { CountryChecklist } from './checklist';
import type { PresenceRow } from './presence';
import { PresenceScreen } from './screens/PresenceScreen';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-18 (L95, L97, L20) — A COUNTRY'S SWITCHES, TAPPED THROUGH UNDER WHERE WE OPERATE. On the criminal record: whether work goes on
 * while a declaration or check is outstanding, whether a fleet office's tick clears its driver, and every how many months it is asked
 * again (0, or 6 to 60). Bags kept aboard overnight: allowed, and whether where they are kept is asked — its defaults said while nothing
 * is set. Each sent with why, waiting for a second person like every line of the tick list.
 */
const row: PresenceRow = { jurisdiction: 'NL', level: 'matched', capabilities: {} as PresenceRow['capabilities'], hasEntity: false, recorded: true };
const open = (item: string) => ({ item, state: 'open' as const, changes: [] });
const list = (): CountryChecklist =>
  ({ country: 'NL', items: [open('unclaimed_goods'), open('criminal_record')], settings: [open('waiting_limits'), open('driver_hours'), open('bags_overnight'), open('self_billing'), open('ai_answers'), open('open_longer'), open('signup_papers'), open('signup_counts'), open('live_map'), open('counter_cash'), open('carrier_sales'), open('town_standing'), open('fleet_numbers'), open('use_counts'), open('visit_counts'), open('low_rating_pause'), open('partner_account'), open('chat_sales'), open('hand_credits')], done: 0, total: 2, complete: false }) as unknown as CountryChecklist;

describe('a country’s switches on the record and on bags overnight, under Where we operate', () => {
  let host: HTMLElement;
  let ticked: Array<[string, string, Record<string, unknown>]>;
  let actions: TowerActions;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    ticked = [];
    const answers: Record<string, unknown> = {
      countryChecklists: async () => ({ data: { items: [] } }),
      countryChecklist: async () => ({ data: list() }),
      tickChecklist: async (country: string, item: string, body: Record<string, unknown>) => {
        ticked.push([country, item, body]);
        return { data: list() };
      },
    };
    const api = new Proxy({}, { get: (_o, k) => answers[k as string] ?? (() => new Promise(() => undefined)) });
    const client = { api };
    actions = { client: () => client, refresh: vi.fn(), open: vi.fn(), setPresenceForm: vi.fn() } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const settle = (ms = 20) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
  const state = { presence: [row], proposals: [], interest: [], catalogue: null, openId: 'NL', presenceForm: { level: '', note: '' }, who: { name: 'Amina Otieno' }, done: null, queueError: null, readAt: null, loading: false, busyId: null } as unknown as TowerState;
  const rowOf = (key: Parameters<typeof t>[0]) => [...host.querySelectorAll('tr')].find((tr) => tr.querySelector('.ctbl__strong')?.textContent === t(key))!;
  const inputOf = (scope: Element, key: Parameters<typeof t>[0]) => withText(scope, '.cfield__label', t(key))?.closest('label')?.querySelector('input') as HTMLInputElement;
  const typeInto = async (el: HTMLInputElement, value: string) => {
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const check = async (scope: Element, label: Parameters<typeof t>[0]) => {
    const box = withText(scope, 'label', t(label))!.querySelector('input') as HTMLInputElement;
    await act(async () => {
      box.click();
    });
  };

  it('the record: two switches started on, months 0; months out of bounds refused; sent with the switches and the months', async () => {
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    const rec = () => rowOf('tower.checklist.item.criminal_record');
    await tap(withText(rec(), 'button', t('tower.checklist.tick')));
    expect(rec().textContent).toContain(t('tower.checklist.rec.keepWorkingHint'));
    expect(rec().textContent).toContain(t('tower.checklist.rec.fleetTickHint'));
    expect((withText(rec(), 'label', t('tower.checklist.rec.keepWorking'))!.querySelector('input') as HTMLInputElement).checked).toBe(true);
    expect((withText(rec(), 'label', t('tower.checklist.rec.fleetTick'))!.querySelector('input') as HTMLInputElement).checked).toBe(true);
    expect(inputOf(rec(), 'tower.checklist.rec.months').value).toBe('0');
    await check(rec(), 'tower.checklist.who.driver');
    await check(rec(), 'tower.checklist.rec.keepWorking');
    await check(rec(), 'tower.checklist.rec.fleetTick');
    await typeInto(inputOf(rec(), 'tower.checklist.f.source'), 'Wet justitiele gegevens, art. 28');
    const send = () => withText(rec(), 'button', t('tower.checklist.send')) as HTMLButtonElement;
    await typeInto(inputOf(rec(), 'tower.checklist.rec.months'), '3');
    expect(send().disabled).toBe(true);
    expect(rec().textContent).toContain(t('tower.checklist.block.months'));
    await typeInto(inputOf(rec(), 'tower.checklist.rec.months'), '24');
    expect(send().disabled).toBe(false);
    await tap(send());
    await settle();
    expect(ticked[0][1]).toBe('criminal_record');
    expect(ticked[0][2].value).toEqual({ asked: ['driver'], keepWorkingWhileOutstanding: false, fleetTickCounts: false, checkAgainMonths: 24 });
  });

  it('bags overnight: its defaults said; ticked, its two switches sent with why', async () => {
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    const bags = () => rowOf('tower.checklist.item.bags_overnight');
    expect(bags().textContent).toContain(t('tower.checklist.bags.allowedOn'));
    expect(bags().textContent).toContain(t('tower.checklist.bags.askWhereOff'));
    await tap(withText(bags(), 'button', t('tower.checklist.tick')));
    await check(bags(), 'tower.checklist.bags.allowed');
    await check(bags(), 'tower.checklist.bags.askWhere');
    const send = () => withText(bags(), 'button', t('tower.checklist.send')) as HTMLButtonElement;
    expect(send().disabled).toBe(true);
    await typeInto(inputOf(bags(), 'tower.checklist.f.why'), 'Insurer asks bags are not kept in vans overnight');
    await tap(send());
    await settle();
    expect(ticked[0]).toEqual(['NL', 'bags_overnight', expect.objectContaining({ value: { allowed: false, askWhereKept: true } })]);
  });

  it('2026-12-23 — invoice details first: said as on while nothing is set; turned off on its own, the invoices still made', async () => {
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    const self = () => rowOf('tower.checklist.item.self_billing');
    expect(self().textContent).toContain(t('tower.checklist.self.lineFirst'));
    await tap(withText(self(), 'button', t('tower.checklist.tick')));
    expect(self().textContent).toContain(t('tower.checklist.self.firstHint'));
    await check(self(), 'tower.checklist.self.first');
    await typeInto(inputOf(self(), 'tower.checklist.f.why'), 'Our tax adviser lets couriers start first');
    await tap(withText(self(), 'button', t('tower.checklist.send')));
    await settle();
    expect(ticked[0]).toEqual(['NL', 'self_billing', expect.objectContaining({ value: { on: true, detailsFirst: false } })]);
  });

  it('2026-12-24 — AI answers in the help: on while nothing is set, off with why, and what off does said beside it', async () => {
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    const ai = () => rowOf('tower.checklist.item.ai_answers');
    expect(ai().textContent).toContain(t('tower.checklist.ai.lineOn'));
    await tap(withText(ai(), 'button', t('tower.checklist.tick')));
    expect(ai().querySelector('[data-ai-answers]')!.textContent).toContain(t('tower.checklist.ai.onHint'));
    await check(ai(), 'tower.checklist.ai.on');
    await typeInto(inputOf(ai(), 'tower.checklist.f.why'), 'The agreement with the host is not signed for us');
    await tap(withText(ai(), 'button', t('tower.checklist.send')));
    await settle();
    expect(ticked[0]).toEqual(['NL', 'ai_answers', expect.objectContaining({ value: { on: false } })]);
  });

  it('2026-12-24 — open longer today: on while nothing is set, off with why, and what off does said beside it', async () => {
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    const longer = () => rowOf('tower.checklist.item.open_longer');
    expect(longer().textContent).toContain(t('tower.checklist.longer.lineOn'));
    await tap(withText(longer(), 'button', t('tower.checklist.tick')));
    expect(longer().querySelector('[data-open-longer]')!.textContent).toContain(t('tower.checklist.longer.onHint'));
    await check(longer(), 'tower.checklist.longer.on');
    await typeInto(inputOf(longer(), 'tower.checklist.f.why'), 'Closing times are fixed by law here');
    await tap(withText(longer(), 'button', t('tower.checklist.send')));
    await settle();
    expect(ticked[0]).toEqual(['NL', 'open_longer', expect.objectContaining({ value: { on: false } })]);
  });

  it('2026-12-25 — a fleet’s papers awaited, and the steps of a sign-up counted: each on while nothing is set, off with why, and what off does said beside it', async () => {
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    const papers = () => rowOf('tower.checklist.item.signup_papers');
    expect(papers().textContent).toContain(t('tower.checklist.papers.lineOn'));
    await tap(withText(papers(), 'button', t('tower.checklist.tick')));
    expect(papers().querySelector('[data-signup-papers]')!.textContent).toContain(t('tower.checklist.papers.onHint'));
    await check(papers(), 'tower.checklist.papers.on');
    await typeInto(inputOf(papers(), 'tower.checklist.f.why'), 'Fleets here wait as long as they like');
    await tap(withText(papers(), 'button', t('tower.checklist.send')));
    await settle();
    expect(ticked[0]).toEqual(['NL', 'signup_papers', expect.objectContaining({ value: { on: false } })]);

    const counts = () => rowOf('tower.checklist.item.signup_counts');
    expect(counts().textContent).toContain(t('tower.checklist.counts.lineOn'));
    await tap(withText(counts(), 'button', t('tower.checklist.tick')));
    expect(counts().querySelector('[data-signup-counts]')!.textContent).toContain(t('tower.checklist.counts.onHint'));
    await check(counts(), 'tower.checklist.counts.on');
    await typeInto(inputOf(counts(), 'tower.checklist.f.why'), 'The regulator asks leave first');
    await tap(withText(counts(), 'button', t('tower.checklist.send')));
    await settle();
    expect(ticked[ticked.length - 1]).toEqual(['NL', 'signup_counts', expect.objectContaining({ value: { on: false } })]);

    // 2026-12-26 — whether a fleet office sees where its drivers are.
    const map = () => rowOf('tower.checklist.item.live_map');
    expect(map().textContent).toContain(t('tower.checklist.map.lineOn'));
    await tap(withText(map(), 'button', t('tower.checklist.tick')));
    expect(map().querySelector('[data-live-map]')!.textContent).toContain(t('tower.checklist.map.onHint'));
    await check(map(), 'tower.checklist.map.on');
    await typeInto(inputOf(map(), 'tower.checklist.f.why'), 'The works council decides first');
    await tap(withText(map(), 'button', t('tower.checklist.send')));
    await settle();
    expect(ticked[ticked.length - 1]).toEqual(['NL', 'live_map', expect.objectContaining({ value: { on: false } })]);

    // 2026-12-27 — whether a shop's counter takes cash.
    const cash = () => rowOf('tower.checklist.item.counter_cash');
    expect(cash().textContent).toContain(t('tower.checklist.cash.lineOn'));
    await tap(withText(cash(), 'button', t('tower.checklist.tick')));
    expect(cash().querySelector('[data-counter-cash]')!.textContent).toContain(t('tower.checklist.cash.onHint'));
    await check(cash(), 'tower.checklist.cash.on');
    await typeInto(inputOf(cash(), 'tower.checklist.f.why'), 'All money digital here');
    await tap(withText(cash(), 'button', t('tower.checklist.send')));
    await settle();
    expect(ticked[ticked.length - 1]).toEqual(['NL', 'counter_cash', expect.objectContaining({ value: { on: false } })]);
  });

  it('where one stands, and what a fleet office reads of its drivers: each on until the country turns it off, with why (2026-12-27)', async () => {
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    for (const [item, word] of [['town_standing', 'standing'], ['fleet_numbers', 'crew'], ['low_rating_pause', 'rating'], ['partner_account', 'pacc']] as const) {
      const row = () => rowOf(`tower.checklist.item.${item}`);
      expect(row().textContent).toContain(t(`tower.checklist.${word}.lineOn`));
      await tap(withText(row(), 'button', t('tower.checklist.tick')));
      expect(row().querySelector(`[data-on-item="${item}"]`)!.textContent).toContain(t(`tower.checklist.${word}.onHint`));
      await check(row(), `tower.checklist.${word}.on`);
      await typeInto(inputOf(row(), 'tower.checklist.f.why'), 'The works council decides first');
      await tap(withText(row(), 'button', t('tower.checklist.send')));
      await settle();
      expect(ticked[ticked.length - 1]).toEqual(['NL', item, expect.objectContaining({ value: { on: false } })]);
    }
  });

  it.each([
    ['use_counts', 'use'],
    ['visit_counts', 'visits'],
  ] as const)('counting (%s) starts off, and is turned on with why (2026-12-27; the visits to our site 2026-12-28)', async (item, word) => {
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    const row = () => rowOf(`tower.checklist.item.${item}`);
    expect(row().textContent).toContain(t(`tower.checklist.${word}.lineOff`));
    await tap(withText(row(), 'button', t('tower.checklist.tick')));
    await check(row(), `tower.checklist.${word}.on`);
    await typeInto(inputOf(row(), 'tower.checklist.f.why'), 'Your data says it since 3 January');
    await tap(withText(row(), 'button', t('tower.checklist.send')));
    await settle();
    expect(ticked).toEqual([['NL', item, expect.objectContaining({ value: { on: true } })]]);
  });

  it('a carrier selling trips where we only match: allowed, paying everybody within 7 days, until the country says otherwise', async () => {
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    const sells = () => rowOf('tower.checklist.item.carrier_sales');
    expect(sells().textContent).toContain(t('tower.checklist.carriers.lineOn', { n: 7 }));
    await tap(withText(sells(), 'button', t('tower.checklist.tick')));
    expect(sells().querySelector('[data-carrier-sales]')!.textContent).toContain(t('tower.checklist.carriers.onHint'));
    await typeInto(inputOf(sells(), 'tower.checklist.f.why'), 'The transport law here gives fourteen days');
    // More than a month is refused before anything is sent.
    await typeInto(inputOf(sells(), 'tower.checklist.carriers.days'), '31');
    expect((withText(sells(), 'button', t('tower.checklist.send')) as HTMLButtonElement).disabled).toBe(true);
    await typeInto(inputOf(sells(), 'tower.checklist.carriers.days'), '14');
    await tap(withText(sells(), 'button', t('tower.checklist.send')));
    await settle();
    expect(ticked).toEqual([['NL', 'carrier_sales', expect.objectContaining({ value: { on: true, payDays: 14 } })]]);
  });

  it('when two of us look at a payment: above about 100 US dollars until the country sets its own sum, and 0 for always (2027-01-01)', async () => {
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    const hand = () => rowOf('tower.checklist.item.hand_credits');
    expect(hand().textContent).toContain(t('tower.checklist.hand.line'));
    await tap(withText(hand(), 'button', t('tower.checklist.tick')));
    expect(hand().querySelector('[data-hand-credits]')!.textContent).toContain(t('tower.checklist.hand.aboveHint'));
    await typeInto(inputOf(hand(), 'tower.checklist.f.why'), 'We start carefully here');
    expect(hand().textContent).toContain(t('tower.checklist.block.handAbove'));
    await typeInto(inputOf(hand(), 'tower.checklist.hand.above'), '0');
    await tap(withText(hand(), 'button', t('tower.checklist.send')));
    await settle();
    expect(ticked).toEqual([['NL', 'hand_credits', expect.objectContaining({ value: { above: 0 } })]]);
  });

  it('selling in a chat: allowed, with about 200 US dollars an order, until the country says otherwise; an emptied box takes its own figure away (2026-12-30)', async () => {
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    const chat = () => rowOf('tower.checklist.item.chat_sales');
    expect(chat().textContent).toContain(t('tower.checklist.chat.lineOn'));
    await tap(withText(chat(), 'button', t('tower.checklist.tick')));
    const form = chat().querySelector('[data-chat-sales]')!;
    expect(form.textContent).toContain(t('tower.checklist.chat.onHint'));
    expect(form.textContent).toContain(t('tower.checklist.chat.mostHint'));
    expect(inputOf(chat(), 'tower.checklist.chat.most').value).toBe('');
    await typeInto(inputOf(chat(), 'tower.checklist.f.why'), 'The consumer law here asks more above this sum');
    // Less than one, or part of one: refused before anything is sent, and said beside the button.
    await typeInto(inputOf(chat(), 'tower.checklist.chat.most'), '0');
    expect((withText(chat(), 'button', t('tower.checklist.send')) as HTMLButtonElement).disabled).toBe(true);
    expect(chat().textContent).toContain(t('tower.checklist.block.chatMost'));
    await typeInto(inputOf(chat(), 'tower.checklist.chat.most'), '150');
    await tap(withText(chat(), 'button', t('tower.checklist.send')));
    await settle();
    expect(ticked).toEqual([['NL', 'chat_sales', expect.objectContaining({ value: { on: true, most: 150, shown: true, limit: true } })]]);
    // Turned off, with no figure of its own.
    await tap(withText(chat(), 'button', t('tower.checklist.tick')));
    await check(chat(), 'tower.checklist.chat.on');
    await typeInto(inputOf(chat(), 'tower.checklist.f.why'), 'The law here is not checked yet');
    await tap(withText(chat(), 'button', t('tower.checklist.send')));
    await settle();
    expect(ticked[1]).toEqual(['NL', 'chat_sales', expect.objectContaining({ value: { on: false, most: 0, shown: true, limit: true } })]);
    // 2026-12-31 — only our own page for sellers turned off: selling goes on.
    await tap(withText(chat(), 'button', t('tower.checklist.tick')));
    await check(chat(), 'tower.checklist.chat.shown');
    await typeInto(inputOf(chat(), 'tower.checklist.f.why'), 'The authority asked for it');
    await tap(withText(chat(), 'button', t('tower.checklist.send')));
    await settle();
    expect(ticked[2]).toEqual(['NL', 'chat_sales', expect.objectContaining({ value: { on: true, most: 0, shown: false, limit: true } })]);
    // 2026-12-31 — and only holding back buyers who do not come: selling and our own page go on.
    await tap(withText(chat(), 'button', t('tower.checklist.tick')));
    expect(chat().querySelector('[data-chat-sales]')!.textContent).toContain(t('tower.checklist.chat.limitHint'));
    await check(chat(), 'tower.checklist.chat.limit');
    await typeInto(inputOf(chat(), 'tower.checklist.f.why'), 'The authority asked for it');
    await tap(withText(chat(), 'button', t('tower.checklist.send')));
    await settle();
    expect(ticked[3]).toEqual(['NL', 'chat_sales', expect.objectContaining({ value: { on: true, most: 0, shown: true, limit: false } })]);
  });
});
