// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { LEVEL_DEFAULTS, blankRow, type PresenceRow } from './presence';
import { PresenceScreen } from './screens/PresenceScreen';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-16 (round 3, N2) — A NOTICE'S LINK TO ONE COUNTRY'S TICK LIST, WHEREVER ITS ROW STANDS. `?go=presence&checklist=<country>`
 * opened that country's row — but Where we operate is paged, twenty a page, and the row could be on another page, opened and unseen.
 * Opened from a link, the list's search is filled with the country's name, so its row is shown, open, with its tick list; the ask is
 * then forgotten, and the search stays in the box for the person to clear.
 */
const CODES = ['AT', 'BE', 'BG', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'HU', 'IE', 'IT', 'KE', 'LT', 'LU', 'LV', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'UG'];
const row = (jurisdiction: string): PresenceRow => ({ jurisdiction, level: 'matched', capabilities: {} as PresenceRow['capabilities'], hasEntity: false, recorded: true });

describe('Where we operate, opened at one country from a notice', () => {
  let host: HTMLElement;
  let actions: TowerActions;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    // Nothing the open row reads is answered: what is drawn here is the list's own.
    const api = new Proxy({}, { get: () => () => new Promise(() => undefined) });
    actions = { client: () => ({ api }), refresh: vi.fn(), open: vi.fn(), setPresenceForm: vi.fn() } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const stateWith = (openId: string | null) =>
    ({ presence: CODES.map(row), proposals: [], interest: [], catalogue: null, openId, presenceForm: { level: '', note: '' }, who: null, done: null, queueError: null, readAt: null, loading: false, busyId: null }) as unknown as TowerState;
  const search = () => host.querySelector<HTMLInputElement>('input.search__input');
  const listed = () => [...host.querySelectorAll('tr td .ctbl__sub')].map((n) => n.textContent);
  const draw = (state: TowerState, askedCountry: string | null, seen: () => void) =>
    act(async () => render(<PresenceScreen state={state} actions={actions} askedCountry={askedCountry} onAskedCountrySeen={seen} />, host));

  it('without a link, the last country is on the second page', async () => {
    await draw(stateWith(null), null, () => undefined);
    expect(search()?.value).toBe('');
    expect(listed()).toContain('AT');
    expect(listed()).not.toContain('UG');
  });

  it('a link to a country on the second page searches for it by name: its row shown, open with its tick list, and the ask let go', async () => {
    const seen = vi.fn();
    const state = stateWith('UG');
    await draw(state, 'UG', seen);
    const name = new Intl.DisplayNames(['en'], { type: 'region' }).of('UG')!;
    expect(search()?.value).toBe(name);
    expect(listed()).toContain('UG');
    expect(listed()).not.toContain('AT');
    // Its row is the one open, its tick list in it.
    expect(host.querySelector('tr.is-open .ctbl__sub')?.textContent).toBe('UG');
    expect(host.textContent).toContain(t('tower.checklist.title', { done: 0, total: 2 }));
    expect(seen).toHaveBeenCalledTimes(1);
    // Forgotten, as the console does: the search stays where the link put it.
    await draw(state, null, seen);
    expect(search()?.value).toBe(name);
    expect(listed()).toContain('UG');
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('a second link, to another country, searches again while the list is open', async () => {
    const seen = vi.fn();
    await draw(stateWith('UG'), 'UG', seen);
    await draw(stateWith('UG'), null, seen);
    await draw(stateWith('KE'), 'KE', seen);
    expect(search()?.value).toBe(new Intl.DisplayNames(['en'], { type: 'region' }).of('KE'));
    expect(listed()).toContain('KE');
    expect(listed()).not.toContain('UG');
    expect(seen).toHaveBeenCalledTimes(2);
  });

  it('not yet read: the ask waits for the list, then searches it', async () => {
    const seen = vi.fn();
    await draw({ ...stateWith('UG'), presence: null } as TowerState, 'UG', seen);
    expect(seen).not.toHaveBeenCalled();
    await draw(stateWith('UG'), 'UG', seen);
    expect(listed()).toContain('UG');
    expect(seen).toHaveBeenCalledTimes(1);
  });

  /*
   * 2026-12-31 — the same link where the country is still being opened: its steps, at what waits (OpenCountrySteps.tsx), not a row with a form on
   * it. A country that is open already, or a figure of its own that waits, is on its row as before.
   */
  it('a change that opens a country, or a rule its opening waits for, opens its steps; anything else is on its row', async () => {
    const steps = vi.fn();
    const seen = vi.fn();
    const go = (state: TowerState, code: string) => act(async () => render(<PresenceScreen key={code} state={state} actions={actions} askedCountry={code} onAskedCountrySeen={seen} onSteps={steps} />, host));
    const being = (code: string): PresenceRow => ({ ...blankRow(code), level: 'coming', capabilities: { ...LEVEL_DEFAULTS.coming }, recorded: true });
    const asked = { proposalId: 'p', jurisdiction: 'PT', level: 'matched', gains: [], proposedBy: 'Brian Kamau', proposedAt: '2026-12-31T09:00:00Z', expiresAt: '2027-01-07T09:00:00Z', status: 'pending' };
    let laws: unknown[] = [];
    const api = new Proxy({}, { get: (_o, k) => (k === 'countryChecklist' ? async (country: string) => ({ data: { country, items: laws, settings: [{ item: 'waiting_limits', state: 'waiting', pending: { value: {}, source: 'Ours', by: 'Brian Kamau', at: '2026-12-31T09:00:00Z', mine: false }, changes: [] }] } }) : () => new Promise(() => undefined)) });
    const client = { api };
    (actions as unknown as { client: () => unknown }).client = () => client;
    await go({ ...stateWith(null), presence: [being('PT')], proposals: [asked] } as unknown as TowerState, 'PT');
    expect(steps).toHaveBeenLastCalledWith('PT');
    // A country with no row of its own yet, whose first rule waits.
    laws = [{ item: 'unclaimed_goods', state: 'waiting', pending: { value: {}, by: 'Brian Kamau' }, changes: [] }];
    await go({ ...stateWith(null), presence: [being('PT')] } as unknown as TowerState, 'ES');
    expect(steps).toHaveBeenLastCalledWith('ES');
    expect(steps).toHaveBeenCalledTimes(2);
    // Only one of its figures waits: its row.
    laws = [];
    await go({ ...stateWith('IE'), presence: [being('IE')] } as unknown as TowerState, 'IE');
    // Open already: its row, whatever waits there.
    laws = [{ item: 'unclaimed_goods', state: 'changing', pending: { value: {}, by: 'Brian Kamau' }, changes: [] }];
    await go({ ...stateWith('NL'), presence: [row('NL')] } as unknown as TowerState, 'NL');
    expect(steps).toHaveBeenCalledTimes(2);
    expect(seen).toHaveBeenCalledTimes(4);
  });

  it('is what the console hands the screen: the row opened, and the country asked of its list', () => {
    const app = readFileSync(join(__dirname, 'app.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(app).toMatch(/useOpenChecklistFromLink\(available, actions\.go, \(country\) => \{\s*actions\.open\(country\);\s*setOpening\(null\);\s*setAskedCountry\(country\);\s*\}\);/);
    expect(app).toContain('<PresenceScreen state={state} actions={actions} askedCountry={askedCountry} onAskedCountrySeen={() => setAskedCountry(null)} onSteps={setOpening} />');
  });
});
