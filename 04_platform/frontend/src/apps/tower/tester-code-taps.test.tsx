// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { LEVEL_DEFAULTS, whatsAppLink, type PresenceRow, type PresenceTesterList } from './presence';
import { PresenceScreen } from './screens/PresenceScreen';
import { stamp } from './stamp';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-20 — A TESTER'S SIGN-IN CODE, MADE IN THE CONSOLE (the owner: staff write the code, send it by WhatsApp, the tester sets
 * their own PIN). Tapped through on a country's test list: the code shown once, WhatsApp opened with the message ready, the list
 * then saying a code waits (never which), and a refusal said in words.
 */
const row: PresenceRow = { jurisdiction: 'KE', level: 'matched', capabilities: {} as PresenceRow['capabilities'], hasEntity: false, recorded: true };
const UNTIL = '2026-12-23T10:00:00.000Z';

describe('a tester’s sign-in code, on a country’s test list', () => {
  let host: HTMLElement;
  let actions: TowerActions;
  let asked: string[];
  let made: boolean;
  let refuse: boolean;
  let hasPin: boolean;
  let nobody: boolean;
  let logged: PresenceTesterList['log'];
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    asked = [];
    made = false;
    refuse = false;
    hasPin = false;
    nobody = false;
    logged = [];
    const list = (): PresenceTesterList => ({
      testers: nobody ? [] : [{ phoneHash: 'h-1', ending: '567', name: 'Wanjiru', role: 'shop', addedBy: 'Amina', addedAt: '2026-12-20T09:00:00.000Z', ...(made ? { codeUntil: UNTIL } : {}) }],
      log: logged,
    });
    const answers: Record<string, unknown> = {
      countryChecklists: async () => ({ data: { items: [] } }),
      countryChecklist: async () => ({ data: { country: 'KE', items: [], settings: [], done: 0, total: 0, complete: false } }),
      presenceTesters: async () => ({ data: list() }),
      presenceTesterCode: async (country: string, phoneHash: string) => {
        asked.push(`${country}/${phoneHash}`);
        if (refuse) return { error: { status: 400, code: 'INVALID_STATE', detail: 'No such tester' } };
        made = true;
        return { data: { code: '482913', until: UNTIL, ...(hasPin ? { hasPin: true } : {}) } };
      },
    };
    const api = new Proxy({}, { get: (_o, k) => answers[k as string] ?? (() => new Promise(() => undefined)) });
    const client = { api };
    actions = { client: () => client, refresh: vi.fn(), open: vi.fn(), setPresenceForm: vi.fn() } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const settle = (ms = 20) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
  const state = { presence: [row], proposals: [], interest: [], catalogue: null, openId: 'KE', presenceForm: { level: '', note: '' }, who: { name: 'Amina Otieno' }, done: null, queueError: null, readAt: null, loading: false, busyId: null } as unknown as TowerState;

  it('shows the code once, with WhatsApp ready; the list then says a code waits, never which', async () => {
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    expect(host.querySelector('[data-code-waits]')).toBeNull();
    await tap(withText(host, 'button', t('tower.presence.testers.codeMake')));
    await settle();
    expect(asked).toEqual(['KE/h-1']);
    const box = host.querySelector('[data-tester-code]')!;
    expect(box.textContent).toContain('482913');
    expect(box.textContent).toContain(t('tower.presence.testers.codeFor', { name: 'Wanjiru' }));
    expect(box.textContent).toContain(t('tower.presence.testers.codeHint', { when: '|' }).split('|')[0].slice(0, 60));
    const wa = withText(box, 'a', t('tower.presence.testers.codeWhatsApp')) as HTMLAnchorElement;
    expect(wa.getAttribute('href')).toBe(whatsAppLink(t('tower.presence.testers.codeMessage', { code: '482913' })));
    expect(wa.getAttribute('href')).toContain('482913');
    // The row now says a code waits, and offers a new one.
    const waits = host.querySelector('[data-code-waits]')!;
    expect(waits).toBeTruthy();
    expect(waits.textContent).not.toContain('482913');
    expect(withText(host, 'button', t('tower.presence.testers.codeAgain'))).toBeTruthy();
    // Done: the code is gone from the screen.
    await tap(withText(box, 'button', t('tower.presence.testers.codeDone')));
    expect(host.querySelector('[data-tester-code]')).toBeNull();
    expect(host.textContent).not.toContain('482913');
  });

  it('2026-12-23 — a number that has its account gets one too, and staff are told what it does there: once, with the PIN they use', async () => {
    hasPin = true;
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    await tap(withText(host, 'button', t('tower.presence.testers.codeMake')));
    await settle();
    const said = host.querySelector('[data-tester-code]')!.textContent;
    expect(said).toContain('482913');
    expect(said).toMatch(/already has an account.*the PIN they use.*works once/);
    expect(said).not.toContain('choose their own PIN');
  });

  it('2026-12-25 — what was done on the list is read a moment a line: the time, then who and what', async () => {
    logged = [{ at: '2026-12-20T09:00:00.000Z', by: 'Amina', said: 'added Wanjiru (shop)' }];
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    const log = host.querySelector('details .twr-moments')!;
    expect(log.querySelector('.twr-moments__at')?.textContent).toBe(stamp('2026-12-20T09:00:00.000Z'));
    expect(log.querySelector('.twr-moments__what')?.textContent).toBe('Amina: added Wanjiru (shop)');
  });

  // 2026-12-31 — kept to its testers with nobody on the list, nobody at all could use the country: not saved before the first one is on it.
  it('a country is not kept to its testers while nobody is on the list', async () => {
    const ticked = (testers: number) => ({ ...state, presence: [{ ...row, testers, capabilities: { ...LEVEL_DEFAULTS.matched } }], presenceForm: { level: 'matched', note: '', testersOnly: true } }) as unknown as TowerState;
    // The first is the country's own; the second puts a number on the list.
    const save = () => host.querySelector<HTMLButtonElement>('.twr-presedit__act .cbtn--primary')!;
    nobody = true;
    await act(async () => render(<PresenceScreen key="none" state={ticked(0)} actions={actions} />, host));
    await settle();
    expect(host.textContent).toContain(t('tower.presence.needsTesters', { country: 'Kenya' }));
    expect(save().disabled).toBe(true);
    nobody = false;
    await act(async () => render(<PresenceScreen key="one" state={ticked(1)} actions={actions} />, host));
    await settle();
    expect(host.textContent).not.toContain(t('tower.presence.needsTesters', { country: 'Kenya' }));
    expect(save().disabled).toBe(false);
  });

  it('a refusal is said in words, and no code is shown', async () => {
    refuse = true;
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    await tap(withText(host, 'button', t('tower.presence.testers.codeMake')));
    await settle();
    expect(host.querySelector('[data-tester-code]')).toBeNull();
    expect(host.querySelector('.cerr')?.textContent).toBeTruthy();
  });
});
