// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { longerLine, type Longer } from '../../shared/OpenLonger';
import { tap, withText } from '../../shared/taps';
import './english';
import { ShopOpenActions } from './screens/HomeScreen';
import type { AgentView } from './types';

/*
 * 2026-12-24 — OPEN LONGER TODAY IN THE SHOP APP, tapped through on a page (the owner: "it should be very easy to keep the hub a bit
 * longer open … Same extra time for a shop in fact"). Beside "Close for now" on My shop: one link, then one tap on a later time.
 * Nothing is typed; the time that is set carries a tick and cannot be tapped again; the usual time is one tap back.
 */
const CHOICES = [
  { minutes: 30, until: '18:30' },
  { minutes: 60, until: '19:00' },
  { minutes: 120, until: '20:00' },
];
const longer = (over: Partial<Longer> = {}): Longer => ({ day: '2026-12-14', usual: '18:00', choices: CHOICES, ...over });
const shop = (over: Partial<AgentView> = {}): AgentView => ({ agentId: 'ag_1', did: 'did:glos:agent:1', shopName: 'Mama Njeri', zone: 'Z-A', openState: 'open', pricePerParcel: 1.5, status: 'ACTIVE', balance: 10, ...over }) as AgentView;

describe('open longer today, on My shop', () => {
  let host: HTMLElement;
  const mount = async (agent: AgentView, busy: string | null = null) => {
    const actions = { setOpen: vi.fn(async () => undefined), openLonger: vi.fn(async () => undefined) };
    const closeAsked = vi.fn();
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(<ShopOpenActions agent={agent} busy={busy} onCloseAsk={closeAsked} actions={actions} />, host));
    return { actions, closeAsked };
  };
  afterEach(async () => {
    await act(async () => render(null, host));
    document.body.innerHTML = '';
  });
  const button = (words: string) => withText(document.body, 'button', words) as HTMLButtonElement | undefined;

  it('one link beside “Close for now”, then one tap on a later time: the step is sent and nothing is typed', async () => {
    const { actions } = await mount(shop({ longer: longer() }));
    expect(button(t('agent.home.closeForNow'))).toBeTruthy();
    await tap(button(t('agent.longer.open')));
    expect(document.body.textContent).toContain(t('agent.longer.lede', { usual: '18:00' }));
    expect(document.body.textContent).toContain(t('agent.longer.seen'));
    expect(button(t('agent.longer.by30', { until: '18:30' }))).toBeTruthy();
    expect(button(t('agent.longer.by120', { until: '20:00' }))).toBeTruthy();
    // Nothing to type, and no way back to a usual time that was never left.
    expect(document.body.querySelector('input')).toBeNull();
    expect(button(t('agent.longer.usual', { usual: '18:00' }))).toBeUndefined();
    await tap(button(t('agent.longer.by60', { until: '19:00' })));
    expect(actions.openLonger.mock.calls).toEqual([[60]]);
    // The sheet has closed: its choices are gone.
    expect(button(t('agent.longer.by30', { until: '18:30' }))).toBeUndefined();
  });

  it('a later time that is set is said, ticked and cannot be tapped again; the usual time is one tap back', async () => {
    const { actions } = await mount(shop({ longer: longer({ until: '19:00' }) }));
    expect(longerLine(longer({ until: '19:00' }), t)).toBe(t('agent.longer.now', { until: '19:00' }));
    expect(longerLine(longer(), t)).toBeUndefined();
    // The link now changes what was said.
    expect(button(t('agent.longer.open'))).toBeUndefined();
    await tap(button(t('agent.longer.change')));
    expect(document.body.textContent).toContain(t('agent.longer.now', { until: '19:00' }));
    const set = button(t('agent.longer.by60', { until: '19:00' }))!;
    expect(set.disabled).toBe(true);
    expect(button(t('agent.longer.by120', { until: '20:00' }))!.disabled).toBe(false);
    await tap(button(t('agent.longer.usual', { usual: '18:00' })));
    expect(actions.openLonger.mock.calls).toEqual([[0]]);
  });

  it('offers nothing where nothing can move: no later time left, or a shop closed for now', async () => {
    await mount(shop());
    expect(button(t('agent.home.closeForNow'))).toBeTruthy();
    expect(button(t('agent.longer.open'))).toBeUndefined();
    expect(button(t('agent.longer.change'))).toBeUndefined();
    await act(async () => render(null, host));
    const { actions } = await mount(shop({ openState: 'closed' }));
    expect(button(t('agent.longer.open'))).toBeUndefined();
    await tap(button(t('agent.home.reopen')));
    expect(actions.setOpen.mock.calls).toEqual([[true]]);
  });

  it('“Close for now” still asks first, as before', async () => {
    const { actions, closeAsked } = await mount(shop({ longer: longer() }));
    await tap(button(t('agent.home.closeForNow')));
    expect(closeAsked).toHaveBeenCalledTimes(1);
    expect(actions.setOpen).not.toHaveBeenCalled();
  });
});
