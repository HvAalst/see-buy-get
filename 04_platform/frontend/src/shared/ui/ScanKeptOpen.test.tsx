// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../i18n';
import { ScanField } from './ScanField';
import { Scanner } from './Scanner';

/*
 * 2026-12-08 — THE SORT FLOOR'S SCANNING (hub plan part 1), run on a page: the camera kept open reads one label after
 * another and sends each, the same label still in view is not read twice, and it closes only on "Done scanning"; a hand
 * scanner's Enter in a scan field sends what is in it. Without `continuous`, the camera closes on its first read, as before.
 */
let host: HTMLElement;
let seen: string[] = [];
const stops: Array<() => void> = [];

beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement('div');
  document.body.appendChild(host);
  seen = [];
  // The camera: a stream that can be stopped, and a reader that sees whatever label is held up now.
  (window as unknown as { BarcodeDetector: unknown }).BarcodeDetector = class {
    static getSupportedFormats = async () => ['qr_code'];
    async detect() {
      return seen.map((rawValue) => ({ rawValue }));
    }
  };
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: async () => {
        const track = { stop: vi.fn(), getCapabilities: () => ({}) };
        stops.push(track.stop);
        return { getTracks: () => [track], getVideoTracks: () => [track] };
      },
    },
  });
  HTMLMediaElement.prototype.play = function play() {
    return Promise.resolve();
  };
  // The page takes the stand-in stream as a phone's video takes a camera's.
  Object.defineProperty(HTMLMediaElement.prototype, 'srcObject', {
    configurable: true,
    get(this: { kept?: unknown }) {
      return this.kept ?? null;
    },
    set(this: { kept?: unknown }, v: unknown) {
      this.kept = v;
    },
  });
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  vi.useRealTimers();
  delete (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector;
});

const frames = async (n = 2) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(230 * n);
  });
};

describe('the camera kept open', () => {
  it('sends each label it reads, not the same one twice while it is in view, and closes only on “Done scanning”', async () => {
    const results: string[] = [];
    const onClose = vi.fn();
    await act(async () => {
      render(<Scanner open expect="parcel" title="Sort" continuous said="Place PUD-1 in bag B-9" onResult={(v) => results.push(v)} onClose={onClose} />, host);
    });
    await frames();
    seen = ['sbg:parcel:PUD-1'];
    await frames(3);
    expect(results).toEqual(['PUD-1']);
    expect(onClose).not.toHaveBeenCalled();
    seen = ['sbg:parcel:PUD-2'];
    await frames();
    expect(results).toEqual(['PUD-1', 'PUD-2']);
    expect(host.textContent).toContain(t('common.scan.count', { count: 2 }));
    expect(host.textContent).toContain('Place PUD-1 in bag B-9');
    const done = [...host.querySelectorAll('button')].find((b) => b.textContent === t('common.scan.done'));
    expect(done).toBeTruthy();
    await act(async () => done!.click());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('without it, closes on the first read, as before', async () => {
    const results: string[] = [];
    const onClose = vi.fn();
    await act(async () => {
      render(<Scanner open expect="parcel" title="Sort" onResult={(v) => results.push(v)} onClose={onClose} />, host);
    });
    await frames();
    seen = ['sbg:parcel:PUD-1'];
    await frames(3);
    expect(results).toEqual(['PUD-1']);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(host.textContent).not.toContain(t('common.scan.done'));
  });
});

describe('a hand scanner’s Enter', () => {
  it('sends what is in the box, where the screen asks for it; nothing for an empty box', async () => {
    const onEnter = vi.fn();
    await act(async () => {
      render(<ScanField id="sort-id" label="Next parcel" value="PUD-7" onValue={() => undefined} expect="parcel" onEnter={onEnter} />, host);
    });
    const input = host.querySelector('input')!;
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(onEnter).toHaveBeenCalledWith('PUD-7');
    await act(async () => {
      render(<ScanField id="sort-id" label="Next parcel" value="" onValue={() => undefined} expect="parcel" onEnter={onEnter} />, host);
    });
    await act(async () => {
      host.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(onEnter).toHaveBeenCalledTimes(1);
  });
});
