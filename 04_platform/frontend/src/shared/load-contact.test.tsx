// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgClient } from '../lib/sbg';
import { t } from './i18n';
import { tap, withText } from './taps';
import { LoadContact, MessageAboutLoad, loadMoment, type LoadToContact } from './LoadContact';

/*
 * 2026-12-23 — A LOAD AND ITS DRIVER, for whoever sent it (the owner: "I can't see the actual image"; "the sender can't send a message to
 * the driver"): the photographs its note names, opened large in one tap; the one chat about it; and that it is later than it should be.
 */
const AT = '2026-12-22T09:00:00.000Z';
const load = (over: Partial<LoadToContact> = {}): LoadToContact => ({ freightId: 'frt_1', code: 'FRT-007', ...over });

describe('a load and its driver, for whoever sent it', () => {
  let host: HTMLElement;
  let asked: Array<{ method: string; path: string; opts: { params?: { path?: Record<string, string>; query?: Record<string, string> }; body?: unknown } }>;
  let answer: (path: string, opts: { params?: { path?: Record<string, string> } }) => unknown;
  const sbg = () => {
    const door = (method: string) => async (path: string, opts: never) => {
      asked.push({ method, path, opts });
      return answer(path, opts);
    };
    return { request: (fn: (c: unknown) => unknown) => fn({ GET: door('GET'), POST: door('POST') }) } as unknown as SbgClient;
  };
  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
  const show = async (node: preact.JSX.Element) => {
    await act(async () => render(node, host));
    await settle();
  };

  beforeEach(() => {
    asked = [];
    answer = () => ({ data: new Blob(['x'], { type: 'image/png' }), error: null });
    URL.createObjectURL = vi.fn(() => 'blob:here');
    URL.revokeObjectURL = vi.fn();
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    document.body.innerHTML = '';
  });

  it('nothing to say of it: nothing is drawn, and nothing is asked', async () => {
    await show(<LoadContact load={load()} sbg={sbg()} />);
    expect(host.textContent).toBe('');
    expect(asked).toEqual([]);
  });

  it('its photographs: small, each with what it shows and when; one tap opens it large, whole', async () => {
    await show(<LoadContact load={load({ photos: [{ mediaId: 'm1', of: 'loaded', at: AT }, { mediaId: 'm2', of: 'delivered', at: AT }] })} sbg={sbg()} />);
    expect(asked.map((a) => [a.path, a.opts.params?.path, a.opts.params?.query])).toEqual([
      ['/v1/sbg/dispatch/freight/{id}/photos/{mediaId}', { id: 'frt_1', mediaId: 'm1' }, { variant: 'thumb' }],
      ['/v1/sbg/dispatch/freight/{id}/photos/{mediaId}', { id: 'frt_1', mediaId: 'm2' }, { variant: 'thumb' }],
    ]);
    expect(host.textContent).toContain(t('common.load.photo.loaded'));
    expect(host.textContent).toContain(loadMoment(AT));
    expect(host.querySelectorAll('img')).toHaveLength(2);
    asked = [];
    await tap(host.querySelector('.loadpics__one'));
    await settle();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(`FRT-007 · ${t('common.load.photo.loaded')}`);
    expect(asked.map((a) => [a.opts.params?.path?.mediaId, a.opts.params?.query])).toEqual([['m1', {}]]);
  });

  it('a picture that cannot be fetched is said in words, and its tile opens nothing', async () => {
    answer = () => ({ data: null, error: { code: 'NOT_FOUND', status: 404 } });
    await show(<LoadContact load={load({ photos: [{ mediaId: 'm1', of: 'loaded', at: AT }] })} sbg={sbg()} />);
    expect(host.textContent).toContain(t('common.load.photo.gone'));
    expect((host.querySelector('.loadpics__one') as HTMLButtonElement).disabled).toBe(true);
  });

  it('later than it should be: when it was expected, and what its driver said or that they were asked', async () => {
    const said = { when: 'tomorrow' as const, at: AT };
    await show(<LoadContact load={load({ late: { expectedAt: AT, late: true, asked: true } })} sbg={sbg()} />);
    expect(host.textContent).toContain(t('common.load.late.late', { when: loadMoment(AT) }));
    expect(host.textContent).toContain(t('common.load.late.asked'));
    await show(<LoadContact load={load({ late: { expectedAt: AT, late: false, said } })} sbg={sbg()} />);
    expect(host.textContent).toContain(t('common.load.late.expected', { when: loadMoment(AT) }));
    expect(host.textContent).toContain(t('common.load.late.tomorrow', { at: loadMoment(AT) }));
    // The console's own look says the same.
    await show(<LoadContact load={load({ late: { expectedAt: AT, late: true, said } })} sbg={sbg()} look="console" />);
    expect(host.querySelector('.cnote')?.textContent).toContain(t('common.load.late.tomorrow', { at: loadMoment(AT) }));
  });

  it('a message to its driver, where one can be written to: the one chat about the load, opened in one tap', async () => {
    const chat = { conversationId: 'cv_1', subject: 'freight', freightId: 'frt_1', freightCode: 'FRT-007', freightLabel: 'Tools', role: 'poster', counterpartName: 'Okello', lastSeq: 0, unread: 0, createdAt: AT, blocked: false, blockedByMe: false };
    answer = (path) => (path === '/v1/sbg/conversations' ? { data: chat, error: null } : { data: { thread: chat, items: [] }, error: null });
    await show(<LoadContact load={load()} sbg={sbg()} />);
    expect(withText(host, 'button', t('common.load.message.driver'))).toBeUndefined();
    await show(<LoadContact load={load({ canMessage: true })} sbg={sbg()} />);
    // Nothing of a chat is drawn or asked before it is wanted.
    expect(asked).toEqual([]);
    await tap(withText(host, 'button', t('common.load.message.driver')));
    await settle();
    expect(asked[0]).toMatchObject({ method: 'POST', path: '/v1/sbg/conversations', opts: { body: { freightId: 'frt_1' } } });
    const sheet = document.querySelector('[role="dialog"]')?.textContent ?? '';
    expect(sheet).toContain('Okello');
    // What a sender asks, in one tap each; never the driver's own words.
    for (const q of ['where_now', 'when_arrive', 'paid', 'thank_you'] as const) expect(sheet).toContain(t(`common.chat.quick.${q}`));
    expect(sheet).not.toContain(t('common.chat.quick.on_my_way'));
    expect(sheet).toContain(t('common.chat.emptyDriver'));
  });

  it('the chat refused: said in the server’s own words, where it was asked', async () => {
    answer = () => ({ data: null, error: { code: 'INVALID_STATE', status: 409, title: 'No', detail: 'This load is over.', retryable: false } });
    await show(<MessageAboutLoad sbg={sbg()} freightId="frt_1" to="sender" />);
    await tap(withText(host, 'button', t('common.load.message.sender')));
    await settle();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('This load is over.');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
