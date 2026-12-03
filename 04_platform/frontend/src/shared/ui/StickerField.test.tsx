// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../i18n';
import type { StickerShown } from '../sticker';
import { StickerField } from './StickerField';

/*
 * 2026-12-03 — A STICKER SCANNED, OR ITS NUMBER TYPED WITH ITS CHECK CODE, typed into on a page (the owner: "a QR and a
 * code that needs to match"). The box shows the number only and never the secret; a scan (by camera, or by a scanner
 * that types) keeps the QR code's text aside; typing drops it; a number typed asks for the check code, unless typing is
 * closed for it.
 */
const SECRET = 'K7M2QXABCDEFGHJK23456789';
/** The last of what was handed on (the apps build for es2020: no Array.prototype.at). */
const last = <T,>(xs: T[]): T | undefined => xs[xs.length - 1];

describe('a sticker’s box, typed into', () => {
  let host: HTMLElement;
  const shownCalls: StickerShown[] = [];
  const checkCalls: string[] = [];
  const mount = async (shown: StickerShown, more: { check?: string; closed?: boolean; checkHint?: string } = {}) => {
    shownCalls.length = 0;
    checkCalls.length = 0;
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(
        <StickerField
          id="bag"
          label="The bag’s tag"
          expect="tote"
          shown={shown}
          onShown={(v) => void shownCalls.push(v)}
          check={more.check ?? ''}
          onCheck={(v) => void checkCalls.push(v)}
          {...(more.closed ? { closed: true } : {})}
          {...(more.checkHint ? { checkHint: more.checkHint } : {})}
        />,
        host,
      );
    });
  };
  const type = async (el: Element | null, value: string) => {
    if (!el) throw new Error('no box to type in');
    await act(async () => {
      (el as HTMLInputElement).value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const checkBox = () => host.querySelector('#bag-check') as HTMLInputElement | null;
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });

  it('asks for nothing more while the box is empty', async () => {
    await mount({ code: '' });
    expect(checkBox()).toBeNull();
    expect(host.textContent).not.toContain(t('common.sticker.scanned'));
  });

  it('takes a number typed as a number, with no QR code’s text', async () => {
    await mount({ code: '' });
    await type(host.querySelector('#bag'), 'bag-1');
    expect(last(shownCalls)).toEqual({ code: 'BAG-1' });
  });

  it('takes what a scanner types — the app’s prefix, the number and the secret — as a scan', async () => {
    await mount({ code: '' });
    await type(host.querySelector('#bag'), `sbg:tote:BAG-1:${SECRET}`);
    expect(last(shownCalls)).toEqual({ code: 'BAG-1', qr: `BAG-1:${SECRET}` });
  });

  it('shows the number of a scan, never its secret, and asks no check code', async () => {
    await mount({ code: 'BAG-1', qr: `BAG-1:${SECRET}` });
    expect((host.querySelector('#bag') as HTMLInputElement).value).toBe('BAG-1');
    expect(host.innerHTML).not.toContain(SECRET);
    expect(host.textContent).toContain(t('common.sticker.scanned'));
    expect(checkBox()).toBeNull();
  });

  it('drops the scan once the number is typed over', async () => {
    await mount({ code: 'BAG-1', qr: `BAG-1:${SECRET}` });
    await type(host.querySelector('#bag'), 'BAG-12');
    expect(last(shownCalls)).toEqual({ code: 'BAG-12' });
  });

  it('asks a number typed for its check code, with the hint given, and hands it on in capitals', async () => {
    await mount({ code: 'BAG-1' }, { checkHint: 'The six under the bag’s QR code' });
    expect(checkBox()).not.toBeNull();
    expect(host.textContent).toContain(t('common.sticker.checkLabel'));
    expect(host.textContent).toContain('The six under the bag’s QR code');
    await type(checkBox(), 'k7m 2qx');
    expect(last(checkCalls)).toBe('K7M 2QX');
  });

  it('says to scan, and asks no check code, where five wrong ones closed typing', async () => {
    await mount({ code: 'BAG-1' }, { closed: true });
    expect(checkBox()).toBeNull();
    expect(host.textContent).toContain(t('common.sticker.closed'));
  });
});
