// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import { money } from './logic';
import { HubPaidCard, weekHeading, type EarnedLine, type HubEarningsView } from './screens/HubPaidCard';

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
        { kind: 'receiving', count: 1, amount: 120 },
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
};

const LINES: EarnedLine[] = [
  { at: '2026-12-15T08:00:00Z', kind: 'sort', reference: 'PCL-5', amount: 0.1 },
  { at: '2026-12-14T08:00:00Z', kind: 'sort', reference: 'PCL-4', amount: 45.5 },
  { at: '2026-12-13T00:00:00Z', kind: 'sort', reference: 'PCL-3', amount: 50 },
];

/** A stand-in server: the weeks, the list two at a time, and everything else "not here"; every read written down. */
function standIn(weeks: HubEarningsView = WEEKS) {
  const asked: string[] = [];
  const ok = (data: unknown) => ({ data, error: undefined, response: new Response(null, { status: 200 }) });
  const client = {
    GET: async (path: string, init?: { params?: { query?: Record<string, string> } }) => {
      const q = init?.params?.query ?? {};
      asked.push(q.kind ? `${path}?week=${q.week}&kind=${q.kind}&offset=${q.offset}` : path);
      if (path === '/v1/sbg/mdps/{id}/earnings') return ok(weeks);
      if (path === '/v1/sbg/mdps/{id}/earnings/lines') {
        const from = Number(q.offset);
        return ok({ week: q.week, kind: q.kind, currency: 'KES', items: LINES.slice(from, from + 2), total: LINES.length });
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
    expect(text).toContain(weekHeading(WEEKS.weeks[1], t));
    expect(text).toContain(t('mdp.paid.count.sort', { count: 3 }));
    expect(text).toContain(t('mdp.paid.count.pass_on', { count: 1 }));
    expect(text).toContain(t('mdp.paid.count.receiving', { count: 1 }));
    expect(text).toContain(money(95.6, 'KES'));
    expect(text).toContain(money(120, 'KES'));
    expect(text).toContain(t('mdp.paid.weekTotal', { amount: money(245.6, 'KES') }));
    // Last week paid nothing: said so, with no line for a kind of work not done.
    expect(text).toContain(t('mdp.paid.noneWeek'));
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

  it('its people never see the card, nor ask for it; a hub a partner pays has none of it here', async () => {
    const people = standIn();
    const actions = new Proxy({}, { get: () => () => undefined }) as never;
    const { SettingsScreen } = await import('./screens/SettingsScreen');
    const as = (role: 'clerk' | 'supervisor') => ({ phase: 'ready', hub: { mdpId: 'MDP-1', did: 'did:hub:1', name: 'Kisumu Hub', zones: [] }, staff: { shopDid: 'did:hub:1', shopName: 'Kisumu Hub', name: 'Otieno', memberId: 'ssm_2', role } }) as never;
    for (const role of ['supervisor', 'clerk'] as const) {
      await act(async () => render(<SettingsScreen state={as(role)} actions={actions} sbg={people.sbg} />, host));
      await settle();
      expect(host.textContent).not.toContain(t('mdp.paid.title'));
      await act(async () => render(null, host));
    }
    expect(people.asked.filter((p) => p.includes('/earnings'))).toEqual([]);

    const partnered = standIn({ mdpId: 'MDP-1', ours: false, currency: '', weeks: [] });
    await act(async () => render(<HubPaidCard sbg={partnered.sbg} mdpId="MDP-1" />, host));
    await settle();
    expect(partnered.asked).toContain('/v1/sbg/mdps/{id}/earnings');
    expect(host.textContent).toBe('');
  });
});
