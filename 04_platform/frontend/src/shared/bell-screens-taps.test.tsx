// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { NotificationsApi } from '../lib/sbg';
import { t } from './i18n';
import type { InboxItem } from './push';
import { tap, withText } from './taps';
import { NotificationBell } from './ui';
import { forgetPushState } from './usePush';

/*
 * 2026-12-25 — "SHOW ON THE SCREEN", TAPPED THROUGH (the owner, of the television connected from the phone: "I like your ideas and
 * you can build them for tv"): offered under a notice only where the party has a screen connected, and only to somebody who may do
 * things in the inbox; one tap puts it up and says for how long; while it is up the same place takes it back off; a refusal is
 * said in the server's words. Showing a notice neither marks it read nor closes the bell.
 */
const ok = <T,>(data: T) => ({ data, error: null, status: 200 });
const notice = (id: string, over: Partial<InboxItem> = {}): InboxItem => ({ id, kind: 'shelf_full', title: `Notice ${id}`, body: 'What it is about.', createdAt: '2026-12-25T09:00:00.000Z', ...over });

function standIn(first: { screens?: number; items?: InboxItem[]; refuse?: string } = {}) {
  const sent: string[] = [];
  const api = {
    vapidPublicKey: () => Promise.resolve(ok({ key: '' })),
    subscribe: () => Promise.resolve(ok({})),
    unsubscribe: () => Promise.resolve(ok({})),
    test: () => Promise.resolve(ok({ sent: 0 })),
    inbox: () => {
      sent.push('inbox');
      const items = first.items ?? [notice('n1'), notice('n2', { readAt: '2026-12-25T09:05:00.000Z' })];
      return Promise.resolve(ok({ items, unread: items.filter((i) => !i.readAt).length, total: items.length, ...(first.screens === undefined ? {} : { screens: first.screens }) }));
    },
    markRead: (id: string) => (sent.push(`read ${id}`), Promise.resolve(ok({ ok: true }))),
    markAllRead: () => Promise.resolve(ok({ ok: true })),
    showOnScreen: (id: string) => {
      sent.push(`show ${id}`);
      if (first.refuse) return Promise.resolve({ data: null, error: { code: 'INVALID_STATE', status: 409, title: '', detail: first.refuse, retryable: false }, status: 409 });
      return Promise.resolve(ok({ minutes: 10, screens: first.screens ?? 0 }));
    },
    takeOffScreen: (id: string) => (sent.push(`off ${id}`), Promise.resolve(ok({ minutes: 0, screens: first.screens ?? 0 }))),
  } as unknown as NotificationsApi;
  return { api, sent };
}

let host: HTMLElement;
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 20))));
const open = async (api: NotificationsApi, shared?: { canMark: boolean }) => {
  await act(async () => render(<NotificationBell api={api} shared={shared} />, host));
  await settle();
  await tap(host.querySelector('.nbell button'));
  await settle();
};
const rows = () => [...document.body.querySelectorAll('.nrow')];
const actOf = (row: Element, words: string) => withText(row, '.nitem__act', words);
const saidOf = (row: Element) => row.querySelector('.nitem__said');

beforeEach(() => {
  forgetPushState();
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
});

describe('a notice shown on the party’s screens, from the bell', () => {
  it('no screen connected: nothing is offered — and none where the server says nothing of screens', async () => {
    await open(standIn({ screens: 0 }).api);
    expect(rows()).toHaveLength(2);
    expect(document.body.textContent).not.toContain(t('notify.showOnScreen'));
    await act(async () => render(null, host));
    document.body.innerHTML = '';
    host = document.createElement('div');
    document.body.appendChild(host);
    await open(standIn().api);
    expect(rows()).toHaveLength(2);
    expect(document.body.textContent).not.toContain(t('notify.showOnScreen'));
  });

  it('a screen connected: offered under each notice, read or not, with a sign before its words', async () => {
    await open(standIn({ screens: 1 }).api);
    for (const row of rows()) {
      const link = actOf(row, t('notify.showOnScreen'));
      expect(link).toBeDefined();
      expect(link?.querySelectorAll('svg')).toHaveLength(1);
    }
    // Said whose notice it shows, for somebody who hears the page.
    expect(actOf(rows()[0], t('notify.showOnScreen'))?.getAttribute('aria-label')).toBe(`${t('notify.showOnScreen')}: Notice n1`);
    // An unread one keeps "Mark as read" beside it; a read one has this alone.
    expect(actOf(rows()[0], t('notify.markRead'))).toBeDefined();
    expect(actOf(rows()[1], t('notify.markRead'))).toBeUndefined();
  });

  it('one tap puts it up and says for how long; it is not marked read and the bell stays open; then the same place takes it back', async () => {
    const s = standIn({ screens: 2 });
    await open(s.api);
    await tap(actOf(rows()[0], t('notify.showOnScreen')));
    await settle();
    expect(s.sent.filter((x) => x.startsWith('show') || x.startsWith('read') || x.startsWith('off'))).toEqual(['show n1']);
    expect(saidOf(rows()[0])?.textContent).toBe(t('notify.shownOnScreen', { minutes: 10 }));
    expect(saidOf(rows()[0])?.getAttribute('role')).toBe('status');
    expect(saidOf(rows()[0])?.querySelectorAll('svg')).toHaveLength(1);
    expect(saidOf(rows()[1])).toBeNull();
    expect(rows()[0].className).toContain('nrow--unread');
    // While it is up: the way back, in the place of the way up — on that notice only.
    expect(actOf(rows()[0], t('notify.showOnScreen'))).toBeUndefined();
    expect(actOf(rows()[0], t('notify.takeOffScreen'))).toBeDefined();
    expect(actOf(rows()[1], t('notify.showOnScreen'))).toBeDefined();
    await tap(actOf(rows()[0], t('notify.takeOffScreen')));
    await settle();
    expect(s.sent.filter((x) => x.startsWith('show') || x.startsWith('off'))).toEqual(['show n1', 'off n1']);
    expect(saidOf(rows()[0])?.textContent).toBe(t('notify.offScreen'));
    expect(actOf(rows()[0], t('notify.showOnScreen'))).toBeDefined();
    expect(actOf(rows()[0], t('notify.takeOffScreen'))).toBeUndefined();
  });

  it('refused: said in the server’s words with a sign of its own, and it can be tried again', async () => {
    const s = standIn({ screens: 1, refuse: 'No screen is connected yet. Connect one first.' });
    await open(s.api);
    await tap(actOf(rows()[1], t('notify.showOnScreen')));
    await settle();
    expect(saidOf(rows()[1])?.textContent).toBe('No screen is connected yet. Connect one first.');
    expect(saidOf(rows()[1])?.className).toContain('nitem__said--no');
    expect(saidOf(rows()[1])?.querySelectorAll('svg')).toHaveLength(1);
    expect(actOf(rows()[1], t('notify.showOnScreen'))).toBeDefined();
    expect(actOf(rows()[1], t('notify.takeOffScreen'))).toBeUndefined();
  });

  it('somebody who only reads a shared inbox is offered nothing, screens or not', async () => {
    const s = standIn({ screens: 3 });
    await open(s.api, { canMark: false });
    expect(rows()).toHaveLength(2);
    expect(document.body.textContent).not.toContain(t('notify.showOnScreen'));
    // …and whoever may do things in it is.
    await act(async () => render(null, host));
    document.body.innerHTML = '';
    host = document.createElement('div');
    document.body.appendChild(host);
    await open(standIn({ screens: 3 }).api, { canMark: true });
    expect(actOf(rows()[0], t('notify.showOnScreen'))).toBeDefined();
  });
});
