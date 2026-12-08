// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import '../driver/english';
import { LoadOutsSheet } from './screens/LoadOutsSheet';

/*
 * 2026-12-08 — A HUB'S LOAD-OUT LIST ON THE DRIVER'S PHONE, TAPPED THROUGH (hub plan part 5): opened from its notice, it reads the
 * driver's lists; one tap confirms one — nothing typed, nothing else asked — and it then says confirmed, with no button left.
 */
const list = {
  loadOutId: 'lo_1',
  mdpId: 'MDP-1',
  hubName: 'Central Sort',
  driverDid: 'did:driver:juma',
  driverName: 'Juma',
  plate: 'KDA 123A',
  bags: [{ code: 'BAG-1', to: 'Nakuru', closedWith: 'seal', sealNumber: 'KE 123', parcels: ['P1', 'P2'] }],
  parcels: 2,
  at: '2026-12-08T10:00:00.000Z',
  by: 'Otieno',
};

function standIn() {
  const sent: Array<{ method: string; path: string; params?: unknown }> = [];
  const ok = (data: unknown) => ({ data, error: undefined, response: new Response(null, { status: 200 }) });
  const client = {
    GET: async (path: string) => (sent.push({ method: 'GET', path }), ok({ items: [list] })),
    POST: async (path: string, init: { params?: unknown }) => (sent.push({ method: 'POST', path, params: init?.params }), ok({ ...list, confirmedAt: '2026-12-08T10:05:00.000Z' })),
  };
  return { sbg: { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never, sent };
}

describe('a driver confirms a hub’s load-out list', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  it('lists the bags and confirms with one tap, nothing typed', async () => {
    const { sbg, sent } = standIn();
    await act(async () => render(<LoadOutsSheet sbg={sbg} onClose={() => undefined} />, document.body.appendChild(host)));
    await act(async () => {
      await new Promise((done) => setTimeout(done, 0));
    });
    const page = document.body;
    expect(sent).toEqual([{ method: 'GET', path: '/v1/sbg/load-outs/mine' }]);
    expect(page.textContent).toContain('Central Sort');
    expect(page.textContent).toContain('BAG-1');
    expect(page.textContent).toContain(t('driver.loadOut.seal', { seal: 'KE 123' }));
    // Nothing to type: a driver at a bay confirms, or says it is not right at the hub.
    expect(page.querySelectorAll('input, textarea').length).toBe(0);
    await tap(withText(page, 'button', t('driver.loadOut.confirm')));
    expect(sent[1]).toEqual({ method: 'POST', path: '/v1/sbg/load-outs/{loadOutId}/confirm', params: { path: { loadOutId: 'lo_1' } } });
    expect(withText(page, 'button', t('driver.loadOut.confirm'))).toBeUndefined();
    expect(page.textContent).toContain(t('driver.loadOut.confirmed', { when: '' }).trim());
  });
});
