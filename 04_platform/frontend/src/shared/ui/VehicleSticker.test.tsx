// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgClient, SbgError } from '../../lib/sbg';
import { t } from '../i18n';
import { tap, withText } from '../taps';
import { VehicleSticker, type VehicleStickerShown } from './VehicleSticker';

/*
 * 2026-12-04 — A NEW STICKER ASKED FOR, AND NO ANSWER (the review of 12-04): it may have been made, and the sticker on the
 * screen is then dead — so it is not shown to print until the sticker in force is read again, by a tap or when signal comes
 * back; said new only when it changed.
 */
const OLD: VehicleStickerShown = { vehicleId: 'veh_1', plate: 'KDA 100A', code: 'VEH-1', qr: 'sbg:vehicle:VEH-1:23456789ABCDEFGHJKMNPQRS', check: 'K7M2QX', typingClosed: false };
const NEW: VehicleStickerShown = { ...OLD, qr: 'sbg:vehicle:VEH-1:ZYXWVUTSRQPNMKJHGFEDCBA9', check: 'P4Q8RT' };
const NO_SIGNAL: SbgError = { code: 'NETWORK', status: 0, title: 'No signal', detail: 'offline', retryable: true };

/** A stand-in client: what each call answers, in turn; a call with nothing left answers no signal. */
function standIn(answers: { get: Array<VehicleStickerShown | null>; post: Array<VehicleStickerShown | null> }) {
  const calls: string[] = [];
  const sbg = {
    request: async (fn: (c: unknown) => unknown) => {
      const call = (await fn({ GET: (path: string) => ({ method: 'GET', path }), POST: (path: string) => ({ method: 'POST', path }) })) as { method: 'GET' | 'POST' };
      calls.push(call.method);
      const next = (call.method === 'GET' ? answers.get : answers.post).shift() ?? null;
      return next ? { data: next, error: null, status: 200 } : { data: null, error: NO_SIGNAL, status: 0 };
    },
  } as unknown as SbgClient;
  return { sbg, calls };
}

describe('a vehicle’s sticker made new with no answer, on a page', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const mount = async (sbg: SbgClient) => {
    await act(async () => {
      render(<VehicleSticker sbg={sbg} vehicleId="veh_1" plate="KDA 100A" printNote="On the dashboard" qrLabel="Sticker of KDA 100A" printLabel="Print the sticker" printBlocked="Allow pop-ups" />, host);
    });
    await act(async () => {
      await new Promise((done) => setTimeout(done, 0));
    });
  };
  const text = () => host.textContent ?? '';
  const askNew = async () => {
    await tap(withText(host, 'button', t('common.sticker.renew')));
    await tap(withText(host, 'button', t('common.sticker.renewYes')));
  };

  it('hides the sticker while it is not known whether a new one was made, and shows the new one, said new, when signal comes back', async () => {
    // Read: the old one. Made new: no answer. Read again at once: no signal. Read when signal comes back: the new one.
    const { sbg, calls } = standIn({ get: [OLD, null, NEW], post: [null] });
    await mount(sbg);
    expect(text()).toContain(t('common.sticker.checkLine', { check: 'K7M 2QX' }));
    await askNew();
    expect(calls).toEqual(['GET', 'POST', 'GET']);
    expect(text()).toContain(t('common.sticker.renewUnknown'));
    expect(host.querySelector('.qr__svg')).toBeNull();
    expect(withText(host, 'button', 'Print the sticker')).toBeUndefined();
    await act(async () => {
      globalThis.dispatchEvent(new Event('online'));
      await new Promise((done) => setTimeout(done, 0));
    });
    expect(text()).not.toContain(t('common.sticker.renewUnknown'));
    expect(text()).toContain(t('common.sticker.checkLine', { check: 'P4Q 8RT' }));
    expect(text()).toContain(t('common.sticker.renewed'));
    expect(host.querySelector('.qr__svg')).toBeTruthy();
  });

  it('shows the old one again, not said new, when a tap reads that it was not made', async () => {
    const { sbg } = standIn({ get: [OLD, null, OLD], post: [null] });
    await mount(sbg);
    await askNew();
    expect(text()).toContain(t('common.sticker.renewUnknown'));
    await tap(withText(host, 'button', t('common.retry')));
    expect(text()).not.toContain(t('common.sticker.renewUnknown'));
    expect(text()).toContain(t('common.sticker.checkLine', { check: 'K7M 2QX' }));
    expect(text()).not.toContain(t('common.sticker.renewed'));
  });
});
