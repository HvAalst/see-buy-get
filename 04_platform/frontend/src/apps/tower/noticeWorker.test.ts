import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { registerNoticeWorker } from './noticeWorker';

/*
 * 2026-12-05 — THE CONSOLE'S ONE WORKER, for its notices (scripts/push-sw.js as the build writes it for the console: no
 * request answered, nothing kept). Registered by the built console at its own address; never by the console being worked on.
 */
function browser(refuse = false) {
  const calls: Array<[string, { scope: string }]> = [];
  const nav = {
    serviceWorker: {
      register: (url: string, opts: { scope: string }) => {
        calls.push([url, opts]);
        return refuse ? Promise.reject(new Error('refused')) : Promise.resolve({});
      },
    },
  };
  return { nav, calls };
}

describe('the console’s worker', () => {
  it('is registered by the built console, at its own address and for the console alone', () => {
    const { nav, calls } = browser();
    expect(registerNoticeWorker({ PROD: true, BASE_URL: '/' }, nav)).toBe(true);
    expect(calls).toEqual([['/push-sw.js', { scope: '/' }]]);
    // Built under another address, it is registered there, and covers nothing above it.
    const other = browser();
    expect(registerNoticeWorker({ PROD: true, BASE_URL: '/ops/' }, other.nav)).toBe(true);
    expect(other.calls).toEqual([['/ops/push-sw.js', { scope: '/ops/' }]]);
  });

  it('is registered, and the browser’s offer to install held, as the console starts — before it draws', () => {
    const main = readFileSync(join(__dirname, 'main.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(main).toMatch(/\ninitI18n\(\);\nlistenForInstall\(\);\nregisterNoticeWorker\(\);\nif \(host\) render\(<Safe><App \/><\/Safe>, host\);\n/);
  });

  it('is never registered while the console is being worked on: the worker is written only by the build', () => {
    const { nav, calls } = browser();
    expect(registerNoticeWorker({ PROD: false, BASE_URL: '/' }, nav)).toBe(false);
    expect(calls).toEqual([]);
  });

  it('a browser without workers runs the console all the same, without notices', () => {
    expect(registerNoticeWorker({ PROD: true, BASE_URL: '/' }, {})).toBe(false);
    expect(registerNoticeWorker({ PROD: true, BASE_URL: '/' }, undefined)).toBe(false);
  });

  it('a browser that refuses it says nothing on the screen: the console works, without notices', async () => {
    const { nav, calls } = browser(true);
    expect(registerNoticeWorker({ PROD: true }, nav)).toBe(true);
    // Without BASE_URL, the root.
    expect(calls).toEqual([['/push-sw.js', { scope: '/' }]]);
    await new Promise((r) => setTimeout(r, 0));
  });
});
