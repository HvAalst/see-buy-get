// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import './english';
import { TakeOutRow, TakeOutSheet } from './screens/TakeOutSheet';
import { takeOutAmountProblem, takeOutFill, takeOutLine, takeOutPassedBy, takeOutShown } from './takeOut';
import { agentLedgerTypeWord, money } from './logic';
import type { ShopTakeOutView } from '../../lib/sbg/personas/agent';

/*
 * 2026-12-15 (E2) — A SHOP TAKES OUT WHAT IT EARNED. Under the balance on "My shop", one row where taking money out is the
 * shop's to do: how much it may take out today and to which number, or what it waits for. One tap opens the sheet, filled with
 * all that may be taken out; the button names the amount. Never shown to one of the shop's people at the counter, and nothing
 * at all where its company has not switched it on.
 */
const view = (over: Partial<ShopTakeOutView> = {}): ShopTakeOutView => ({
  standing: 'ready',
  available: 2000,
  currency: 'KES',
  whole: true,
  to: '254712***678',
  ...over,
});
const when = (iso: string) => `at ${iso}`;

describe('what "My shop" says about taking money out', () => {
  it('says nothing where its company has not switched it on, or its country has no way to pay a shop’s number', () => {
    expect(takeOutShown(view({ standing: 'off' }))).toBe(false);
    expect(takeOutShown(view({ standing: 'no_way' }))).toBe(false);
    expect(takeOutShown(view({ standing: 'no_float' }))).toBe(false);
    expect(takeOutShown(null)).toBe(false);
    // …save a take-out of its own still on its way after it was switched off.
    expect(takeOutShown(view({ standing: 'off', latest: { takeOutId: 'tko_1', amount: 500, currency: 'KES', askedAt: '2026-12-15T07:00:00Z', state: 'asked' } }))).toBe(true);
  });

  it('says how much may go today and where; then what it waits for', () => {
    expect(takeOutLine(view(), t, when)).toBe(t('agent.takeOut.rowReady', { amount: money(2000, 'KES'), number: '254712***678' }));
    expect(takeOutLine(view({ standing: 'no_number', to: undefined }), t, when)).toBe(t('agent.takeOut.rowNoNumber'));
    expect(takeOutLine(view({ standing: 'number_new', until: '2026-12-16T07:00:00Z' }), t, when)).toBe(t('agent.takeOut.rowNumberNew', { date: 'at 2026-12-16T07:00:00Z' }));
    expect(takeOutLine(view({ standing: 'held' }), t, when)).toBe(t('agent.takeOut.rowHeld'));
    expect(takeOutLine(view({ standing: 'nothing', available: 0 }), t, when)).toBe(t('agent.takeOut.rowNothing'));
    // One already asked is said first, whatever else stands.
    const asked = view({ standing: 'waiting', latest: { takeOutId: 'tko_1', amount: 1500, currency: 'KES', askedAt: '2026-12-15T07:00:00Z', state: 'asked' } });
    expect(takeOutLine(asked, t, when)).toBe(t('agent.takeOut.rowAsked', { amount: money(1500, 'KES') }));
    const paid = view({ standing: 'asked_today', until: '2026-12-15T21:00:00Z', latest: { takeOutId: 'tko_1', amount: 1500, currency: 'KES', askedAt: '2026-12-15T07:00:00Z', state: 'paid', to: '254712***678' } });
    expect(takeOutLine(paid, t, when)).toBe(t('agent.takeOut.rowPaid', { amount: money(1500, 'KES'), number: '254712***678' }));
  });

  it('refuses before asking: more than is available, or cents where only whole amounts are paid', () => {
    expect(takeOutAmountProblem(2000, view(), t)).toBeNull();
    expect(takeOutAmountProblem(2001, view(), t)).toBe(t('agent.takeOut.tooMuch', { amount: money(2000, 'KES') }));
    expect(takeOutAmountProblem(10.5, view(), t)).toBe(t('agent.takeOut.wholeOnly'));
    expect(takeOutAmountProblem(10.5, view({ whole: false }), t)).toBeNull();
  });

  it('2026-12-16 (G-4) — refuses below the least and above the most at a time, and fills the box up to the most', () => {
    const limited = view({ available: 200_000, least: 10, most: 150_000 });
    expect(takeOutAmountProblem(9, limited, t)).toBe(t('agent.takeOut.tooLittle', { amount: money(10, 'KES') }));
    expect(takeOutAmountProblem(150_001, limited, t)).toBe(t('agent.takeOut.aboveMost', { amount: money(150_000, 'KES') }));
    expect(takeOutAmountProblem(150_000, limited, t)).toBeNull();
    expect(takeOutFill(limited)).toBe(150_000);
    expect(takeOutFill(view({ least: 10, most: 150_000 }))).toBe(2000);
    // Less above zero than the least: said with the least, nothing to fill.
    const below = view({ standing: 'below_least', available: 5, least: 10, most: 150_000 });
    expect(takeOutLine(below, t, when)).toBe(t('agent.takeOut.rowBelowLeast', { amount: money(10, 'KES') }));
    expect(takeOutFill(below)).toBe(0);
  });

  it('2026-12-16 (G-3) — one the morning run passed by says so on the row, and why and how many mornings are left in the sheet', () => {
    const passed = view({ standing: 'waiting', latest: { takeOutId: 'tko_1', amount: 1500, currency: 'KES', askedAt: '2026-12-15T07:00:00Z', state: 'asked', cancellable: true, passedBy: { reason: 'number_new', at: '2026-12-16T03:00:00Z', until: '2026-12-16T07:00:00Z', runs: 1, backAfter: 3 } } });
    expect(takeOutLine(passed, t, when)).toBe(t('agent.takeOut.rowPassedBy', { amount: money(1500, 'KES') }));
    const why = takeOutPassedBy(passed.latest!.passedBy!, t, when);
    expect(why.detail).toBe(t('agent.takeOut.passedBy.number_new', { until: 'at 2026-12-16T07:00:00Z' }));
    expect(why.back).toBe(t('agent.takeOut.passedBy.back', { count: 2 }));
    expect(why.back).toMatch(/2 more mornings/);
    expect(takeOutPassedBy({ ...passed.latest!.passedBy!, reason: 'cash_short', runs: 2 }, t, when).back).toMatch(/next morning’s payments/);
  });

  it('names its register line', () => {
    expect(agentLedgerTypeWord('TAKE_OUT', t)).toBe('Taken out');
  });
});

describe('the row and the sheet', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });

  it('the owner sees the row and opens the sheet in one tap; a person at the counter sees nothing', async () => {
    const open = vi.fn();
    await act(async () => render(<TakeOutRow view={view()} staff={null} onOpen={open} />, host));
    expect(host.textContent).toContain(t('agent.takeOut.row'));
    host.querySelector('button')!.click();
    expect(open).toHaveBeenCalledTimes(1);
    await act(async () => render(<TakeOutRow view={view()} staff={{ name: 'Wanjiru', key: 'k1' }} onOpen={open} />, host));
    expect(host.textContent).toBe('');
  });

  it('the sheet is filled with all that may be taken out, and its button names the amount and asks it', async () => {
    const ask = vi.fn(async () => true);
    const close = vi.fn();
    await act(async () => render(<TakeOutSheet open onClose={close} view={view()} busy={false} onAsk={ask} />, host));
    const box = document.getElementById('takeout') as HTMLInputElement;
    expect(box.value).toBe('2000');
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent === t('agent.takeOut.button', { amount: money(2000, 'KES') }))!;
    expect(button).toBeTruthy();
    await act(async () => button.click());
    expect(ask).toHaveBeenCalledWith(2000);
    expect(close).toHaveBeenCalled();
  });

  it('with no payout number: says so, and offers Settings instead of an amount', async () => {
    await act(async () => render(<TakeOutSheet open onClose={() => undefined} view={view({ standing: 'no_number', to: undefined })} busy={false} onAsk={vi.fn()} />, host));
    expect(document.getElementById('takeout')).toBeNull();
    expect(document.body.textContent).toContain(t('agent.takeOut.setNumber'));
  });

  it('2026-12-16 (G-2) — one still asked or raised has a cancel button that puts it back; one sent has none', async () => {
    const cancel = vi.fn(async () => true);
    const close = vi.fn();
    const asked = view({ standing: 'waiting', latest: { takeOutId: 'tko_9', amount: 1500, currency: 'KES', askedAt: '2026-12-15T07:00:00Z', state: 'asked', cancellable: true } });
    await act(async () => render(<TakeOutSheet open onClose={close} view={asked} busy={false} onAsk={vi.fn()} onCancel={cancel} />, host));
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent === t('agent.takeOut.cancel', { amount: money(1500, 'KES') }))!;
    expect(button).toBeTruthy();
    await act(async () => button.click());
    expect(cancel).toHaveBeenCalledWith('tko_9');
    expect(close).toHaveBeenCalled();
    const sent = view({ standing: 'waiting', latest: { takeOutId: 'tko_9', amount: 1500, currency: 'KES', askedAt: '2026-12-15T07:00:00Z', state: 'on_its_way', to: '254712***678' } });
    await act(async () => render(<TakeOutSheet open onClose={close} view={sent} busy={false} onAsk={vi.fn()} onCancel={cancel} />, host));
    expect(document.body.textContent).not.toContain(t('agent.takeOut.cancel', { amount: money(1500, 'KES') }));
    // 2026-12-17 (s4) — sent: the sheet says it can no longer be called back (y6), and that it comes back by itself if it does not arrive.
    expect(document.body.textContent).toContain(t('agent.takeOut.latestOnItsWayBody', { number: '254712***678' }));
    expect(t('agent.takeOut.latestOnItsWayBody', { number: '254712***678' })).toMatch(/no longer be called back/);
  });

  /*
   * 2026-12-17 (y6) — ONE WORD FOR IT: "call back". The money returns at once, and no payment run is cancelled, so the button, what it
   * says once done, the line under one called back, the line under one sent and the help all say the word the sheet's own line says
   * ("You can still call this back"), in every language — never the word for cancelling.
   */
  it('2026-12-17 (y6) — says "call back" everywhere the shop reads it, in every language, never "cancel"', async () => {
    const keys = ['agent.takeOut.cancel', 'agent.toast.takeOutCancelled', 'agent.takeOut.latestBackCancelled', 'agent.takeOut.latestOnItsWayBody', 'agent.takeOut.stillCallBack'] as const;
    for (const k of keys) expect(t(k, { amount: 'KES 1,500', number: '254712***678' })).toMatch(/call(ed)? (it |this )?back/i);
    for (const k of keys) expect(t(k, { amount: 'KES 1,500', number: '254712***678' })).not.toMatch(/cancel/i);
    expect(t('help.wallet-and-earnings.note4' as never)).toMatch(/call it back/);
    expect(t('help.wallet-and-earnings.note4' as never)).not.toMatch(/cancel/i);
    // The words of a cancel, by language: none of them in what the shop reads of calling it back.
    const cancelWords: Record<string, RegExp> = { nl: /annul/i, sw: /ghairi/i, am: /ሰርዝ|መሰረዝ|ሰርዘ|ተሰርዟል/, bg: /отмен/i, fr: /annul/i, ar: /إلغاء|ألغ|يلغ|ملغ/ };
    const shop = { nl: await import('../../shared/i18n/words/nl/agent'), sw: await import('../../shared/i18n/words/sw/agent'), am: await import('../../shared/i18n/words/am/agent'), bg: await import('../../shared/i18n/words/bg/agent'), fr: await import('../../shared/i18n/words/fr/agent'), ar: await import('../../shared/i18n/words/ar/agent') };
    const help = { nl: await import('../../shared/i18n/words/nl/help-app'), sw: await import('../../shared/i18n/words/sw/help-app'), am: await import('../../shared/i18n/words/am/help-app'), bg: await import('../../shared/i18n/words/bg/help-app'), fr: await import('../../shared/i18n/words/fr/help-app'), ar: await import('../../shared/i18n/words/ar/help-app') };
    for (const lang of ['nl', 'sw', 'am', 'bg', 'fr', 'ar'] as const) {
      for (const k of keys) {
        expect(shop[lang].words[k], `${lang} ${k}`).toBeTruthy();
        expect(shop[lang].words[k], `${lang} ${k}`).not.toMatch(cancelWords[lang]);
      }
      expect(help[lang].words['help.wallet-and-earnings.note4'], lang).not.toMatch(cancelWords[lang]);
    }
  });

  it('2026-12-17 (w5) — under a take-out not yet sent, that it can still be called back until it is; never under one the server says may not be', async () => {
    const asked = view({ standing: 'waiting', latest: { takeOutId: 'tko_9', amount: 1500, currency: 'KES', askedAt: '2026-12-15T07:00:00Z', state: 'asked', cancellable: true } });
    await act(async () => render(<TakeOutSheet open onClose={vi.fn()} view={asked} busy={false} onAsk={vi.fn()} onCancel={vi.fn(async () => true)} />, host));
    expect(document.body.textContent).toContain(t('agent.takeOut.stillCallBack'));
    // Said once, under the take-out, not again above its button.
    expect(document.body.textContent!.split(t('agent.takeOut.stillCallBack')).length).toBe(2);
    const notOffered = view({ standing: 'waiting', latest: { takeOutId: 'tko_9', amount: 1500, currency: 'KES', askedAt: '2026-12-15T07:00:00Z', state: 'asked' } });
    await act(async () => render(<TakeOutSheet open onClose={vi.fn()} view={notOffered} busy={false} onAsk={vi.fn()} onCancel={vi.fn(async () => true)} />, host));
    expect(document.body.textContent).not.toContain(t('agent.takeOut.stillCallBack'));
    expect(document.body.textContent).toContain(t('agent.takeOut.latestAskedBody'));
  });

  it('2026-12-16 (G-4) — the sheet says the least and the most, and refuses outside them before asking', async () => {
    const ask = vi.fn(async () => true);
    await act(async () => render(<TakeOutSheet open onClose={() => undefined} view={view({ least: 100, most: 1000 })} busy={false} onAsk={ask} />, host));
    expect(document.body.textContent).toContain(t('agent.takeOut.limits', { least: money(100, 'KES'), most: money(1000, 'KES') }));
    const box = document.getElementById('takeout') as HTMLInputElement;
    expect(box.value).toBe('1000');
    await act(async () => {
      box.value = '50';
      box.dispatchEvent(new Event('input'));
    });
    expect(document.body.textContent).toContain(t('agent.takeOut.tooLittle', { amount: money(100, 'KES') }));
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent === t('agent.takeOut.button', { amount: money(50, 'KES') }))!;
    expect(button.disabled).toBe(true);
  });

  it('one cancelled, passed by, or put back by staff says so in the shop’s words', async () => {
    for (const [backWhy, key] of [['cancelled', 'agent.takeOut.latestBackCancelled'], ['passed_by', 'agent.takeOut.latestBackPassedBy'], ['put_back', 'agent.takeOut.latestBackPutBack']] as const) {
      const back = view({ latest: { takeOutId: 'tko_1', amount: 1500, currency: 'KES', askedAt: '2026-12-15T07:00:00Z', state: 'back', backWhy } });
      await act(async () => render(<TakeOutSheet open onClose={() => undefined} view={back} busy={false} onAsk={vi.fn()} />, host));
      expect(document.body.textContent).toContain(t(key));
    }
  });

  it('2026-12-16 — one put back by staff shows their reason as they wrote it, under a label in the shop’s words; no other reason is said', async () => {
    const back = view({ latest: { takeOutId: 'tko_1', amount: 1500, currency: 'KES', askedAt: '2026-12-15T07:00:00Z', state: 'back', backWhy: 'put_back', putBackWhy: 'Your number keeps changing' } });
    await act(async () => render(<TakeOutSheet open onClose={() => undefined} view={back} busy={false} onAsk={vi.fn()} />, host));
    expect(document.body.textContent).toContain(t('agent.takeOut.latestBackPutBack'));
    expect(document.body.textContent).toContain(t('agent.takeOut.putBackWhy', { why: 'Your number keeps changing' }));
    // A reason on any other ending is not staff's to show: only a put-back says one.
    const failed = view({ latest: { takeOutId: 'tko_1', amount: 1500, currency: 'KES', askedAt: '2026-12-15T07:00:00Z', state: 'back', backWhy: 'failed', putBackWhy: 'not for the shop' } });
    await act(async () => render(<TakeOutSheet open onClose={() => undefined} view={failed} busy={false} onAsk={vi.fn()} />, host));
    expect(document.body.textContent).not.toContain('not for the shop');
  });

  it('one that came back says why, and in the shop’s words', async () => {
    const back = view({ latest: { takeOutId: 'tko_1', amount: 1500, currency: 'KES', askedAt: '2026-12-15T07:00:00Z', state: 'back', backWhy: 'refused' } });
    await act(async () => render(<TakeOutSheet open onClose={() => undefined} view={back} busy={false} onAsk={vi.fn()} />, host));
    expect(document.body.textContent).toContain(t('agent.takeOut.latestBack', { amount: money(1500, 'KES') }));
    expect(document.body.textContent).toContain(t('agent.takeOut.latestBackRefused'));
  });
});

/*
 * 2026-12-17 (s4) — A CALL-BACK THAT LOST THE RACE, as the app runs it: staff sent the take-out just before the shop tapped "Cancel".
 * The server refuses (nothing moves); the app says why and reads the take-out again, so the sheet no longer offers the cancel and
 * says it is on its way — never a button left that can only be refused again.
 */
describe('a call-back refused because it was sent meanwhile, as the app runs it', () => {
  afterEach(() => localStorage.clear());

  it('says why, and reads the take-out again: no cancel offered, on its way', async () => {
    const { openShop, runShopApp, standInServer, SHOP } = await import('./hookHarness');
    const latest = { takeOutId: 'tko_9', amount: 1500, currency: 'KES', askedAt: '2026-12-15T07:00:00Z' };
    const asked = view({ standing: 'waiting', latest: { ...latest, state: 'asked', cancellable: true } });
    const sent = view({ standing: 'waiting', latest: { ...latest, state: 'on_its_way', to: '254712***678' } });
    let sentMeanwhile = false;
    const refusal = { code: 'CONFLICT', status: 409, title: 'Conflict', detail: 'It has already been sent, so it can no longer be cancelled or put back.', retryable: false };
    const server = standInServer(
      openShop({
        takeOut: () => ({ data: sentMeanwhile ? sent : asked }),
        cancelTakeOut: () => {
          sentMeanwhile = true;
          return { error: refusal as never };
        },
      }),
    );
    const app = await runShopApp(server);
    expect(app.state.takeOut?.latest?.cancellable).toBe(true);
    let done = true;
    await app.act(async (a) => void (done = await a.cancelTakeOut('tko_9')));
    expect(done).toBe(false);
    expect(server.called('cancelTakeOut')).toEqual([[SHOP, 'tko_9']]);
    expect(app.state.error?.code).toBe('CONFLICT');
    expect(app.state.takeOut?.latest?.state).toBe('on_its_way');
    expect(app.state.takeOut?.latest?.cancellable).toBeUndefined();
    await app.stop();
  });
});
