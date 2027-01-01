// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import type { PayoutKey } from './api';
import { PayoutKeyBody, PayoutKeyNote, PayoutKeySection, wantsKey, wholeKey } from './screens/PayoutKey';

/*
 * 2027-01-01 — THE KEY THAT PAYS A PARTNER'S SHOPS AND DRIVERS, PUT IN BY THE PARTNER ITSELF (PayoutKey.tsx). Held to here: it is asked for
 * only where its country has a provider; it is pasted into a field nobody reads over a shoulder, goes once and is not shown again; a refusal
 * is read beside it; taken away, it is said what stops, and a newer key can go alone while the other pays on; and none of ours is named.
 */
const tt = t as never;
const view = (over: Partial<PayoutKey> = {}): PayoutKey => ({ asked: true, provider: 'revolut', state: 'none', ...over });
const KEY = 'practice-key-of-sofia-0001';

describe('what stands there', () => {
  it('nothing where none is asked; wanted while there is none or only a test key', () => {
    expect([wantsKey(null), wantsKey({ asked: false }), wantsKey(view()), wantsKey(view({ state: 'test' })), wantsKey(view({ state: 'waits' })), wantsKey(view({ state: 'live' }))]).toEqual([false, false, true, true, false, false]);
    expect(renderToString(<PayoutKeyBody view={{ asked: false }} t={tt} />)).toBe('');
    expect(renderToString(<PayoutKeyNote view={view({ state: 'live' })} onGo={() => undefined} t={tt} />)).toBe('');
    expect(renderToString(<PayoutKeyNote view={view()} onGo={() => undefined} t={tt} />)).toContain(t('partner.app.key.wanted.go'));
  });

  it('a whole key is one long word; anything with a space in it, or short, is not sent', () => {
    expect([KEY, ` ${KEY} `, 'too-short', 'two words that are long enough', ''].map(wholeKey)).toEqual([true, true, false, false, false]);
  });

  it('by its last four, which account it opens, who put it in; of ours: "staff", never a name', () => {
    const own = renderToString(<PayoutKeyBody view={view({ state: 'live', ends: '0001', by: 'Ivana D.', at: '2027-01-01T10:00:00Z', opensEnds: '5678' })} t={tt} />);
    for (const said of ['0001', 'Ivana D.', '5678', t('partner.app.key.tag.live')]) expect(own).toContain(said);
    const ours = renderToString(<PayoutKeyBody view={view({ state: 'waits', ends: '0001', by: 'Amina Otieno', byStaff: true, at: '2027-01-01T10:00:00Z' })} t={tt} />);
    expect(ours).not.toContain('Amina');
    expect(ours).toContain(t('partner.app.key.tag.waits'));
  });
});

describe('tapped through', () => {
  let host: HTMLElement;
  afterEach(() => {
    if (host) render(null, host);
    document.body.innerHTML = '';
  });
  const button = (words: string) => withText(document.body, 'button', words) as HTMLButtonElement | undefined;
  const sheetButton = (words: string) => withText(document.querySelector('[role="dialog"]')!, 'button', words) as HTMLButtonElement | undefined;
  const settle = async () => {
    for (let i = 0; i < 4; i++) await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
  };
  const draw = async (v: PayoutKey, answer: { data?: unknown; error?: unknown } = { data: {} }) => {
    const client = { putPayoutKey: vi.fn(async (_k: string) => answer), takePayoutKey: vi.fn(async (_n: boolean) => answer) };
    const refresh = vi.fn(async () => undefined);
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(<PayoutKeySection state={{ payoutKey: v } as never} actions={{ partnerClient: () => client, refresh } as never} />, host));
    return { ...client, refresh };
  };
  const field = () => document.getElementById('payout-key') as HTMLInputElement;
  const type = (words: string) =>
    act(async () => {
      field().value = words;
      field().dispatchEvent(new Event('input', { bubbles: true }));
    });

  /** To the field itself, past the two steps that say how a key is made. */
  const toField = async () => {
    await tap(button(t('partner.app.key.give')));
    await tap(sheetButton(t('partner.app.key.haveIt')));
  };

  it('three steps, one act a line: the page to open, what to switch on, our public key to copy, and the field at the end', async () => {
    const copied = vi.fn(async (_words: string) => undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: copied } });
    await draw(view({ publicKey: '-----BEGIN PUBLIC KEY-----\nMCow\n-----END PUBLIC KEY-----' }));
    await tap(button(t('partner.app.key.give')));
    const said = () => document.querySelector('[role="dialog"]')!;
    expect(said().querySelector('.pa-step')!.textContent).toContain(`1/3 ${t('partner.app.key.how.1')}`);
    expect(said().querySelector('a')!.getAttribute('href')).toBe('https://developer.revolut.com/console');
    expect(field()).toBeNull();
    await tap(sheetButton(t('common.next')));
    expect(said().querySelector('.pa-step')!.textContent).toContain(`2/3 ${t('partner.app.key.how.2')}`);
    for (const right of ['accounts', 'transactions', 'counterparties', 'transfers'] as const) expect(said().textContent).toContain(t(`partner.app.key.how.2.${right}`));
    await tap(sheetButton(t('partner.app.key.copy')));
    await settle();
    expect(copied.mock.calls).toEqual([['-----BEGIN PUBLIC KEY-----\nMCow\n-----END PUBLIC KEY-----']]);
    await tap(sheetButton(t('common.next')));
    expect(said().querySelector('.pa-step')!.textContent).toContain(`3/3 ${t('partner.app.key.how.3')}`);
    expect(said().textContent).toContain(t('partner.app.key.never'));
    // Back to look something up, and on again: what was pasted is still there.
    await type(KEY);
    await tap(sheetButton(t('common.back')));
    await tap(sheetButton(t('common.next')));
    expect(field().value).toBe(KEY);
  });

  it('no public key from the server: the line that asks for one is left out', async () => {
    await draw(view());
    await tap(button(t('partner.app.key.give')));
    await tap(sheetButton(t('common.next')));
    expect(document.querySelector('[role="dialog"]')!.textContent).not.toContain(t('partner.app.key.how.2.public'));
  });

  it('pasted once, as a password, and sent without the spaces around it; then the sheet is gone', async () => {
    const o = await draw(view());
    await toField();
    expect(field().type).toBe('password');
    expect(sheetButton(t('partner.app.key.keep'))!.disabled).toBe(true);
    await type(` ${KEY} `);
    await tap(sheetButton(t('partner.app.key.keep')));
    await settle();
    expect(o.putPayoutKey.mock.calls).toEqual([[KEY]]);
    expect(o.refresh).toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.innerHTML).not.toContain(KEY);
  });

  it('a refusal is read beside the field, and the sheet stays', async () => {
    const o = await draw(view(), { error: { code: 'INVALID_STATE', status: 409, message: 'This key does not open an account.' } });
    await toField();
    await type(KEY);
    await tap(sheetButton(t('partner.app.key.keep')));
    await settle();
    expect(document.querySelector('[role="dialog"] [role="alert"]')!.textContent).toBeTruthy();
    expect(o.refresh).not.toHaveBeenCalled();
  });

  it('taken away: what stops is said first; of two keys the newer one can go alone', async () => {
    const o = await draw(view({ state: 'live', ends: '0001', nextEnds: '0002' }));
    await tap(button(t('partner.app.key.take')));
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain(t('partner.app.key.take.live'));
    expect(o.takePayoutKey).not.toHaveBeenCalled();
    await tap(sheetButton(t('partner.app.key.take.next', { ends: '0002' })));
    await settle();
    expect(o.takePayoutKey.mock.calls).toEqual([[true]]);
    render(null, host);
    const all = await draw(view({ state: 'waits', ends: '0001' }));
    await tap(button(t('partner.app.key.take')));
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain(t('partner.app.key.take.idle'));
    await tap(sheetButton(t('partner.app.key.take')));
    await settle();
    expect(all.takePayoutKey.mock.calls).toEqual([[false]]);
  });
});
