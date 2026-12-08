// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { RegulationsScreen } from './screens/RegulationsScreen';
import type { NationalRuleRow, NationalRules } from './nationalRules';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-08 — REGULATIONS FOLLOW THE COUNTRY PICKED (the owner: "Still many weaknesses, fix them as well"): the screen read
 * the rules once, so after another country was picked at the top of the console it kept showing the country picked before
 * until it was opened again — and with none, it said none was kept "for the countries you work in".
 */
describe('Regulations, when another country is picked', () => {
  let host: HTMLElement;
  let nationalRules: ReturnType<typeof vi.fn>;
  const rule = (country: string): NationalRuleRow => ({ id: `${country.toLowerCase()}-rule`, country, authority: `${country} authority`, law: `${country} law`, can: [], state: 'enforced', numbers: [], changes: [] });
  const viewOf = (...rules: NationalRuleRow[]): { data: NationalRules } => ({ data: { rules, unconfirmedDays: 3, reviewMaxDays: 30 } });
  // One client for the life of the console, as the hook keeps it: a new one each render would read again each render.
  const actions = () => {
    const client = { api: { nationalRules } };
    return { client: () => client } as unknown as TowerActions;
  };
  const show = async (picked: string | null, client = actions()) => {
    const state = { who: { mode: 'operator', roles: ['admin'], name: 'Boris Petrov' }, picked } as unknown as TowerState;
    await act(async () => render(<RegulationsScreen state={state} actions={client} />, host));
    await act(async () => {
      await new Promise((done) => setTimeout(done, 0));
    });
  };
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    host = document.createElement('div');
    document.body.appendChild(host);
    nationalRules = vi.fn(async () => viewOf(rule('BG'), rule('NL')));
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.unstubAllGlobals();
  });
  const text = () => host.textContent ?? '';

  it('reads the rules again for the country picked, and says none of that country by its name', async () => {
    const client = actions();
    await show(null, client);
    expect(nationalRules).toHaveBeenCalledTimes(1);
    expect(text()).toContain('BG authority');
    nationalRules.mockResolvedValueOnce(viewOf());
    await show('NL', client);
    expect(nationalRules).toHaveBeenCalledTimes(2);
    expect(text()).not.toContain('BG authority');
    expect(text()).toContain(t('tower.rules.nonePicked', { country: 'Netherlands' }));
    // The same pick drawn again asks nothing more.
    await show('NL', client);
    expect(nationalRules).toHaveBeenCalledTimes(2);
  });

  it('an answer for the country picked before, coming after the one picked since, is dropped', async () => {
    const client = actions();
    let late: (v: unknown) => void = () => undefined;
    nationalRules.mockImplementationOnce(
      () =>
        new Promise((done) => {
          late = done;
        }),
    );
    await show(null, client);
    nationalRules.mockResolvedValueOnce(viewOf(rule('NL')));
    await show('NL', client);
    expect(text()).toContain('NL authority');
    await act(async () => late(viewOf(rule('BG'), rule('NL'))));
    await act(async () => {
      await new Promise((done) => setTimeout(done, 0));
    });
    expect(text()).not.toContain('BG authority');
    expect(text()).toContain('NL authority');
  });
});
