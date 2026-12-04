// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgError } from '../../lib/sbg';
import { t } from '../i18n';
import { BADGE_READ_WAIT_MS, BadgeHolder, passWhole, type BadgeHolderShown, type BadgeRead } from './BadgeHolder';

/*
 * 2026-12-04 — WHO A BADGE IS, under the field a counter scans it into, run on a page with a stand-in clock (the owner: "go
 * ahead with your suggestions"): read once a whole pass is in the field — its QR code, or the badge with six digits — and
 * not before; the driver's photo, name and plate; the server's words for a wrong code; no signal said, and asked again
 * when it comes back; an answer about a pass no longer in the field never shown.
 */
const PASS = 'DRV-7CFC59B2-482913';
const QR = `${PASS}:23456789ABCDEFGHJKMNPQRS`;
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const amos = (more: Partial<BadgeHolderShown> = {}): BadgeHolderShown => ({ badgeId: 'DRV-7CFC59B2', name: 'Amos Kiprotich', plate: 'KMEA 123B', photo: PNG, ...more });
const ok = (who: BadgeHolderShown) => ({ data: who, error: null });
const err = (code: string, status: number, detail = ''): { data: null; error: SbgError } => ({ data: null, error: { code, status, title: code, detail, retryable: status === 0 } });

describe('which passes are whole enough to ask about', () => {
  it('takes the QR code off the driver’s phone and a badge with six digits — never a badge alone or digits still being typed', () => {
    expect(passWhole(PASS)).toBe(true);
    expect(passWhole(PASS.toLowerCase())).toBe(true);
    expect(passWhole(QR)).toBe(true);
    expect(passWhole(`sbg:badge:${QR}`)).toBe(true);
    expect(passWhole('DRV-7CFC59B2')).toBe(false);
    expect(passWhole('DRV-7CFC59B2-48291')).toBe(false);
    expect(passWhole('DRV-7CFC59B2-4829135')).toBe(false);
    expect(passWhole('BADGE-1A2B3C4D')).toBe(false);
    expect(passWhole('')).toBe(false);
    expect(passWhole(undefined)).toBe(false);
  });
});

describe('who a badge is, on a page', () => {
  let host: HTMLElement;
  beforeEach(() => {
    vi.useFakeTimers();
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.useRealTimers();
  });
  const show = async (shown: string, read: BadgeRead) => {
    await act(async () => {
      render(<BadgeHolder shown={shown} read={read} />, host);
    });
  };
  const wait = async (ms: number) => {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  };
  const text = () => host.textContent ?? '';

  it('reads a whole pass once the typing stops, and shows the photo, the name and the plate with the question to ask', async () => {
    const read = vi.fn<BadgeRead>(async () => ok(amos()));
    // Typed digit by digit: nothing is asked until six are there and the typing has stopped.
    for (const shown of ['DRV-7CFC59B2', 'DRV-7CFC59B2-4829', 'DRV-7CFC59B2-48291']) await show(shown, read);
    await wait(BADGE_READ_WAIT_MS * 2);
    expect(read).not.toHaveBeenCalled();
    expect(host.innerHTML).toBe('');
    await show(PASS, read);
    await wait(BADGE_READ_WAIT_MS - 100);
    expect(read).not.toHaveBeenCalled();
    await wait(200);
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith(PASS);
    const img = host.querySelector<HTMLImageElement>('.badgeholder img');
    expect(img?.getAttribute('src')).toBe(PNG);
    expect(img?.getAttribute('alt')).toBe(t('common.badgeHolder.photoAlt', { name: 'Amos Kiprotich' }));
    expect(text()).toContain('Amos Kiprotich');
    expect(text()).toContain(t('common.badgeHolder.vehicle', { plate: 'KMEA 123B' }));
    expect(text()).toContain(t('common.badgeHolder.check'));
    expect(text()).not.toContain(t('common.badgeHolder.noPhoto'));
    // A seventh digit: no whole pass any more, nothing shown.
    await show(`${PASS}7`, read);
    expect(host.querySelector('.badgeholder')).toBeNull();
  });

  it('says so in words when no badge photo was added, and says a bus driver on the route’s list as such', async () => {
    await show(QR, async () => ok(amos({ photo: undefined })));
    await wait(BADGE_READ_WAIT_MS);
    expect(host.querySelector('.badgeholder img')).toBeNull();
    expect(text()).toContain(t('common.badgeHolder.noPhoto'));
    await show(`${PASS.slice(0, -1)}4`, async () => ok({ badgeId: 'BUS-1', name: 'Bus Read', corridor: true }));
    await wait(BADGE_READ_WAIT_MS);
    expect(text()).toContain(t('common.badgeHolder.corridor'));
    expect(text()).not.toContain(t('common.badgeHolder.noPhoto'));
    // A picture that is no picture carried in the answer is not shown.
    await show(`${PASS.slice(0, -1)}5`, async () => ok(amos({ photo: 'https://elsewhere.example/face.png' })));
    await wait(BADGE_READ_WAIT_MS);
    expect(host.querySelector('.badgeholder img')).toBeNull();
  });

  it('says a wrong code in the server’s words, before anything is handed', async () => {
    const said = 'That is not the code on the driver’s phone.';
    await show(PASS, async () => err('DRIVER_PASS_WRONG', 403, said));
    await wait(BADGE_READ_WAIT_MS);
    expect(text()).toContain(said);
    expect(host.querySelector('.badgeholder')).toBeNull();
  });

  it('says there is no signal, and asks again when it comes back', async () => {
    let signal = false;
    const read = vi.fn<BadgeRead>(async () => (signal ? ok(amos()) : err('NETWORK', 0)));
    await show(PASS, read);
    await wait(BADGE_READ_WAIT_MS);
    expect(text()).toContain(t('common.badgeHolder.noSignal'));
    signal = true;
    await act(async () => {
      globalThis.dispatchEvent(new Event('online'));
    });
    await wait(0);
    expect(read).toHaveBeenCalledTimes(2);
    expect(text()).toContain('Amos Kiprotich');
    expect(text()).not.toContain(t('common.badgeHolder.noSignal'));
    // Shown: signal coming back again asks nothing more.
    await act(async () => {
      globalThis.dispatchEvent(new Event('online'));
    });
    await wait(0);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('shows nothing for a busy door: the hand-over says its own answer', async () => {
    await show(PASS, async () => err('RATE_LIMITED', 429, 'Too many tries.'));
    await wait(BADGE_READ_WAIT_MS);
    expect(text()).not.toContain('Too many tries.');
    expect(text()).not.toContain(t('common.badgeHolder.noSignal'));
  });

  it('never shows an answer about a pass no longer in the field', async () => {
    let answer: (v: { data: unknown; error: SbgError | null }) => void = () => undefined;
    const slow = vi.fn<BadgeRead>(() => new Promise((resolve) => (answer = resolve)));
    await show(PASS, slow);
    await wait(BADGE_READ_WAIT_MS);
    expect(slow).toHaveBeenCalledTimes(1);
    expect(text()).toContain(t('common.badgeHolder.reading'));
    // The field moves on to another driver's pass before the first answer comes.
    const other = vi.fn<BadgeRead>(async () => ok(amos({ name: 'Wanjiru Njeri', photo: undefined })));
    await show('DRV-11AA22BB-135790', other);
    await act(async () => answer(ok(amos())));
    // The first answer comes while the second pass waits to be read: it is not shown, not even for a moment (the page drawn
    // again, the second pass's wait not yet run out).
    await wait(0);
    expect(slow).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    expect(text()).not.toContain('Amos Kiprotich');
    await wait(BADGE_READ_WAIT_MS);
    expect(text()).toContain('Wanjiru Njeri');
    expect(text()).not.toContain('Amos Kiprotich');
  });
});
