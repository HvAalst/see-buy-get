// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import type { ChatThread } from '../../shared/conversation/logic';
import { MessagesScreen } from './screens/MessagesScreen';
import { useUnreadChats } from '../../shared/conversation/useUnreadChats';
import type { SendActions } from './useSendApp';

/*
 * 2026-12-22 — THE SEND APP'S MESSAGES (the owner: "There is space for messages in the Send App, besides it would be good to ask
 * questions when it is marked lost"). Every chat with a shop in one tab, and a parcel marked lost can still be asked about.
 */
const src = (rel: string) => readFileSync(resolve(__dirname, rel), 'utf8').replace(/\r\n/g, '\n');
const thread = (over: Partial<ChatThread> = {}): ChatThread => ({
  conversationId: 'cv_1',
  subject: 'parcel',
  parcelId: 'p1',
  freightCode: 'SBG-7Q2',
  freightLabel: 'A parcel at Mama Njeri’s shop',
  role: 'asker',
  counterpartName: 'Mama Njeri’s shop',
  lastSeq: 2,
  unread: 1,
  lastMessage: { seq: 2, mine: false, kind: 'text', body: 'We are open until six', at: '2026-12-22T08:00:00Z' },
  createdAt: '2026-12-22T07:00:00Z',
  blocked: false,
  blockedByMe: false,
  ...over,
});

describe('the Send app’s messages', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(() => {
    render(null, host);
    host.remove();
  });

  async function show(threads: ChatThread[]) {
    const go = vi.fn();
    const chatApi = { mine: vi.fn(async () => ({ data: threads })) } as unknown as SendActions['chatApi'];
    await act(async () => {
      render(<MessagesScreen actions={{ chatApi, go }} />, host);
    });
    await act(async () => undefined);
    return { go };
  }

  it('lists every chat with the shop, what it is about and what was said last', async () => {
    await show([thread()]);
    const text = host.textContent ?? '';
    expect(text).toContain(t('send.messages.title'));
    expect(text).toContain('SBG-7Q2 · Mama Njeri’s shop');
    expect(text).toContain('We are open until six');
    expect(text).toContain(t('common.chat.unread', { n: 1 }));
  });

  it('with none yet, says where a chat is started, and takes them there in one tap', async () => {
    const { go } = await show([]);
    expect(host.textContent).toContain(t('send.messages.none'));
    await tap(withText(host, 'button', t('send.messages.toParcels')));
    expect(go).toHaveBeenCalledWith('parcels');
  });

  it('is a tab of its own, behind the sign-in like My parcels', () => {
    const app = src('./app.tsx');
    expect(app).toMatch(/const TABS: readonly Screen\[\] = \[[^\]]*'messages'/);
    expect(app).toMatch(/\{ key: 'messages', label: [^\n]*t\('send\.nav\.messages'\), icon: 'chat'/);
    expect(app).toMatch(/state\.screen === 'parcels' \|\| state\.screen === 'messages'[^\n]*\{\n\s+if \(state\.restoring\)/);
  });

  it('a parcel marked lost can still be asked about; a voided or returned one cannot', () => {
    const parcels = src('./screens/MyParcelsScreen.tsx');
    const rule = /const canMessageShop = ([^\n]+);/.exec(parcels)?.[1] ?? '';
    expect(rule).toContain("['Voided', 'Returned']");
    expect(rule).not.toContain('Lost');
    expect(parcels).toContain("t(lost ? 'send.parcels.messageShopLost' : 'send.parcels.messageShopSub')");
  });
});

describe('the count on the Messages tab', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(() => {
    render(null, host);
    host.remove();
  });

  it('adds up what is unread in every chat, reads again when asked, and shows on the tab', async () => {
    let threads = [thread({ unread: 2 }), thread({ conversationId: 'cv_2', unread: 1 })];
    const mine = vi.fn(async () => ({ data: threads }));
    const api = { mine } as unknown as NonNullable<SendActions['chatApi']>;
    let again: () => void = () => undefined;
    function Count() {
      const c = useUnreadChats(api);
      again = c.again;
      return <span data-count>{c.unread}</span>;
    }
    await act(async () => {
      render(<Count />, host);
    });
    await act(async () => undefined);
    expect(host.textContent).toBe('3');
    threads = [thread({ unread: 0 })];
    await act(async () => {
      again();
    });
    await act(async () => undefined);
    expect(host.textContent).toBe('0');
    expect(src('./app.tsx')).toContain("badge: chats.unread || undefined");
    expect(t('send.nav.messagesUnread', { n: 3 })).toBe('Messages, 3 unread');
  });

  it('asks nothing while signed out', async () => {
    function Count() {
      return <span>{useUnreadChats(null).unread}</span>;
    }
    await act(async () => {
      render(<Count />, host);
    });
    expect(host.textContent).toBe('0');
  });
});
