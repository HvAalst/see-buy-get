// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import { HubCutOffsCard } from './screens/HubCutOffsCard';
import { CutOffHomeCard } from './screens/CutOffHomeCard';
import type { HubCutOffsView } from './outOnTime';

/*
 * 2026-12-08 — CUT-OFF TIMES, TAPPED THROUGH (hub plan part 5; the owner, D9: "a"). The owner opens a stop and sets its week —
 * Sunday first, a time a day, a day left empty has none — and only the days with a time are sent; the hub's people read the
 * times and open nothing; a sort centre with none is told so on Home, its owner one tap from setting them; the half hour before
 * a stop's cut-off is said on Home with the way to its bags.
 */
const stop = { nextStopId: 'did:shop:nakuru', label: 'Nakuru Shop', kind: 'pudo' as const, days: { tue: '16:00' }, bags: 2, parcels: 5 };
const VIEW: HubCutOffsView = { mdpId: 'MDP-1', zone: 'Africa/Nairobi', zoneName: 'East Africa Time', required: false, missing: false, stops: [stop] };

function standIn(view: HubCutOffsView) {
  const sent: Array<{ method: string; path: string; body?: unknown }> = [];
  const ok = (data: unknown) => ({ data, error: undefined, response: new Response(null, { status: 200 }) });
  const client = {
    GET: async (path: string) => (sent.push({ method: 'GET', path }), ok(view)),
    PUT: async (path: string, init: { body?: unknown }) => (sent.push({ method: 'PUT', path, body: init?.body }), ok(view)),
  };
  return { sbg: { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never, sent };
}

const settle = () =>
  act(async () => {
    await new Promise((done) => setTimeout(done, 0));
  });

describe('cut-off times in Hub settings and on Home', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  it('its owner opens a stop, sets a day’s time and saves: only the days with a time are sent', async () => {
    const { sbg, sent } = standIn(VIEW);
    await act(async () => render(<HubCutOffsCard sbg={sbg} mdpId="MDP-1" staff={false} />, host));
    await settle();
    expect(sent[0]).toEqual({ method: 'GET', path: '/v1/sbg/mdps/{id}/cut-offs' });
    expect(document.body.textContent).toContain('Nakuru Shop');
    await tap(host.querySelector('button.row'));
    const inputs = [...document.body.querySelectorAll('input[type="time"]')] as HTMLInputElement[];
    // Sunday first, seven days, the one set already there.
    expect(inputs.map((i) => i.id)).toEqual(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => `cut-off-${d}`));
    expect(inputs[2].value).toBe('16:00');
    await act(async () => {
      inputs[1].value = '09:30';
      inputs[1].dispatchEvent(new Event('change', { bubbles: true }));
    });
    await tap(withText(document.body, 'button', t('mdp.cutOffs.save')));
    expect(sent[sent.length - 1]).toEqual({ method: 'PUT', path: '/v1/sbg/mdps/{id}/cut-offs', body: { nextStopId: 'did:shop:nakuru', days: { mon: '09:30', tue: '16:00' } } });
  });

  it('the hub’s people read the times and open nothing', async () => {
    const { sbg } = standIn(VIEW);
    await act(async () => render(<HubCutOffsCard sbg={sbg} mdpId="MDP-1" staff />, host));
    await settle();
    expect(host.querySelector('button.row')).toBeNull();
    expect(host.textContent).toContain(t('mdp.cutOffs.ownerSets'));
  });

  it('on Home: a sort centre with none is told, its owner one tap from Hub settings; the half hour before one, its bags one tap away', async () => {
    const went: string[] = [];
    const { sbg } = standIn({ ...VIEW, required: true, missing: true, stops: [{ ...stop, days: {} }] });
    await act(async () => render(<CutOffHomeCard sbg={sbg} mdpId="MDP-1" staff={false} go={(s) => went.push(s)} />, host));
    await settle();
    expect(host.textContent).toContain(t('mdp.cutOffs.missingTitle'));
    await tap(withText(host, 'button', t('mdp.cutOffs.set')));
    expect(went).toEqual(['settings']);

    await act(async () => render(null, host));
    const soon = standIn({ ...VIEW, stops: [{ ...stop, next: { day: '2026-12-08', weekday: 'tue', clock: '16:00', at: '2026-12-08T13:00:00.000Z', soon: true } }] });
    await act(async () => render(<CutOffHomeCard sbg={soon.sbg} mdpId="MDP-1" staff go={(s) => went.push(s)} />, host));
    await settle();
    expect(host.textContent).toContain(t('mdp.cutOffs.soonTitle', { stop: 'Nakuru Shop', clock: '16:00' }));
    await tap(withText(host, 'button', t('mdp.cutOffs.toBags')));
    expect(went).toEqual(['settings', 'load']);
  });

  it('on Home: nothing at all where none is missing and none is near', async () => {
    const { sbg } = standIn(VIEW);
    await act(async () => render(<CutOffHomeCard sbg={sbg} mdpId="MDP-1" staff={false} go={() => undefined} />, host));
    await settle();
    expect(host.innerHTML).toBe('');
  });
});
