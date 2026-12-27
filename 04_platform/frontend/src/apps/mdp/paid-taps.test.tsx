// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { readerLocale, t } from '../../shared/i18n';
import { onLaunch, resetLaunchForTests } from '../../shared/launch';
import { pastLink, tap, withText } from '../../shared/taps';
import './english';
import { money } from './logic';
import { clockWords, HubPaidCard, payDay, weekHeading, type EarnedLine, type HubEarningsView } from './screens/HubPaidCard';

/*
 * 2026-12-14 — WHAT THE HUB WAS PAID, TAPPED THROUGH (the owner's rule: a hub is paid its own fee, at the custody event). In Hub
 * settings its owner reads this week and last, per kind of work, with how many and how much, as the server read them from the
 * books; a line opens the list behind it, a page at a time. Its people never see the card, nor ask for it. A hub a partner pays
 * has none of it here ("What the partner owes you" says it).
 */

const WEEKS: HubEarningsView = {
  mdpId: 'MDP-1',
  ours: true,
  currency: 'KES',
  weeks: [
    {
      week: 'this',
      from: '2026-12-13',
      to: '2026-12-19',
      total: 245.6,
      kinds: [
        { kind: 'sort', count: 3, amount: 95.6 },
        { kind: 'pass_on', count: 1, amount: 30 },
        { kind: 'receiving', count: 3, amount: 120, units: 12 },
      ],
    },
    {
      week: 'last',
      from: '2026-12-06',
      to: '2026-12-12',
      total: 0,
      kinds: [
        { kind: 'sort', count: 0, amount: 0 },
        { kind: 'pass_on', count: 0, amount: 0 },
        { kind: 'receiving', count: 0, amount: 0 },
      ],
    },
  ],
  // 2026-12-15 — what is still owed and the last payment, as the server read them from the books and the payouts.
  pay: { stillOwed: 310.5, onItsWay: 0, lastPayout: { amount: 200, status: 'settled', at: '2026-12-14T07:05:00Z', reference: 'RCPT-77' }, runsAt: '06:00' },
};

const LINES: EarnedLine[] = [
  { at: '2026-12-15T08:00:00Z', kind: 'sort', reference: 'PCL-5', amount: 0.1 },
  { at: '2026-12-14T08:00:00Z', kind: 'sort', reference: 'PCL-4', amount: 45.5 },
  { at: '2026-12-13T00:00:00Z', kind: 'sort', reference: 'PCL-3', amount: 50 },
];

/** Three store deliveries, each with the units counted in on it. */
const RECEIVED: EarnedLine[] = [
  { at: '2026-12-15T10:00:00Z', kind: 'receiving', reference: 'ARR-3', amount: 30, units: 3 },
  { at: '2026-12-15T09:00:00Z', kind: 'receiving', reference: 'ARR-2', amount: 50, units: 5 },
];

/**
 * A stand-in server: the weeks, the list two at a time, and everything else "not here"; every read written down. `refused`: the
 * weeks refused as the server refuses a supervisor its owner did not let see them (E9).
 */
function standIn(weeks: HubEarningsView = WEEKS, refused = false) {
  const asked: string[] = [];
  const ok = (data: unknown) => ({ data, error: undefined, response: new Response(null, { status: 200 }) });
  const client = {
    GET: async (path: string, init?: { params?: { query?: Record<string, string> } }) => {
      const q = init?.params?.query ?? {};
      asked.push(q.kind ? `${path}?week=${q.week}&kind=${q.kind}&offset=${q.offset}` : path);
      if (refused && path === '/v1/sbg/mdps/{id}/earnings') {
        return { data: undefined, error: { code: 'FORBIDDEN', title: 'Not yours', detail: 'What the hub was paid is read by its owner.', status: 403 }, response: new Response(null, { status: 403 }) };
      }
      if (path === '/v1/sbg/mdps/{id}/earnings') return ok(weeks);
      if (path === '/v1/sbg/mdps/{id}/earnings/lines') {
        const from = Number(q.offset);
        const lines = q.kind === 'receiving' ? RECEIVED : LINES;
        return ok({ week: q.week, kind: q.kind, currency: 'KES', items: lines.slice(from, from + 2), total: lines.length });
      }
      return { data: undefined, error: { code: 'NOT_FOUND', title: 'Not here', detail: 'Not here', status: 404 }, response: new Response(null, { status: 404 }) };
    },
  };
  return { sbg: { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never, asked };
}

const settle = () =>
  act(async () => {
    await new Promise((done) => setTimeout(done, 0));
  });

describe('what the hub was paid, in Hub settings', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });

  it('its owner reads this week and last, per kind, with how many and how much — in the hub’s money', async () => {
    const { sbg, asked } = standIn();
    const actions = new Proxy({}, { get: () => () => undefined }) as never;
    const { SettingsScreen } = await import('./screens/SettingsScreen');
    const owner = { phase: 'ready', hub: { mdpId: 'MDP-1', did: 'did:hub:1', name: 'Kisumu Hub', zones: [], currency: 'KES' }, staff: null } as never;
    await act(async () => render(<SettingsScreen state={owner} actions={actions} sbg={sbg} />, host));
    await settle();
    await settle();

    const text = host.textContent ?? '';
    expect(asked).toContain('/v1/sbg/mdps/{id}/earnings');
    expect(text).toContain(t('mdp.paid.title'));
    expect(text).toContain(weekHeading(WEEKS.weeks[0], t));
    // 2026-12-27 — last week is over: one line, its lines a tap further.
    expect(pastLink(host, weekHeading(WEEKS.weeks[1], t))).toBeDefined();
    expect(text).toContain(t('mdp.paid.count.sort', { count: 3 }));
    expect(text).toContain(t('mdp.paid.count.pass_on', { count: 1 }));
    // Receiving in units and store deliveries, never deliveries alone where the units are known.
    expect(text).toContain(t('mdp.paid.count.receivingUnits', { units: 12, count: 3 }));
    expect(text).toContain('12 units in 3 store deliveries');
    expect(text).not.toContain(t('mdp.paid.count.receiving', { count: 3 }));
    expect(text).toContain(money(95.6, 'KES'));
    expect(text).toContain(money(120, 'KES'));
    expect(text).toContain(t('mdp.paid.weekTotal', { amount: money(245.6, 'KES') }));
    expect(text).not.toContain(t('mdp.paid.noneWeek'));
    // What is still owed now, and the last payment: its amount, its state and day, its reference; and when payments are prepared.
    expect(text).toContain(t('mdp.paid.owed'));
    expect(text).toContain(money(310.5, 'KES'));
    expect(text).toContain(t('mdp.paid.lastPayment'));
    expect(text).toContain(money(200, 'KES'));
    expect(text).toContain(t('mdp.paid.lastState.settled', { date: payDay('2026-12-14T07:05:00Z') }));
    expect(text).toContain(t('mdp.paid.reference', { ref: 'RCPT-77' }));
    expect(text).toContain(t('mdp.paid.runsAt', { time: clockWords('06:00') }));
    // Nothing on its way: no line saying so.
    expect(text).not.toContain(t('mdp.paid.onItsWay', { amount: money(0, 'KES') }));
    // Last week paid nothing: said so when it is opened, with no line for a kind of work not done.
    await tap(pastLink(host, weekHeading(WEEKS.weeks[1], t)));
    expect(host.textContent).toContain(t('mdp.paid.noneWeek'));
  });

  it('2026-12-27: last week’s lines open their list from the sheet last week is in, and that list closes back to last week', async () => {
    const { sbg, asked } = standIn({ ...WEEKS, weeks: [WEEKS.weeks[0], { ...WEEKS.weeks[1], total: 95.6, kinds: [{ kind: 'sort', count: 3, amount: 95.6 }] }] });
    await act(async () => render(<HubPaidCard sbg={sbg} mdpId="MDP-1" />, host));
    await settle();
    await tap(pastLink(host, weekHeading(WEEKS.weeks[1], t)));
    const week = [...host.querySelectorAll('[role="dialog"]')].slice(-1)[0]!;
    expect(week.textContent).toContain(t('mdp.paid.weekTotal', { amount: money(95.6, 'KES') }));
    await tap([...week.querySelectorAll('button.row')].find((b) => b.querySelector('.row__t')?.textContent === t('mdp.paid.kind.sort')));
    await settle();
    expect(asked).toContain('/v1/sbg/mdps/{id}/earnings/lines?week=last&kind=sort&offset=0');
    expect(host.textContent).toContain('PCL-5');
    expect(host.querySelectorAll('[role="dialog"]')).toHaveLength(2);
  });

  it('a payment on its way is said inside what is owed; one that did not go says it is still owed; none yet says so', async () => {
    const at = '2026-12-16T07:00:00Z';
    const cases: Array<[NonNullable<HubEarningsView['pay']>, string[], string[]]> = [
      [
        { stillOwed: 95.5, onItsWay: 95, lastPayout: { amount: 95, status: 'submitted', at, reference: 'RCPT-1' }, runsAt: '06:00' },
        [t('mdp.paid.onItsWay', { amount: money(95, 'KES') }), t('mdp.paid.lastState.submitted', { date: payDay(at) }), money(95.5, 'KES')],
        [],
      ],
      [
        { stillOwed: 30.5, onItsWay: 0, lastPayout: { amount: 30, status: 'failed', at } },
        [t('mdp.paid.lastState.failed', { date: payDay(at) }), money(30.5, 'KES'), money(30, 'KES')],
        [t('mdp.paid.reference', { ref: '' }).trim(), t('mdp.paid.runsAt', { time: clockWords('06:00') })],
      ],
      [{ stillOwed: 12, onItsWay: 0, lastPayout: { amount: 12, status: 'requested', at } }, [t('mdp.paid.lastState.requested', { date: payDay(at) })], []],
      [{ stillOwed: 12, onItsWay: 0, lastPayout: { amount: 12, status: 'reversed', at } }, [t('mdp.paid.lastState.reversed', { date: payDay(at) })], []],
      [{ stillOwed: 0, onItsWay: 0 }, [t('mdp.paid.lastNone'), money(0, 'KES')], [t('mdp.paid.lastState.settled', { date: payDay(at) })]],
    ];
    for (const [pay, said, unsaid] of cases) {
      const { sbg } = standIn({ ...WEEKS, pay });
      await act(async () => render(<HubPaidCard sbg={sbg} mdpId="MDP-1" />, host));
      await settle();
      const text = host.textContent ?? '';
      for (const s of said) expect(text).toContain(s);
      for (const s of unsaid) expect(text).not.toContain(s);
      await act(async () => render(null, host));
    }
  });

  it('the receiving line opens each store delivery with the units counted in on it', async () => {
    const { sbg, asked } = standIn();
    await act(async () => render(<HubPaidCard sbg={sbg} mdpId="MDP-1" />, host));
    await settle();
    await tap([...host.querySelectorAll('button.row')].find((b) => b.querySelector('.row__t')?.textContent === t('mdp.paid.kind.receiving')));
    await settle();
    expect(asked).toContain('/v1/sbg/mdps/{id}/earnings/lines?week=this&kind=receiving&offset=0');
    const rows = [...document.body.querySelectorAll('.row--static')].filter((r) => r.textContent?.includes('ARR-'));
    expect(rows.map((r) => r.querySelector('.row__t')?.textContent)).toEqual(['ARR-3', 'ARR-2']);
    expect(rows[0].textContent).toContain(t('mdp.paid.units', { count: 3 }));
    expect(rows[1].textContent).toContain(t('mdp.paid.units', { count: 5 }));
    expect(rows[1].textContent).toContain('5 units counted in');
  });

  it('a line opens the list behind it, newest first, and “Show more” reads on', async () => {
    const { sbg, asked } = standIn();
    await act(async () => render(<HubPaidCard sbg={sbg} mdpId="MDP-1" />, host));
    await settle();
    // The line: its kind, how many and how much, in one button.
    await tap([...host.querySelectorAll('button.row')].find((b) => b.querySelector('.row__t')?.textContent === t('mdp.paid.kind.sort')));
    await settle();
    const sheet = document.body;
    expect(asked).toContain('/v1/sbg/mdps/{id}/earnings/lines?week=this&kind=sort&offset=0');
    expect(sheet.textContent).toContain('PCL-5');
    expect(sheet.textContent).toContain('PCL-4');
    expect(sheet.textContent).not.toContain('PCL-3');
    expect(sheet.textContent).toContain(t('mdp.paid.shown', { shown: 2, total: 3 }));
    await tap(withText(sheet, 'button', t('mdp.paid.more')));
    await settle();
    expect(asked).toContain('/v1/sbg/mdps/{id}/earnings/lines?week=this&kind=sort&offset=2');
    expect(sheet.textContent).toContain('PCL-3');
    expect(sheet.textContent).toContain(money(45.5, 'KES'));
    // All read: no more to show.
    expect(withText(sheet, 'button', t('mdp.paid.more'))).toBeUndefined();
  });

  it('a morning run that passed the hub by says why; no payout number yet opens Settings on the payout number in one tap', async () => {
    resetLaunchForTests();
    const opened: string[] = [];
    const stop = onLaunch('settings', (page) => opened.push(page));
    const at = '2026-12-16T03:00:00Z';
    const owed = (passedBy: NonNullable<HubEarningsView['pay']>['passedBy'], stillOwed = 50) => standIn({ ...WEEKS, pay: { stillOwed, onItsWay: 0, passedBy, runsAt: '06:00' } });
    const title = t('mdp.paid.passedBy.title', { date: payDay(at) });

    // No payout number yet: why, in plain words, and the one tap to where it is set.
    const none = owed({ reason: 'no_number', at });
    await act(async () => render(<HubPaidCard sbg={none.sbg} mdpId="MDP-1" />, host));
    await settle();
    expect(host.textContent).toContain(title);
    expect(host.textContent).toContain(t('mdp.paid.passedBy.no_number'));
    expect(host.textContent).toContain('You have no payout number yet');
    await tap(withText(host, 'button', t('mdp.paid.passedBy.setNumber')));
    expect(opened).toEqual(['payout']);
    await act(async () => render(null, host));

    // Set since: said as ready, with nothing to tap.
    const ready = owed({ reason: 'no_number', at, numberReady: true });
    await act(async () => render(<HubPaidCard sbg={ready.sbg} mdpId="MDP-1" />, host));
    await settle();
    expect(host.textContent).toContain(t('mdp.paid.passedBy.ready'));
    expect(host.textContent).not.toContain(t('mdp.paid.passedBy.no_number'));
    expect(withText(host, 'button', t('mdp.paid.passedBy.setNumber'))).toBeUndefined();
    await act(async () => render(null, host));

    // Every other reason: said, with no button — nothing for the hub to do.
    for (const reason of ['below_minimum', 'not_paid_out', 'number_new', 'cash_short', 'other'] as const) {
      const one = owed({ reason, at, ...(reason === 'number_new' ? { until: '2026-12-17T03:00:00Z' } : {}) });
      await act(async () => render(<HubPaidCard sbg={one.sbg} mdpId="MDP-1" />, host));
      await settle();
      expect(host.textContent).toContain(title);
      expect(host.textContent).toContain(t(`mdp.paid.passedBy.${reason}`, { until: new Date('2026-12-17T03:00:00Z').toLocaleString(readerLocale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) }));
      expect(withText(host, 'button', t('mdp.paid.passedBy.setNumber'))).toBeUndefined();
      await act(async () => render(null, host));
    }

    // Nothing owed: nothing said, whatever the run said.
    const paidUp = owed({ reason: 'cash_short', at }, 0);
    await act(async () => render(<HubPaidCard sbg={paidUp.sbg} mdpId="MDP-1" />, host));
    await settle();
    expect(host.textContent).not.toContain(title);
    stop();
    resetLaunchForTests();
  });

  it('a clerk never sees the card, nor asks for it; a supervisor not let see it is shown nothing — no refusal; a hub a partner pays has none of it here', async () => {
    const passed = { ...WEEKS, pay: { stillOwed: 50, onItsWay: 0, passedBy: { reason: 'no_number' as const, at: '2026-12-16T03:00:00Z' } } };
    const people = standIn(passed);
    const notLet = standIn(passed, true);
    const actions = new Proxy({}, { get: () => () => undefined }) as never;
    const { SettingsScreen } = await import('./screens/SettingsScreen');
    const as = (role: 'clerk' | 'supervisor') => ({ phase: 'ready', hub: { mdpId: 'MDP-1', did: 'did:hub:1', name: 'Kisumu Hub', zones: [] }, staff: { shopDid: 'did:hub:1', shopName: 'Kisumu Hub', name: 'Otieno', memberId: 'ssm_2', role } }) as never;
    for (const [role, server] of [['supervisor', notLet], ['clerk', people]] as const) {
      await act(async () => render(<SettingsScreen state={as(role)} actions={actions} sbg={server.sbg} />, host));
      await settle();
      expect(host.textContent).not.toContain('What the hub was paid is read by its owner.');
      expect(host.textContent).not.toContain(t('mdp.paid.title'));
      // Nor what is owed to the hub, nor its last payment.
      expect(host.textContent).not.toContain(t('mdp.paid.owed'));
      expect(host.textContent).not.toContain(t('mdp.paid.lastPayment'));
      // Nor why a payment passed the hub by, nor the button to set its payout number.
      expect(host.textContent).not.toContain(t('mdp.paid.passedBy.title', { date: payDay('2026-12-16T03:00:00Z') }));
      expect(withText(host, 'button', t('mdp.paid.passedBy.setNumber'))).toBeUndefined();
      await act(async () => render(null, host));
    }
    // The clerk's phone never asked; the supervisor's asked once, and the server said no.
    expect(people.asked.filter((p) => p.includes('/earnings'))).toEqual([]);
    expect(notLet.asked.filter((p) => p.includes('/earnings'))).toEqual(['/v1/sbg/mdps/{id}/earnings']);

    const partnered = standIn({ mdpId: 'MDP-1', ours: false, currency: '', weeks: [] });
    await act(async () => render(<HubPaidCard sbg={partnered.sbg} mdpId="MDP-1" />, host));
    await settle();
    expect(partnered.asked).toContain('/v1/sbg/mdps/{id}/earnings');
    expect(host.textContent).toBe('');
  });

  it('a supervisor its owner let see it reads the card as the owner does — what is owed and why a payment passed by — with nothing to set (E9)', async () => {
    const server = standIn({ ...WEEKS, pay: { stillOwed: 50, onItsWay: 0, passedBy: { reason: 'no_number', at: '2026-12-16T03:00:00Z' } } });
    const actions = new Proxy({}, { get: () => () => undefined }) as never;
    const { SettingsScreen } = await import('./screens/SettingsScreen');
    const supervisor = { phase: 'ready', hub: { mdpId: 'MDP-1', did: 'did:hub:1', name: 'Kisumu Hub', zones: [] }, staff: { shopDid: 'did:hub:1', shopName: 'Kisumu Hub', name: 'Achieng', memberId: 'ssm_1', role: 'supervisor' } } as never;
    await act(async () => render(<SettingsScreen state={supervisor} actions={actions} sbg={server.sbg} />, host));
    await settle();
    expect(host.textContent).toContain(t('mdp.paid.title'));
    expect(host.textContent).toContain(t('mdp.paid.owed'));
    expect(host.textContent).toContain(t('mdp.paid.passedBy.title', { date: payDay('2026-12-16T03:00:00Z') }));
    // The payout number is the owner's to set: no button to it.
    expect(withText(host, 'button', t('mdp.paid.passedBy.setNumber'))).toBeUndefined();
  });
});
