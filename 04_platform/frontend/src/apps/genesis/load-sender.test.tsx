// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgClient } from '../../lib/sbg';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import type { SendActions, SendState } from './useSendApp';
import { LoadPostScreen } from './screens/PersonLoad';

/*
 * 2026-12-22 — WHO SENDS A LOAD (CMR box 1), on the form (the owner: "I the sender have saved my address in the settings of the
 * send app. It could read from there and ask for confirmation if it is the right sender address or edit it specific for the form").
 * Held to here: the saved name and address are shown and asked, one tap says yes; changing them is for this load only; with
 * nothing saved, both are asked in place; and nothing is ever written back to the Settings.
 */
describe('who sends a load', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  const mount = async (me: { displayName?: string; address?: string }) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const calls: string[] = [];
    const answer = (method: string) =>
      vi.fn(async (path: string) => {
        calls.push(method + ' ' + path);
        return { data: path === '/v1/sbg/account/me' ? me : {} };
      });
    const raw = { GET: answer('GET'), POST: answer('POST'), PATCH: answer('PATCH'), PUT: answer('PUT') };
    const client = { request: (run: (c: unknown) => unknown) => run(raw) } as unknown as SbgClient;
    await act(async () => render(<LoadPostScreen state={{ authPhone: '+31612345678', dims: { kg: '3' } } as unknown as SendState} actions={{ go: vi.fn() } as unknown as SendActions} client={client} />, host));
    await act(async () => {
      await new Promise((done) => setTimeout(done, 0));
    });
    return { calls };
  };
  const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key));
  const field = (id: string) => host.querySelector('#' + id) as HTMLInputElement | HTMLTextAreaElement | null;

  it('shows the saved name and address and asks; one tap says yes', async () => {
    await mount({ displayName: 'Sam de Vries', address: 'Kerkstraat 1, Leiden' });
    expect(host.textContent).toContain('Sam de Vries');
    expect(host.textContent).toContain('Kerkstraat 1, Leiden');
    expect(host.textContent).toContain(t('send.load.senderAsk'));
    expect(field('load-sender-address')).toBeNull();
    await tap(button('send.load.senderYes'));
    expect(host.textContent).toContain(t('send.load.senderConfirmed'));
    expect(button('send.load.senderYes')).toBeUndefined();
  });

  it('changed for this load only, and back to the saved one in one tap', async () => {
    const { calls } = await mount({ displayName: 'Sam de Vries', address: 'Kerkstraat 1, Leiden' });
    await tap(button('send.load.senderChange'));
    expect(field('load-sender-address')?.value).toBe('Kerkstraat 1, Leiden');
    expect(host.textContent).toContain(t('send.load.senderOnlyThisLoad'));
    await act(async () => {
      field('load-sender-address')!.value = 'Haven 9, Katwijk';
      field('load-sender-address')!.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(field('load-sender-address')?.value).toBe('Haven 9, Katwijk');
    await tap(button('send.load.senderUseSaved'));
    expect(field('load-sender-address')).toBeNull();
    expect(host.textContent).toContain('Kerkstraat 1, Leiden');
    expect(host.textContent).toContain(t('send.load.senderConfirmed'));
    // The Settings were read, never written.
    expect(calls.filter((c) => c.includes('/account/'))).toEqual(['GET /v1/sbg/account/me']);
  });

  it('nothing saved: the name and the address are asked in place', async () => {
    await mount({ displayName: 'Sam de Vries' });
    expect(field('load-sender-name')?.value).toBe('Sam de Vries');
    expect(field('load-sender-address')?.value).toBe('');
    expect(button('send.load.senderYes')).toBeUndefined();
    expect(button('send.load.senderUseSaved')).toBeUndefined();
  });
});
