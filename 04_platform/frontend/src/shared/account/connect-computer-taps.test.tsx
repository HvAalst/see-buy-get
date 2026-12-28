// @vitest-environment happy-dom
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeConfig } from '../../lib/sbg';
import { isBorrowed } from '../borrowed';
import { tap, withText } from '../taps';
import { ComputerSignIn, POLL_MS } from './ComputerSignIn';
import { ConnectComputer } from './ConnectComputer';
import type { PinDevicesApi } from './devices';

/*
 * 2026-12-26 — "CONNECT A COMPUTER", BOTH HALVES, TAPPED THROUGH (the owner: "like WhatsApp connect a device"). The computer shows a
 * code and goes in when the phone said yes; the phone scans or types it, holds it beside the computer's, and gives its PIN.
 */
let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
});
afterEach(() => {
  render(null, host);
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const type = async (sel: string, value: string) => {
  const el = host.querySelector(sel) as HTMLInputElement;
  await act(async () => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
};
const says = () => (host.textContent ?? '').replace(/\s+/g, ' ');

describe('the computer', () => {
  /** The server, as the computer meets it: a code, then what each asking after it is answered. */
  function server(answers: Array<Record<string, unknown>>) {
    const asked: string[] = [];
    let n = 0;
    vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) => {
      const path = new URL(typeof url === 'string' ? url : url instanceof URL ? url.href : url.url, 'http://x').pathname;
      const body = JSON.parse(String(init?.body ?? (url instanceof Request ? await url.text() : '{}')));
      asked.push(path.split('/').pop()!);
      if (path.endsWith('/ask')) return new Response(JSON.stringify({ code: ['K7M2P9QX', 'W4RT8HJN', 'C3DE5FGH'][n], secret: `secret-${n++}`, seconds: 300 }), { status: 201 });
      expect(body.secret).toBe(`secret-${n - 1}`);
      return new Response(JSON.stringify(answers.shift() ?? { state: 'waiting' }), { status: 200 });
    });
    return asked;
  }
  const later = async (ms: number) => {
    await act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
  };

  it('shows a square code and its letters, asks until a phone said yes, and goes in once', async () => {
    vi.useFakeTimers();
    const asked = server([{ state: 'waiting' }, { state: 'connected', signIn: { personId: 'did:p' }, device: 'dvc_1' }]);
    const into: unknown[] = [];
    await act(async () => render(<ComputerSignIn computer config={makeConfig('business', '1')} app="business" onConnected={(c) => void into.push(c)} />, host));
    await later(10);
    expect(says()).toContain('K7M2-P9QX');
    expect(host.querySelector('svg, img, canvas')).toBeTruthy();
    await later(POLL_MS + 10);
    expect(into).toEqual([]);
    await later(POLL_MS + 10);
    expect(into).toEqual([{ state: 'connected', signIn: { personId: 'did:p' }, device: 'dvc_1' }]);
    await later(POLL_MS * 5);
    expect(asked).toEqual(['ask', 'collect', 'collect']);
  });

  it('knows a computer that is not theirs from one that is: only on theirs is anything kept after signing out', async () => {
    vi.useFakeTimers();
    for (const [device, borrowed] of [[undefined, true], ['dvc_1', false]] as const) {
      server([{ state: 'connected', signIn: { personId: 'did:p' }, ...(device ? { device } : {}) }]);
      await act(async () => render(<ComputerSignIn computer config={makeConfig('business', '1')} app="business" onConnected={() => undefined} />, host));
      await later(POLL_MS + 20);
      expect({ device, borrowed: isBorrowed() }).toEqual({ device, borrowed });
      await act(async () => render(null, host));
    }
  });

  it('shows another code by itself when the first runs out, then waits for a tap', async () => {
    vi.useFakeTimers();
    const asked = server([{ state: 'gone' }, { state: 'gone' }]);
    await act(async () => render(<ComputerSignIn computer config={makeConfig('fleet', '1')} app="fleet" onConnected={() => undefined} />, host));
    await later(10);
    await later(POLL_MS + 10);
    expect(says()).toContain('W4RT-8HJN');
    await later(POLL_MS + 10);
    await later(60_000);
    expect(asked).toEqual(['ask', 'collect', 'ask', 'collect']);
    expect(says()).not.toContain('W4RT-8HJN');
    await act(async () => (withText(host, 'button', 'Show a new code') as HTMLElement).click());
    await later(10);
    expect(says()).toContain('C3DE-5FGH');
  });

  it('is not on a phone, and asks the server nothing there', async () => {
    const asked = server([]);
    await act(async () => render(<ComputerSignIn computer={false} config={makeConfig('fleet', '1')} app="fleet" onConnected={() => undefined} />, host));
    expect(host.innerHTML).toBe('');
    expect(asked).toEqual([]);
  });
});

describe('the phone', () => {
  const COMPUTER = { id: 'cmp_1', name: 'Chrome, Windows', kept: true };
  function phone(over: Partial<{ look: unknown; connect: unknown; list: unknown[] }> = {}) {
    const calls: Array<[string, unknown]> = [];
    const answer = (what: string, said: unknown) => async (arg: unknown) => {
      calls.push([what, arg]);
      return said as never;
    };
    const list = over.list ?? [];
    const devices = {
      read: async () => ({ data: { devices: list }, error: null }),
      computers: {
        look: answer('look', over.look ?? { data: { app: 'business', name: 'Chrome, Windows', fits: true, which: 0 }, error: null }),
        connect: answer('connect', over.connect ?? { data: { connected: true, name: 'Chrome, Windows', app: 'business' }, error: null }),
        disconnect: async (id: string) => {
          calls.push(['disconnect', id]);
          list.splice(0);
          return { data: { disconnected: true }, error: null };
        },
      },
    } as unknown as PinDevicesApi;
    return { calls, devices };
  }
  const show = async (devices: PinDevicesApi, code?: string, byPassword = false) => {
    await act(async () => render(<ConnectComputer devices={devices} byPassword={byPassword} code={code} onClose={() => undefined} />, host));
    await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
  };

  it('takes a typed code, holds it beside the computer’s own, asks the PIN, and connects — not remembered unless they say so', async () => {
    const { calls, devices } = phone();
    await show(devices);
    await type('#computer-code', 'k7m2-p9qx');
    expect(calls).toEqual([['look', 'K7M2P9QX']]);
    expect(says()).toContain('K7M2-P9QX');
    expect(says()).toContain('Chrome, Windows');
    const go = () => withText(host, 'button', 'Connect this computer') as HTMLButtonElement;
    expect(go().disabled).toBe(true);
    await type('#computer-pin', '48261');
    await tap(go());
    expect(calls[1]).toEqual(['connect', { code: 'K7M2P9QX', secret: '48261', keep: false, which: 0 }]);
    expect(says()).toContain('The computer is connected');
  });

  it('is remembered where they tick that it is their own; a wrong PIN is said, and connects nothing', async () => {
    const { calls, devices } = phone({ connect: { data: null, error: { code: 'PIN_WRONG', status: 403, title: '', detail: 'That is not your PIN.', retryable: false } } });
    await show(devices, 'K7M2P9QX');
    await tap(host.querySelector('.checkgate button, .checkgate input, [role="checkbox"], input[type="checkbox"]'));
    await type('#computer-pin', '11112');
    await tap(withText(host, 'button', 'Connect this computer'));
    expect(calls[1]).toEqual(['connect', { code: 'K7M2P9QX', secret: '11112', keep: true, which: 0 }]);
    expect(host.querySelector('.note--danger, .note')).toBeTruthy();
    expect(says()).not.toContain('The computer is connected');
  });

  it('says a code no computer shows, and is back at scanning', async () => {
    const { calls, devices } = phone({ look: { data: null, error: { code: 'NOT_FOUND', status: 404, title: '', detail: 'No computer shows this code now.', retryable: false } } });
    await show(devices, 'K7M2P9QX');
    expect(calls).toEqual([['look', 'K7M2P9QX']]);
    expect(says()).toContain('No computer shows this code now.');
    expect(withText(host, 'button', 'Scan the code')).toBeTruthy();
  });

  it('leads to the app the computer has open where it is another one, and asks no PIN for it here', async () => {
    const { devices } = phone({ look: { data: { app: 'agent', name: '', fits: false, which: 0 }, error: null } });
    await show(devices, 'K7M2P9QX');
    expect(host.querySelector('a.btn')?.getAttribute('href')).toMatch(/agent\/\?computer=K7M2P9QX$/);
    expect(host.querySelector('#computer-pin')).toBeNull();
  });

  it('lists the computers connected now, not the phones, and disconnects one with a tap', async () => {
    const { calls, devices } = phone({ list: [{ id: 'd1', addedAt: '2026-12-26T09:00:00Z', name: 'Android' }, { id: 'd2', addedAt: '2026-12-26T10:00:00Z', name: 'Chrome, Windows', computer: COMPUTER }] });
    await show(devices);
    expect(host.querySelectorAll('[role="listitem"]').length).toBe(1);
    await tap(withText(host, 'button', 'Disconnect'));
    expect(calls).toEqual([['disconnect', 'cmp_1']]);
    expect(says()).toContain('No computer is connected');
  });
});
