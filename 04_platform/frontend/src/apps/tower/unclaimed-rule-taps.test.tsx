// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { EMPTY_COUNTRY_FORM, LEVEL_DEFAULTS, type PresenceRow } from './presence';
import type { ChecklistSummary } from './checklist';
import { PresenceScreen } from './screens/PresenceScreen';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-16 (round 3, K2) — A COUNTRY TAKING PARCELS WITH NO RULE FOR GOODS NOBODY COLLECTS. No country is switched on for parcels
 * before its rule is in force (the server refuses it; levelBlocker says so first, presence.test.ts). One switched on before the rule
 * was asked keeps running (grandfathered), and Where we operate says so on its row, in words, with its tick list one tap away.
 */
const takingGoods = (jurisdiction: string): PresenceRow => ({ jurisdiction, level: 'matched', capabilities: { ...LEVEL_DEFAULTS.matched }, hasEntity: false, recorded: true });
const comingOnly = (jurisdiction: string): PresenceRow => ({ jurisdiction, level: 'coming', capabilities: { ...LEVEL_DEFAULTS.coming }, hasEntity: false, recorded: true });

describe('Where we operate: a country taking parcels without its rule for goods nobody collects', () => {
  let host: HTMLElement;
  let actions: TowerActions;
  let open: ReturnType<typeof vi.fn>;
  let ticks: ChecklistSummary[];
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    open = vi.fn();
    ticks = [];
    // The tick lists as the server sums them up; nothing else the screen asks is answered.
    const api = new Proxy({} as Record<string, unknown>, {
      get: (_known, key: string) => (key === 'countryChecklists' ? async () => ({ data: { items: ticks } }) : () => new Promise(() => undefined)),
    });
    actions = { client: () => ({ api }), refresh: vi.fn(), open, setPresenceForm: vi.fn(), setCountryForm: vi.fn() } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const state = { presence: [takingGoods('KE'), takingGoods('UG'), comingOnly('ZM')], proposals: [], interest: [], catalogue: null, openId: null, presenceForm: { level: '', note: '' }, countryForm: EMPTY_COUNTRY_FORM, who: null, done: null, queueError: null, readAt: null, loading: false, busyId: null } as unknown as TowerState;
  const draw = async () => {
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await act(async () => new Promise((r) => setTimeout(r, 0)));
  };
  const rowOf = (code: string) => [...host.querySelectorAll('tr')].find((tr) => tr.querySelector('.ctbl__sub')?.textContent === code)!;

  it('says so on the row of the country taking parcels without it — only there — and opens its tick list in one tap', async () => {
    ticks = [
      { country: 'KE', done: 0, total: 2, waiting: 0, unclaimed: false },
      { country: 'UG', done: 1, total: 2, waiting: 0, unclaimed: true },
      { country: 'ZM', done: 0, total: 2, waiting: 0, unclaimed: false },
    ];
    await draw();
    expect(rowOf('KE').textContent).toContain(t('tower.presence.noUnclaimedRule'));
    // In force: nothing to say. Taking sign-ups only: no parcel moves, so nothing is missing yet.
    expect(rowOf('UG').textContent).not.toContain(t('tower.presence.noUnclaimedRule'));
    expect(rowOf('ZM').textContent).not.toContain(t('tower.presence.noUnclaimedRule'));
    await tap(withText(rowOf('KE'), 'button', t('tower.presence.openTickList')));
    expect(open).toHaveBeenCalledWith('KE');
  });

  it('a new country starts at Coming, where nothing moves, and the form says why in one line', async () => {
    expect(EMPTY_COUNTRY_FORM.level).toBe('coming');
    await draw();
    await tap(withText(host, 'button.cfold', t('tower.presence.newTitle')));
    expect(host.textContent).toContain(t('tower.presence.newCountryRule'));
    expect(host.textContent).toContain(t('tower.presence.level.coming'));
  });

  it('says nothing before the tick lists are read', async () => {
    await draw();
    expect(host.textContent).not.toContain(t('tower.presence.noUnclaimedRule'));
  });
});
