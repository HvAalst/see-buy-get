// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import '../driver/english';
import { HandedLooseSheet } from './screens/HandedLooseSheet';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/*
 * 2026-12-13 — THE LOOSE PARCELS A SHOP HANDED A DRIVER, ON THEIR PHONE, TAPPED THROUGH (the counter, round C, item 8): opened from
 * its notice, it reads the driver's sheets; one tap says all are with them; "Some are not" lists the sheet's parcels to tick, and
 * sends only those ticked. Nothing typed.
 */
const sheet = (manifestId: string, parcels: string[]) => ({
  manifestId,
  agentDid: 'did:shop',
  shopName: 'Mama Neema',
  driverBadgeId: 'BADGE-A',
  driverDid: 'did:amos',
  parcels,
  at: '2026-12-13T09:00:00.000Z',
});

function standIn() {
  const sent: Array<{ method: string; path: string; params?: unknown; body?: unknown }> = [];
  const ok = (data: unknown) => ({ data, error: undefined, response: new Response(null, { status: 200 }) });
  const items = [sheet('man_1', ['P1', 'P2']), sheet('man_2', ['P3', 'P4', 'P5'])];
  const client = {
    GET: async (path: string) => (sent.push({ method: 'GET', path }), ok({ items })),
    POST: async (path: string, init: { params?: { path: { manifestId: string } }; body?: { missing: string[] } }) => {
      sent.push({ method: 'POST', path, params: init?.params, body: init?.body });
      const was = items.find((s) => s.manifestId === init.params!.path.manifestId)!;
      const missing = init.body?.missing ?? [];
      return ok({ ...was, answeredAt: '2026-12-13T09:05:00.000Z', ...(missing.length ? { missing } : {}) });
    },
  };
  return { sbg: { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never, sent };
}

describe('a driver confirms the loose parcels a shop handed them', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  it('all with them in one tap; some not: ticks those, and sends only them', async () => {
    const { sbg, sent } = standIn();
    await act(async () => render(<HandedLooseSheet sbg={sbg} onClose={() => undefined} />, host));
    await act(async () => {
      await new Promise((done) => setTimeout(done, 0));
    });
    const page = document.body;
    expect(sent).toEqual([{ method: 'GET', path: '/v1/sbg/handed-loose/mine' }]);
    expect(page.textContent).toContain('Mama Neema');
    expect(page.textContent).toContain(t('driver.handedLoose.count', { n: 2 }));
    expect(page.querySelectorAll('input, textarea').length).toBe(0);
    // The first: all with them, one tap.
    await tap(page.querySelectorAll('section.card')[0].querySelector('button'));
    expect(sent[1]).toEqual({ method: 'POST', path: '/v1/sbg/handed-loose/{manifestId}/answer', params: { path: { manifestId: 'man_1' } }, body: { missing: [] } });
    expect(page.textContent).toContain(t('driver.handedLoose.confirmed', { when: '' }).split(':')[0]);
    // The second: some are not — its parcels to tick; nothing is sent until one is ticked.
    await tap(withText(page, 'button', t('driver.handedLoose.someNot')));
    const send = () => withText(page, 'button', t('driver.handedLoose.sendMissing')) as HTMLButtonElement;
    expect(send().disabled).toBe(true);
    await tap(withText(page, '[role="checkbox"]', 'P4'));
    expect(send().disabled).toBe(false);
    await tap(send());
    expect(sent[2]).toEqual({ method: 'POST', path: '/v1/sbg/handed-loose/{manifestId}/answer', params: { path: { manifestId: 'man_2' } }, body: { missing: ['P4'] } });
    expect(page.textContent).toContain('P4');
    expect(withText(page, 'button', t('driver.handedLoose.allWithMe'))).toBeUndefined();
    expect(page.querySelectorAll('input, textarea').length).toBe(0);
  });

  // Its notice opens the sheet, on whatever screen the driver is on: one tap (the rule: fewer taps for drivers).
  it('the driver app opens the sheet from its notice', () => {
    const app = readFileSync(join(__dirname, 'app.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(app).toContain("if (key === 'handed-loose') return setHandedLooseOpen(true);");
    expect(app).toContain('{handedLooseOpen ? <HandedLooseSheet sbg={sbg} onClose={() => setHandedLooseOpen(false)} /> : null}');
  });
});
