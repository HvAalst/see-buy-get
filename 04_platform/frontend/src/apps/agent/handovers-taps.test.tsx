// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import '../agent/english';
import { HandOversView } from './screens/HandOversView';
import { RecordsScreen } from './screens/RecordsScreen';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/*
 * 2026-12-13 — THE SHOP'S HAND-OVER SHEETS, TAPPED THROUGH (the counter, round C, item 8): each sheet says what its driver said —
 * not yet, all with them, or the ones not with them; a bus driver with no app was not asked. A short one asks the shop's answer:
 * one tap for what is most often so, words only for something else, and once answered it says so with no button left.
 */
const base = { agentDid: 'did:shop', shopName: 'Mama Neema', driverBadgeId: 'BADGE-A', at: '2026-12-13T09:00:00.000Z' };
const SHEETS = [
  { ...base, manifestId: 'man_short', driverDid: 'did:amos', driverName: 'Amos K.', parcels: ['P1', 'P2'], answeredAt: '2026-12-13T09:05:00.000Z', missing: ['P2'] },
  { ...base, manifestId: 'man_ok', driverDid: 'did:juma', driverName: 'Juma', parcels: ['P3'], answeredAt: '2026-12-13T09:06:00.000Z' },
  { ...base, manifestId: 'man_wait', driverDid: 'did:juma', driverName: 'Juma', parcels: ['P4'] },
  { ...base, manifestId: 'man_bus', driverBadgeId: 'BADGE-BUS', parcels: ['P5'] },
];

function standIn() {
  const sent: Array<{ method: string; path: string; params?: unknown; body?: unknown }> = [];
  const ok = (data: unknown) => ({ data, error: undefined, response: new Response(null, { status: 200 }) });
  const client = {
    GET: async (path: string, init: { params?: unknown }) => (sent.push({ method: 'GET', path, params: init?.params }), ok({ items: path.endsWith('/handovers') ? SHEETS : [] })),
    POST: async (path: string, init: { params?: unknown; body?: { text: string } }) => {
      sent.push({ method: 'POST', path, params: init?.params, body: init?.body });
      return ok({ ...SHEETS[0], shopAnswer: { at: '2026-12-13T09:10:00.000Z', text: init.body!.text } });
    },
  };
  return { sbg: { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never, sent };
}

describe('a shop reads its hand-over sheets and answers a short one', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  const open = async () => {
    const stand = standIn();
    await act(async () => render(<HandOversView sbg={stand.sbg} did="did:shop" />, host));
    await act(async () => {
      await new Promise((done) => setTimeout(done, 0));
    });
    return stand;
  };

  it('says what each driver said, and a bus driver was not asked', async () => {
    const { sent } = await open();
    expect(sent[0]).toEqual({ method: 'GET', path: '/v1/sbg/agents/{did}/handovers', params: { path: { did: 'did:shop' } } });
    const text = host.textContent ?? '';
    expect(text).toContain('P2');
    expect(text).toContain(t('agent.handovers.waiting'));
    expect(text).toContain(t('agent.handovers.bus'));
    expect(text).toContain('BADGE-BUS');
    // One answer asked, on the short one only.
    expect(host.querySelectorAll('button').length).toBe(3);
  });

  it('answers in one tap with what is most often so', async () => {
    const { sent } = await open();
    await tap(withText(host, 'button', t('agent.handovers.onShelf')));
    expect(sent[1]).toEqual({ method: 'POST', path: '/v1/sbg/agents/{did}/handovers/{manifestId}/answer', params: { path: { did: 'did:shop', manifestId: 'man_short' } }, body: { text: t('agent.handovers.onShelf') } });
    expect(host.querySelectorAll('button').length).toBe(0);
    expect(host.textContent).toContain(t('agent.handovers.onShelf'));
  });

  it('something else: its words asked, and nothing sent without them', async () => {
    const { sent } = await open();
    await tap(withText(host, 'button', t('agent.handovers.other')));
    const send = () => withText(host, 'button', t('agent.handovers.send')) as HTMLButtonElement;
    expect(send().disabled).toBe(true);
    const box = host.querySelector('input')!;
    await act(async () => {
      box.value = ' Driver took it, signed our book ';
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(send().disabled).toBe(false);
    await tap(send());
    expect(sent[1]).toMatchObject({ method: 'POST', body: { text: 'Driver took it, signed our book' } });
  });

  // The notice that a driver said a sheet was short opens Records on the hand-overs, in one tap: no second tap on the toggle.
  it('opened from its notice, Records shows the hand-over sheets', async () => {
    const stand = standIn();
    const state = { parcelHistState: 'ready', ledgerState: 'ready' } as never;
    await act(async () => render(<RecordsScreen state={state} actions={{} as never} archive={{} as never} destination={{} as never} handOvers={{ sbg: stand.sbg, did: 'did:shop' }} handOversAsk={1} />, host));
    await act(async () => {
      await new Promise((done) => setTimeout(done, 0));
    });
    expect(stand.sent[0]).toMatchObject({ method: 'GET', path: '/v1/sbg/agents/{did}/handovers' });
    expect(withText(host, 'button', t('agent.records.handovers'))?.getAttribute('aria-pressed')).toBe('true');
    expect(host.textContent).toContain(t('agent.handovers.lede'));
  });

  // 2026-12-23 — the notices of the invoices we make for the shop open Records on Earnings, where they are, whichever was asked before.
  it('opened from a notice of its invoices, Records shows Earnings; the notice tapped last wins', async () => {
    const stand = standIn();
    const state = { parcelHistState: 'ready', ledgerState: 'ready', ledger: [], ledgerTotal: 0, ledgerQuery: { q: '', offset: 0, sort: 'newest' } } as never;
    const draw = (handOversAsk: number | null, earningsAsk: number | null) =>
      act(async () => render(<RecordsScreen state={state} actions={{} as never} archive={{} as never} destination={{} as never} handOvers={{ sbg: stand.sbg, did: 'did:shop' }} handOversAsk={handOversAsk} earningsAsk={earningsAsk} />, host));
    const shown = (key: 'agent.records.earnings' | 'agent.records.handovers') => withText(host, 'button', t(key))?.getAttribute('aria-pressed');
    await draw(null, 5);
    expect(shown('agent.records.earnings')).toBe('true');
    await draw(6, 5);
    expect(shown('agent.records.handovers')).toBe('true');
    await draw(6, 7);
    expect(shown('agent.records.earnings')).toBe('true');
    const app = readFileSync(join(__dirname, 'app.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(app).toContain("if (key === 'earnings') {\n        actions.go('records');\n        setEarningsAsk(Date.now());");
    expect(app).toContain('earningsAsk={earningsAsk}');
  });

  it('the shop app sends that notice to Records, and asks it there', () => {
    const app = readFileSync(join(__dirname, 'app.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(app).toContain("if (key === 'handovers') {\n        actions.go('records');\n        setHandOversAsk(Date.now());");
    expect(app).toContain('handOversAsk={handOversAsk}');
  });
});
