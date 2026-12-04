// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgError } from '../../lib/sbg';
import { t } from '../i18n';
import { tap, withText } from '../taps';
import { LIVE_TAG_EVERY_MS, LIVE_TAG_STALE_MS, LiveBagTag, type LiveTag, type LiveTagRead } from './LiveBagTag';

/*
 * 2026-12-04 — A BAG'S TAG ON THE SCREEN OF WHOEVER HOLDS IT, run on a page with a stand-in clock (the owner: "I love the
 * idea of point 1 and 2"): its QR code changes every 30 seconds, so the screen asks again every 15; with no signal the last
 * one stays and, past 45 seconds, the screen says a driver's scan of it now counts only at the bag; a refusal (the bag left)
 * is said in the server's words and asks no more; the driver's own phone keeps quiet about the 30 seconds.
 */
const tagAt = (n: number, more: Partial<LiveTag> = {}): LiveTag => ({ code: 'BAG-7Q2', qr: `sbg:tote:BAG-7Q2:${'23456789ABCDEFGHJKMNPQRS'.slice(n % 3)}${'XYZ'.slice(0, n % 3)}`, check: 'K7M2QX', changesAt: new Date(Date.now() + 30_000).toISOString(), ...more });
const ok = (tag: LiveTag) => ({ data: tag, error: null });
const err = (code: string, status: number, detail = ''): { data: null; error: SbgError } => ({ data: null, error: { code, status, title: code, detail, retryable: status === 0 } });

describe('a bag’s tag that changes every 30 seconds, on a page', () => {
  let host: HTMLElement;
  beforeEach(() => {
    // The stand-in clock moves with the real one too, so a tap's own wait (taps.ts) is not frozen; the 15 seconds are moved
    // on by hand.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.useRealTimers();
  });
  const mount = async (read: LiveTagRead, more: { carried?: boolean; console?: boolean; onRefused?: (e: SbgError) => void } = {}) => {
    await act(async () => {
      render(<LiveBagTag code="BAG-7Q2" read={read} label="Tag of bag BAG-7Q2" {...more} />, host);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
  };
  const qrDrawn = () => host.querySelector('.qr__svg path')?.getAttribute('d') ?? null;
  const text = () => host.textContent ?? '';
  const wait = async (ms: number) => {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  };

  it('shows the QR code with the check code under it, says it changes, and asks again every 15 seconds', async () => {
    let n = 0;
    const read = vi.fn<LiveTagRead>(async () => ok(tagAt(n++)));
    await mount(read);
    expect(read).toHaveBeenCalledTimes(1);
    const first = qrDrawn();
    expect(first).toBeTruthy();
    expect(text()).toContain(t('common.sticker.checkLine', { check: 'K7M 2QX' }));
    expect(text()).toContain(t('common.sticker.liveHint'));
    await wait(LIVE_TAG_EVERY_MS);
    expect(read).toHaveBeenCalledTimes(2);
    expect(qrDrawn()).not.toBe(first);
  });

  it('with no signal at first, says the tag did not load, and a tap asks again', async () => {
    let signal = false;
    const read = vi.fn<LiveTagRead>(async () => (signal ? ok(tagAt(1)) : err('NETWORK', 0)));
    await mount(read);
    expect(qrDrawn()).toBeNull();
    expect(text()).toContain(t('common.sticker.tagNotLoaded'));
    signal = true;
    await tap(withText(host, 'button', t('common.retry')));
    await wait(0);
    expect(qrDrawn()).toBeTruthy();
    expect(text()).not.toContain(t('common.sticker.tagNotLoaded'));
  });

  it('keeps the last code with no signal, and past 45 seconds says a scan of it counts only at the bag — until signal comes back', async () => {
    let signal = true;
    let n = 0;
    const read = vi.fn<LiveTagRead>(async () => (signal ? ok(tagAt(n++)) : err('NETWORK', 0)));
    await mount(read);
    const shown = qrDrawn();
    signal = false;
    await wait(LIVE_TAG_EVERY_MS * 2);
    // 30 seconds without a new one: still shown, nothing said yet.
    expect(qrDrawn()).toBe(shown);
    expect(text()).not.toContain(t('common.sticker.liveStale'));
    await wait(LIVE_TAG_STALE_MS - LIVE_TAG_EVERY_MS);
    expect(qrDrawn()).toBe(shown);
    expect(text()).toContain(t('common.sticker.liveStale'));
    // Signal again: asked at once, and the note goes.
    signal = true;
    await act(async () => {
      globalThis.dispatchEvent(new Event('online'));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(qrDrawn()).not.toBe(shown);
    expect(text()).not.toContain(t('common.sticker.liveStale'));
  });

  it('on the driver’s own phone, keeps the last code quietly: a counter takes one that ran out', async () => {
    let signal = true;
    const read = vi.fn<LiveTagRead>(async () => (signal ? ok(tagAt(0)) : err('NETWORK', 0)));
    await mount(read, { carried: true });
    expect(text()).not.toContain(t('common.sticker.liveHint'));
    signal = false;
    await wait(LIVE_TAG_STALE_MS * 2);
    expect(qrDrawn()).toBeTruthy();
    expect(text()).not.toContain(t('common.sticker.liveStale'));
  });

  it('says a refusal in the server’s words, tells the screen, and asks no more', async () => {
    const said = 'Bag BAG-7Q2 is not at your shop or hub: its tag is shown where it stands.';
    const read = vi.fn<LiveTagRead>(async () => err('FORBIDDEN', 403, said));
    const refusals: SbgError[] = [];
    await mount(read, { onRefused: (e) => void refusals.push(e) });
    expect(text()).toContain(said);
    expect(refusals.map((e) => e.code)).toEqual(['FORBIDDEN']);
    await wait(LIVE_TAG_EVERY_MS * 4);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('keeps asking after a server hiccup or a busy answer: only the server’s word about the bag stops it', async () => {
    // A deploy answers 503 for a moment, and a busy door 429: neither says anything about the bag, so the screen does not
    // stop showing its code for good.
    const answers: Array<{ data: unknown; error: SbgError | null }> = [err('UPSTREAM', 503), err('RATE_LIMITED', 429), ok(tagAt(0))];
    const read = vi.fn<LiveTagRead>(async () => answers.shift() ?? ok(tagAt(1)));
    const refusals: SbgError[] = [];
    await mount(read, { onRefused: (e) => void refusals.push(e) });
    expect(qrDrawn()).toBeNull();
    await wait(LIVE_TAG_EVERY_MS);
    expect(qrDrawn()).toBeNull();
    await wait(LIVE_TAG_EVERY_MS);
    expect(qrDrawn()).toBeTruthy();
    expect(refusals).toEqual([]);
  });

  it('says typing is closed for the bag, with a lock mark — in the console’s look there', async () => {
    const read = vi.fn<LiveTagRead>(async () => ok(tagAt(0, { typingClosed: true })));
    await mount(read, { console: true });
    const note = [...host.querySelectorAll('.cnote')].find((el) => (el.textContent ?? '').includes(t('common.sticker.bagClosedNow')));
    expect(note).toBeTruthy();
    expect(note!.querySelector('svg')).toBeTruthy();
    expect(host.querySelector('.note')).toBeNull();
    expect(host.querySelector('.chint')?.textContent).toContain(t('common.sticker.liveHint'));
  });
});
