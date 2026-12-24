// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import { hubTabOf, hubTabs } from './logic';
import { OpenLongerCard } from './screens/OpenLongerCard';

/*
 * 2026-12-24 — OPEN LONGER TODAY ON THE HUB'S HOME, tapped through on a page, and THE FOOTER ON EVERY SCREEN (the owner: "I am
 * missing the footer icons in the hub app for faster navigation. Also since a hub can be hectic, it should be very easy to keep
 * the hub a bit longer open"). The card reads the hub's own entry; a later time is two taps and nothing typed, its owner's and a
 * supervisor's; a clerk reads the line. The footer is there before the hub is approved, its settings on it.
 */
const CHOICES = [
  { minutes: 30, until: '18:30' },
  { minutes: 60, until: '19:00' },
  { minutes: 120, until: '20:00' },
];
const USUAL = { openNow: { open: true, until: '18:00' }, longer: { day: '2026-12-14', usual: '18:00', choices: CHOICES } };
const LATER = { openNow: { open: true, until: '19:00', longer: true }, longer: { day: '2026-12-14', usual: '18:00', until: '19:00', choices: CHOICES } };

function standIn(read: unknown, said: unknown = LATER) {
  const sent: Array<{ method: string; path: string; body?: unknown }> = [];
  const ok = (data: unknown) => ({ data, error: undefined, response: new Response(null, { status: 200 }) });
  const client = {
    GET: async (path: string) => (sent.push({ method: 'GET', path }), ok(read)),
    POST: async (path: string, init: { body?: unknown }) => {
      sent.push({ method: 'POST', path, body: init?.body });
      return (said as { error?: unknown }).error ? { data: undefined, error: (said as { error: unknown }).error } : ok(said);
    },
  };
  return { sbg: { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never, sent };
}

const settle = () =>
  act(async () => {
    await new Promise((done) => setTimeout(done, 0));
  });

describe('open longer today, on the hub’s Home', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    document.body.innerHTML = '';
  });
  const button = (words: string) => withText(document.body, 'button', words) as HTMLButtonElement | undefined;

  it('says until when the hub is open today; two taps keep it open an hour longer, and the card says so', async () => {
    const { sbg, sent } = standIn(USUAL);
    await act(async () => render(<OpenLongerCard sbg={sbg} mdpId="MDP-9" mayMove />, host));
    await settle();
    expect(host.textContent).toContain(t('agent.longer.today', { until: '18:00' }));
    await tap(button(t('agent.longer.open')));
    expect(document.body.querySelector('input')).toBeNull();
    await tap(button(t('agent.longer.by60', { until: '19:00' })));
    await settle();
    expect(sent.filter((s) => s.method === 'POST')).toEqual([{ method: 'POST', path: '/v1/sbg/mdps/{id}/open-longer', body: { minutes: 60 } }]);
    expect(host.textContent).toContain(t('agent.longer.now', { until: '19:00' }));
    expect(host.textContent).not.toContain(t('agent.longer.today', { until: '18:00' }));
    // What was said can be changed, or taken back.
    expect(button(t('agent.longer.change'))).toBeTruthy();
  });

  it('a clerk reads the line and is offered nothing', async () => {
    const { sbg, sent } = standIn(LATER);
    await act(async () => render(<OpenLongerCard sbg={sbg} mdpId="MDP-9" mayMove={false} />, host));
    await settle();
    expect(host.textContent).toContain(t('agent.longer.now', { until: '19:00' }));
    expect(host.querySelector('button')).toBeNull();
    expect(sent.every((s) => s.method === 'GET')).toBe(true);
  });

  it('says nothing on a day the hub keeps no hours, or once it has closed and no later time is left', async () => {
    const { sbg } = standIn({ openNow: { open: false, opensDay: 'tue', opensAt: '07:00' } });
    await act(async () => render(<OpenLongerCard sbg={sbg} mdpId="MDP-9" mayMove />, host));
    await settle();
    expect(host.textContent).toBe('');
  });

  it('a step the server refuses is said in its words, and the card reads the hub’s hours again', async () => {
    const { sbg, sent } = standIn(USUAL, { error: { code: 'INVALID_STATE', status: 400, title: 'Not allowed in the current state', detail: 'Today’s closing time cannot be moved to that.', retryable: false } });
    await act(async () => render(<OpenLongerCard sbg={sbg} mdpId="MDP-9" mayMove />, host));
    await settle();
    await tap(button(t('agent.longer.open')));
    await tap(button(t('agent.longer.by30', { until: '18:30' })));
    await settle();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('cannot be moved');
    expect(sent.filter((s) => s.method === 'GET').length).toBeGreaterThanOrEqual(2);
    expect(host.textContent).toContain(t('agent.longer.today', { until: '18:00' }));
  });
});

describe('the hub’s footer, on every screen', () => {
  const keys = (open: boolean) => hubTabs({ open, atTheDoor: 2, unsorted: 5 }, t);

  it('five tabs once approved, the hub’s settings the last, with the counts on what waits', () => {
    expect(keys(true).map((i) => [i.key, i.label, i.badge, Boolean(i.disabled)])).toEqual([
      ['home', t('mdp.nav.home'), undefined, false],
      ['arrivals', t('mdp.nav.arrivals'), 2, false],
      ['sort', t('mdp.nav.sort'), 5, false],
      ['load', t('mdp.nav.bags'), undefined, false],
      ['settings', t('mdp.settings.title'), undefined, false],
    ]);
  });

  it('before it is approved the footer is there too: My hub and Hub settings work, the floor’s three are off and count nothing', () => {
    expect(keys(false).map((i) => [i.key, Boolean(i.disabled), i.badge])).toEqual([
      ['home', false, undefined],
      ['arrivals', true, undefined],
      ['sort', true, undefined],
      ['load', true, undefined],
      ['settings', false, undefined],
    ]);
  });

  it('is drawn by the app whether or not the floor is open: no condition stands before it', () => {
    const src = readFileSync('src/apps/mdp/app.tsx', 'utf8');
    expect(src).toContain('<BottomNav<Tab> items={tabs} active={tab}');
    expect(src).not.toMatch(/\? <BottomNav/);
    expect(src).toContain('hubTabs({ open: floorOpen(state.hub), atTheDoor, unsorted }, t)');
  });

  it('marks the tab a screen belongs to: the settings and the fee near them under Hub settings', () => {
    expect(['home', 'drop', 'sort', 'load', 'newtote', 'arrivals', 'arrival', 'settings', 'rates', 'attention', 'print'].map(hubTabOf)).toEqual([
      'home',
      'sort',
      'sort',
      'load',
      'load',
      'arrivals',
      'arrivals',
      'settings',
      'settings',
      'home',
      'home',
    ]);
  });
});
