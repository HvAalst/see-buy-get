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

/*
 * 2026-12-10 — THE HUB'S CLOCK, CHOSEN BY ITS OWNER (the coordinator: as a device asks its time zone). Where the hub's country keeps
 * several clocks and none is known, its owner taps “Choose the hub’s clock”, then one of the country's, by place, name and time now:
 * one tap keeps it. A supervisor and the hub's people are told who chooses, with no button; the chosen one is marked in words.
 */
describe('the hub’s clock, chosen by its owner', () => {
  const CHOICES = [
    { zone: 'Africa/Kinshasa', now: '10:00' },
    { zone: 'Africa/Lubumbashi', now: '11:00' },
  ];
  const NONE: HubCutOffsView = { mdpId: 'MDP-9', required: false, missing: false, stops: [stop], clocks: CHOICES };
  const CHOSEN: HubCutOffsView = { ...NONE, zone: 'Africa/Lubumbashi', zoneName: 'Central Africa Time', clockFrom: 'owner' };
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  /** Reads answer `read`; the clock kept answers `kept`. */
  function server(read: HubCutOffsView, kept: HubCutOffsView = CHOSEN) {
    const sent: Array<{ method: string; path: string; body?: unknown }> = [];
    const ok = (data: unknown) => ({ data, error: undefined, response: new Response(null, { status: 200 }) });
    const client = {
      GET: async (path: string) => (sent.push({ method: 'GET', path }), ok(read)),
      PUT: async (path: string, init: { body?: unknown }) => (sent.push({ method: 'PUT', path, body: init?.body }), ok(kept)),
    };
    return { sbg: { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never, sent };
  }
  const rowOf = (place: string) => [...document.body.querySelectorAll('.sheet button.row, [role="dialog"] button.row')].find((b) => b.querySelector('.row__t')?.textContent?.trim().replace(/^✓ /, '') === place) as HTMLButtonElement | undefined;

  it('its owner taps “Choose the hub’s clock”, then a clock of its country: one tap keeps it, and the card reads on it', async () => {
    const { sbg, sent } = server(NONE);
    await act(async () => render(<HubCutOffsCard sbg={sbg} mdpId="MDP-9" staff={false} owner />, host));
    await settle();
    expect(host.textContent).toContain(t('mdp.cutOffs.noClock'));
    // No clock: a stop’s week does not open yet.
    expect(host.querySelector('button.row')).toBeNull();
    await tap(withText(host, 'button', t('mdp.cutOffs.chooseClock')));
    expect(document.body.textContent).toContain(t('mdp.hubClock.title'));
    expect(document.body.querySelector(`[aria-label="${t('mdp.hubClock.listLabel')}"]`)).not.toBeNull();
    // Each by its place, its name and the time there now; none marked chosen yet.
    expect(rowOf('Kinshasa')).toBeDefined();
    expect(rowOf('Lubumbashi')?.textContent).toContain('11:00');
    expect(document.body.querySelector('[aria-current="true"]')).toBeNull();
    await tap(rowOf('Lubumbashi'));
    await settle();
    expect(sent[sent.length - 1]).toEqual({ method: 'PUT', path: '/v1/sbg/mdps/{id}/clock', body: { timeZone: 'Africa/Lubumbashi' } });
    expect(document.body.textContent).not.toContain(t('mdp.hubClock.body'));
    expect(host.textContent).toContain(t('mdp.cutOffs.clock', { zone: 'Central Africa Time' }));
    expect(host.textContent).toContain(t('mdp.cutOffs.clockFrom.owner'));
    expect(host.textContent).toContain(t('mdp.hubClock.saved'));
    expect(withText(host, 'button', t('mdp.cutOffs.chooseClock'))).toBeUndefined();
    // Its stops open now, and the clock can be changed in one tap.
    expect(host.querySelector('button.row')).not.toBeNull();
    await tap(withText(host, 'button', t('mdp.cutOffs.changeClock')));
    expect(rowOf('Lubumbashi')?.getAttribute('aria-current')).toBe('true');
    expect(rowOf('Lubumbashi')?.querySelector('.row__t')?.textContent).toBe('✓ Lubumbashi');
    expect(rowOf('Kinshasa')?.getAttribute('aria-current')).toBeNull();
  });

  it('a supervisor and the hub’s people are told the owner chooses, with no button; a clock from the pin is said so', async () => {
    for (const staff of [false, true]) {
      const { sbg } = server(NONE);
      await act(async () => render(<HubCutOffsCard sbg={sbg} mdpId="MDP-9" staff={staff} />, host));
      await settle();
      expect([staff, host.textContent?.includes(t('mdp.cutOffs.clockOwnerChooses'))]).toEqual([staff, true]);
      expect(withText(host, 'button', t('mdp.cutOffs.chooseClock'))).toBeUndefined();
      expect(withText(host, 'button', t('mdp.cutOffs.changeClock'))).toBeUndefined();
      await act(async () => render(null, host));
    }
    const pinned = server({ ...NONE, zone: 'Africa/Kinshasa', zoneName: 'West Africa Time', clockFrom: 'pin' });
    await act(async () => render(<HubCutOffsCard sbg={pinned.sbg} mdpId="MDP-9" staff={false} owner />, host));
    await settle();
    expect(host.textContent).toContain(t('mdp.cutOffs.clockFrom.pin'));
    expect(host.textContent).not.toContain(t('mdp.cutOffs.clockFrom.owner'));
    expect(withText(host, 'button', t('mdp.cutOffs.changeClock'))).toBeDefined();
  });

  it('a country of one clock offers nothing to choose, to anybody', async () => {
    const { sbg } = server({ ...VIEW, clockFrom: 'country' });
    await act(async () => render(<HubCutOffsCard sbg={sbg} mdpId="MDP-1" staff={false} owner />, host));
    await settle();
    expect(withText(host, 'button', t('mdp.cutOffs.chooseClock'))).toBeUndefined();
    expect(withText(host, 'button', t('mdp.cutOffs.changeClock'))).toBeUndefined();
    expect(host.textContent).not.toContain(t('mdp.cutOffs.clockOwnerChooses'));
  });

  it('2026-12-10: the notice “Choose your hub’s clock again” (?go=clock) opens the choice for its owner, once the card has read', async () => {
    const shown: string[] = [];
    const { sbg } = server({ ...NONE, zone: 'Africa/Kinshasa', zoneName: 'West Africa Time', clockFrom: 'pin' });
    await act(async () => render(<HubCutOffsCard sbg={sbg} mdpId="MDP-9" staff={false} owner clockAsk={1} onClockShown={() => shown.push('owner')} />, host));
    await settle();
    expect(document.body.textContent).toContain(t('mdp.hubClock.title'));
    expect(rowOf('Lubumbashi')).toBeDefined();
    // The ask is let go once shown.
    expect(shown).toEqual(['owner']);
  });

  it('…and opens nothing for a supervisor, the hub’s people, or where its country keeps one clock; the ask is let go all the same', async () => {
    const cases: Array<[string, HubCutOffsView, boolean, boolean]> = [
      ['supervisor', NONE, false, false],
      ['people', NONE, true, false],
      ['one clock', { ...VIEW, clockFrom: 'country' }, false, true],
    ];
    for (const [who, view, staff, owner] of cases) {
      const shown: string[] = [];
      const { sbg } = server(view);
      await act(async () => render(<HubCutOffsCard sbg={sbg} mdpId="MDP-9" staff={staff} owner={owner} clockAsk={1} onClockShown={() => shown.push(who)} />, host));
      await settle();
      expect([who, document.body.textContent?.includes(t('mdp.hubClock.title'))]).toEqual([who, false]);
      expect(shown).toEqual([who]);
      await act(async () => render(null, host));
    }
  });
});
