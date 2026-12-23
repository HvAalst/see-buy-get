// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { ConversationsApi } from '../../lib/sbg';
import { t } from '../i18n';
import { tap, withText } from '../taps';
import type { ChatMessage, ChatThread } from './logic';
import { hiddenBelow } from './newest';

vi.mock('../ui/CameraCapture', () => ({ CameraCapture: () => null, canCaptureLive: () => true }));
const { ConversationSheet } = await import('./Conversations');

/*
 * 2026-12-23 — A CHAT THAT GETS LONG (the owner: "Is it possible to make the title and details sticky, but make the warning foldable for in
 * case the text messages get extended"). What stays, what folds, and where the sheet stands when it opens and while messages arrive.
 */
const AT = '2026-12-22T09:00:00.000Z';
const thread = (over: Partial<ChatThread> = {}): ChatThread => ({ conversationId: 'cv_1', subject: 'freight', freightId: 'frt_1', freightCode: 'FRT-007', freightLabel: 'Tools', role: 'poster', counterpartName: 'Okello', settlesOffPlatform: true, canFilePhotos: true, lastSeq: 0, unread: 0, createdAt: AT, blocked: false, blockedByMe: false, ...over });
const said = (seq: number, mine = false): ChatMessage => ({ seq, from: mine ? 'poster' : 'asker', mine, kind: 'text', body: `Message ${seq}`, at: AT }) as ChatMessage;
const upTo = (n: number) => Array.from({ length: n }, (_, i) => said(i + 1));

/** The sheet as it lies on a phone: from 100 to 700, its head down to 240, a message 60 high, where it is written 200 high. */
const screen = { bottom: 700, foot: 200 };
const panelOf = () => document.querySelector('.sheet') as HTMLElement;
function boxOf(el: Element): { top: number; bottom: number } {
  const top = 250 - (panelOf()?.scrollTop ?? 0);
  const log = { top, bottom: top + 60 * (document.querySelector('[role="log"]')?.children.length ?? 0) };
  if (el.classList.contains('sheet')) return { top: 100, bottom: screen.bottom };
  if (el.classList.contains('sheet__head')) return { top: 100, bottom: 240 };
  if (el.getAttribute('role') === 'log') return log;
  if (el.classList.contains('chatfoot')) {
    const stands = el.classList.contains('chatfoot--free') ? log.bottom + 16 : Math.min(log.bottom + 16, screen.bottom - screen.foot);
    return { top: stands, bottom: stands + screen.foot };
  }
  return { top: 0, bottom: 0 };
}

describe('how far down the newest message is', () => {
  const panel = { top: 100, bottom: 700 };
  it('nothing where all of it fits, and where it already lies over the field', () => {
    expect(hiddenBelow({ top: 250, bottom: 310 }, { top: 326, bottom: 526 }, panel, 240)).toBe(0);
    expect(hiddenBelow({ top: -900, bottom: 484 }, { top: 500, bottom: 700 }, panel, 240)).toBe(0);
  });
  it('what lies behind the field, and what lies below the sheet', () => {
    expect(hiddenBelow({ top: 250, bottom: 900 }, { top: 500, bottom: 700 }, panel, 240)).toBe(408);
  });
  it('a foot that is not stuck is brought into sight; one taller than the sheet from its top', () => {
    expect(hiddenBelow({ top: 100, bottom: 600 }, { top: 616, bottom: 816 }, panel, 240)).toBe(116);
    expect(hiddenBelow({ top: 100, bottom: 600 }, { top: 616, bottom: 1616 }, panel, 240)).toBe(376);
  });
});

/* What only the stylesheet decides: a browser is not at hand here, so the rules are read. */
describe('what stays in sight while the messages pass', () => {
  const css = readFileSync(join('src', 'shared', 'ui', 'ui.css'), 'utf8').replace(/\r\n/g, '\n');
  const rule = (selector: string) => {
    const at = css.indexOf(`\n${selector} {`);
    expect(at, selector).toBeGreaterThan(-1);
    return css.slice(at, css.indexOf('}', at));
  };
  it('the title at the top and the field at the foot, each over the sheet’s own edge so that nothing is seen beside it', () => {
    expect(rule('.sheet')).toContain('padding: 10px calc(20px + var(--sa-l)) calc(20px + var(--sa-b)) calc(20px + var(--sa-r));');
    expect(rule('.sheet__head')).toMatch(/position: sticky;\n {2}top: -10px;/);
    expect(rule('.chatfoot')).toMatch(/position: sticky;\n {2}bottom: calc\(-20px - var\(--sa-b\)\);/);
    for (const part of ['.sheet__head', '.chatfoot']) expect(rule(part)).toContain('background: var(--bg);');
  });
  it('a photo being filed stands after the messages, and a phone on its side keeps nothing', () => {
    expect(rule('.chatfoot--free')).toContain('position: relative;');
    expect(css).toMatch(/@media \(max-height: 480px\) \{\n {2}\.sheet__head,\n {2}\.chatfoot \{\n {4}position: relative;/);
  });
  it('while somebody types, who can read it and the ready messages make room', () => {
    expect(css).toMatch(/\.sheet\[data-typing\] \.chathead__who,\n\.sheet\[data-typing\] \.chatbox__pills \{\n {2}display: none;/);
  });
});

describe('a long chat', () => {
  let host: HTMLElement;
  let items: ChatMessage[];
  let sizes: (() => void)[];
  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
  const sheet = () => document.querySelector('[role="dialog"]') as HTMLElement;
  const fold = () => sheet().querySelector('.chathead__fold') as HTMLButtonElement;
  const more = () => sheet().querySelector('.chathead__more') as HTMLElement;
  const down = () => sheet().querySelector('.chatfoot__newest');
  const hidden = () => hiddenBelow(boxOf(sheet().querySelector('[role="log"]')!), boxOf(sheet().querySelector('.chatfoot')!), boxOf(sheet()), 240);
  const show = async (one: ChatThread, over: Record<string, unknown> = {}) => {
    const api = {
      messages: vi.fn(async (_id: string, after: number) => ({ data: { thread: { ...one, lastSeq: items.length }, items: items.filter((m) => m.seq > (after ?? 0)) }, error: null })),
      read: vi.fn(async () => ({ data: {}, error: null })),
      send: vi.fn(async () => {
        items = [...items, said(items.length + 1, true)];
        return { data: {}, error: null };
      }),
      share: vi.fn(async () => ({ data: {}, error: null })),
    };
    const onClose = vi.fn();
    await act(async () => render(<ConversationSheet api={api as unknown as ConversationsApi} thread={one} onClose={onClose} {...over} />, host));
    await settle();
    return { api, onClose };
  };
  const scrollTo = (top: number) =>
    act(async () => {
      sheet().scrollTop = top;
      sheet().dispatchEvent(new Event('scroll'));
    });
  /** The next look for new messages. */
  const later = async () => {
    await act(async () => void vi.advanceTimersByTime(8000));
    vi.useRealTimers();
    await settle();
  };

  beforeEach(() => {
    items = [];
    sizes = [];
    screen.bottom = 700;
    screen.foot = 200;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return boxOf(this) as DOMRect;
    });
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(told: () => void) {
          sizes.push(told);
        }
        observe() {}
        disconnect() {}
      },
    );
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    vi.useRealTimers();
    await act(async () => render(null, host));
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('the title, what it is about and with whom are in the part that stays, and nothing else of the chat is', async () => {
    items = upTo(3);
    await show(thread({ lastSeq: 3 }));
    const head = sheet().querySelector('.sheet__head')!;
    expect(head.querySelector('.sheet__title')?.textContent).toBe(t('common.chat.title', { code: 'FRT-007' }));
    expect(head.querySelector('.chathead__about')?.textContent).toBe(`Tools · ${t('common.chat.withWho', { who: 'Okello' })}`);
    expect(head.querySelector('[role="log"], .chatfoot')).toBeNull();
    expect(sheet().querySelectorAll('.sheet__title')).toHaveLength(1);
  });

  it('who can read it is one line once something is written; a tap opens it and folds it again', async () => {
    items = upTo(3);
    await show(thread({ lastSeq: 3 }));
    expect(fold().textContent).toBe(t('common.chat.privacyTitle'));
    expect([fold().getAttribute('aria-expanded'), more().hidden]).toEqual(['false', true]);
    await tap(fold());
    expect([fold().getAttribute('aria-expanded'), more().hidden]).toEqual(['true', false]);
    expect(more().textContent).toContain(t('common.chat.privacy'));
    await tap(fold());
    expect(more().hidden).toBe(true);
  });

  it('it stands open while nothing has been written, and folds by itself with the first message', async () => {
    await show(thread());
    expect(more().hidden).toBe(false);
    await tap(withText(sheet(), '.chip__label', t('common.chat.quick.where_now')));
    await settle();
    expect(sheet().querySelectorAll('[role="log"] > div')).toHaveLength(1);
    expect(more().hidden).toBe(true);
  });

  it('a chat with messages is folded from the first moment, before they have come', async () => {
    items = upTo(3);
    let come: () => void = () => undefined;
    const api = { messages: vi.fn(() => new Promise((r) => (come = () => r({ data: { thread: thread({ lastSeq: 3 }), items }, error: null })))), read: vi.fn() };
    await act(async () => render(<ConversationSheet api={api as unknown as ConversationsApi} thread={thread({ lastSeq: 3 })} onClose={() => undefined} />, host));
    expect(more().hidden).toBe(true);
    await act(async () => come());
  });

  it('once the driver lets their manager read along, the line says so to both sides: it never promises what is not so', async () => {
    items = upTo(2);
    await show(thread({ lastSeq: 2, sharedWithManager: true }));
    expect(fold().textContent).toBe(t('common.chat.privacyShared'));
    // The sender is told; who may read is the driver's to choose.
    expect(sheet().querySelector('input[type="checkbox"]')).toBeNull();
  });

  it('the driver chooses who may read in the same place', async () => {
    items = upTo(2);
    const { api } = await show(thread({ role: 'asker', shareable: true, lastSeq: 2 }));
    const box = more().querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(box.checked).toBe(false);
    await tap(fold());
    await act(async () => box.click());
    expect(api.share).toHaveBeenCalledWith('cv_1', true);
  });

  it('a manager reading along is told what it is, not whom it is with, and has nowhere to write', async () => {
    items = upTo(2);
    await show(thread({ role: 'manager' as ChatThread['role'], lastSeq: 2, sharedWithManager: true }), { readOnly: true });
    expect(sheet().querySelector('.chathead__about')?.textContent).toBe('Tools');
    expect(fold().textContent).toBe(t('common.chat.share.readOnlyTitle'));
    expect(more().textContent).toBe(t('common.chat.share.readOnly'));
    expect(sheet().querySelector('.chatbox')).toBeNull();
  });

  it('a message runs the way its own words run: an English one on an Arabic screen keeps its full stop at its end', async () => {
    items = upTo(2);
    await show(thread({ lastSeq: 2 }));
    expect([...sheet().querySelectorAll('[role="log"] [dir="auto"]')].map((m) => m.textContent)).toEqual(['Message 1', 'Message 2']);
  });

  it('opens at the newest message', async () => {
    items = upTo(30);
    await show(thread({ lastSeq: 30 }));
    expect(sheet().scrollTop).toBeGreaterThan(1000);
    expect(hidden()).toBe(0);
    expect(down()).toBeNull();
  });

  it('stays there when the keyboard takes half of the sheet, and when the field grows', async () => {
    items = upTo(30);
    await show(thread({ lastSeq: 30 }));
    screen.bottom = 450;
    expect(hidden()).toBeGreaterThan(0);
    await act(async () => sizes.forEach((told) => told()));
    expect(hidden()).toBe(0);
    screen.foot = 280;
    await act(async () => sizes.forEach((told) => told()));
    expect(hidden()).toBe(0);
  });

  it('somebody reading back is left there: what arrives is counted, and one tap goes down to it', async () => {
    items = upTo(30);
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    await show(thread({ lastSeq: 30 }));
    await scrollTo(300);
    expect(down()?.getAttribute('aria-label')).toBe(t('common.chat.toNewest'));
    items = upTo(32);
    await later();
    await act(async () => sizes.forEach((told) => told()));
    expect(sheet().scrollTop).toBe(300);
    expect(down()?.textContent).toBe('2');
    await tap(down());
    expect(hidden()).toBe(0);
    expect(down()).toBeNull();
  });

  it('at the end, what arrives is shown; and a hair of scrolling is not reading back', async () => {
    items = upTo(30);
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    await show(thread({ lastSeq: 30 }));
    await scrollTo(sheet().scrollTop - 40);
    expect(down()).toBeNull();
    items = upTo(31);
    await later();
    expect(hidden()).toBe(0);
  });

  it('your own message always takes you to it', async () => {
    items = upTo(30);
    await show(thread({ lastSeq: 30 }));
    await scrollTo(300);
    await tap(withText(sheet(), '.chip__label', t('common.chat.quick.where_now')));
    await settle();
    expect(hidden()).toBe(0);
    expect(down()).toBeNull();
  });

  it('another chat opens at its own end, not where the last one was left', async () => {
    items = upTo(30);
    await show(thread({ lastSeq: 30 }));
    await scrollTo(0);
    await tap(fold());
    items = upTo(20);
    await show(thread({ conversationId: 'cv_2', lastSeq: 20 }));
    expect(hidden()).toBe(0);
    expect(down()).toBeNull();
    expect(more().hidden).toBe(true);
  });

  it('how they settle is brought into sight when its pill is tapped, and Cancel puts it away', async () => {
    items = upTo(30);
    const seen: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      seen.push(this.className);
    };
    await show(thread({ lastSeq: 30 }));
    await tap(withText(sheet(), '.chip__label', t('common.chat.deal.settleTitle')));
    expect(seen).toEqual(['chatdeal']);
    await tap(withText(sheet().querySelector('.chatdeal')!, 'button', t('common.cancel')));
    expect(sheet().querySelector('.chatdeal')).toBeNull();
  });

  it('pulled down by what stays at the top, it closes, however far the chat is scrolled; by a message, it does not', async () => {
    items = upTo(30);
    const { onClose } = await show(thread({ lastSeq: 30 }));
    const pull = (from: Element) =>
      act(async () => {
        const at = (type: string, y: number, on: Element) => on.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, isPrimary: true, pointerType: 'touch', clientX: 50, clientY: y }));
        at('pointerdown', 400, from);
        at('pointermove', 420, from);
        at('pointermove', 690, from);
        at('pointerup', 690, from);
        await new Promise((r) => setTimeout(r, 200));
      });
    await pull(sheet().querySelector('[role="log"]')!);
    expect(onClose).not.toHaveBeenCalled();
    await pull(sheet().querySelector('.chathead__about')!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
