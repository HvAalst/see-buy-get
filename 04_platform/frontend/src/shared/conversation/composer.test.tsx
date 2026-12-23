// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { ConversationsApi } from '../../lib/sbg';
import { t } from '../i18n';
import { tap, withText } from '../taps';
import type { ChatThread } from './logic';

vi.mock('../ui/CameraCapture', () => ({ CameraCapture: ({ open }: { open: boolean }) => (open ? <p>camera open</p> : null), canCaptureLive: () => true }));
const { ConversationSheet } = await import('./Conversations');

/*
 * 2026-12-23 — WHERE A MESSAGE IS WRITTEN (the owner, of the Send app's chat: "Put all the pills under the send button and make it a left to
 * right scroll … Take a photo and Choose from the gallery should follow common practice. Voice message button is not working").
 */
const AT = '2026-12-22T09:00:00.000Z';
const thread = (over: Partial<ChatThread> = {}): ChatThread => ({ conversationId: 'cv_1', subject: 'freight', freightId: 'frt_1', freightCode: 'FRT-007', freightLabel: 'Tools', role: 'poster', counterpartName: 'Okello', settlesOffPlatform: true, canFilePhotos: true, lastSeq: 0, unread: 0, createdAt: AT, blocked: false, blockedByMe: false, ...over });

describe('the composer of a chat', () => {
  let host: HTMLElement;
  const settle = (ms = 0) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
  const sheet = () => document.querySelector('[role="dialog"]') as HTMLElement;
  const named = (label: string) => sheet().querySelector(`button[aria-label="${label}"]`);
  const show = async (one = thread(), over: Record<string, unknown> = {}) => {
    const api = {
      messages: vi.fn(async () => ({ data: { thread: one, items: [] }, error: null })),
      read: vi.fn(async () => ({ data: {}, error: null })),
      send: vi.fn(async () => ({ data: {}, error: null })),
      sendVoice: vi.fn(async () => ({ data: {}, error: null })),
      ...over,
    };
    await act(async () => render(<ConversationSheet api={api as unknown as ConversationsApi} thread={one} onClose={() => undefined} />, host));
    await settle();
    return api;
  };
  /** A phone that records: every recorder made, and the answer to being asked for the microphone. */
  const phone = (mic: () => Promise<unknown>) => {
    class Recorder {
      static isTypeSupported = () => true;
      state = 'inactive';
      mimeType = 'audio/webm';
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob(['sound'], { type: 'audio/webm' }) });
        this.onstop?.();
      }
    }
    vi.stubGlobal('MediaRecorder', Recorder);
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: mic } });
  };

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:here');
    URL.revokeObjectURL = vi.fn();
    phone(async () => ({ getTracks: () => [{ stop: vi.fn() }] }));
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('is the field, then the camera, the gallery, the microphone and Send in one row, then every pill on one line', async () => {
    await show();
    const box = sheet().querySelector('.chatbox')!;
    expect([...box.children].map((c) => c.className.split(' ')[0]).filter((c) => c !== 'sr-only')).toEqual(['input', 'chatbox__acts', 'chatbox__pills']);
    const row = box.querySelector('.chatbox__acts')!;
    expect([...row.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual([t('common.chat.photo.take'), t('common.chat.photo.gallery'), t('common.chat.voice.record'), t('common.chat.send')]);
    // Each a sign of its own: the camera's is not the gallery's.
    const signs = [...row.querySelectorAll('.chatbox__ic svg')].map((s) => s.innerHTML);
    expect(new Set(signs).size).toBe(3);
    // Every pill there is, how they settle included, and none anywhere else.
    const pills = [...box.querySelectorAll('.chatbox__pills .chip')].map((c) => c.textContent);
    expect(pills).toEqual([...(['where_now', 'when_arrive', 'paid', 'thank_you'] as const).map((q) => t(`common.chat.quick.${q}`)), t('common.chat.deal.settleTitle')]);
    expect(sheet().querySelectorAll('.chip')).toHaveLength(pills.length);
  });

  it('opened, it does not put the cursor in the field: the keyboard would cover the messages', async () => {
    await show();
    expect(sheet().contains(document.activeElement)).toBe(true);
    expect(document.activeElement?.tagName).toBe('BUTTON');
  });

  it('a pill is sent in one tap, and once: a second tap while it goes sends nothing', async () => {
    let go: (v: unknown) => void = () => undefined;
    const api = await show(thread(), { send: vi.fn(() => new Promise((r) => (go = r))) });
    await tap(withText(sheet(), '.chip__label', t('common.chat.quick.where_now')));
    await tap(withText(sheet(), '.chip__label', t('common.chat.quick.where_now')));
    expect(api.send).toHaveBeenCalledTimes(1);
    expect(api.send).toHaveBeenCalledWith('cv_1', expect.objectContaining({ quick: 'where_now' }));
    await act(async () => go({ data: {}, error: null }));
  });

  it('nobody who may not file a photo is offered the camera or the gallery', async () => {
    await show(thread({ canFilePhotos: false }));
    expect(named(t('common.chat.photo.take'))).toBeNull();
    expect(named(t('common.chat.photo.gallery'))).toBeNull();
    expect(named(t('common.chat.voice.record'))).not.toBeNull();
  });

  it('a voice message: recorded, listened to, and only then sent; what was typed is still there', async () => {
    const api = await show();
    const field = sheet().querySelector('textarea')!;
    await act(async () => {
      field.value = 'At the gate';
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await tap(named(t('common.chat.voice.record')));
    expect(sheet().querySelector('textarea')).toBeNull();
    await tap(withText(sheet(), 'button', t('common.chat.voice.stopListen')));
    expect(sheet().querySelector('audio')?.getAttribute('src')).toBe('blob:here');
    expect(api.sendVoice).not.toHaveBeenCalled();
    await tap(withText(sheet(), 'button', t('common.chat.voice.send')));
    await settle(30);
    expect(api.sendVoice).toHaveBeenCalledWith('cv_1', expect.objectContaining({ durationSec: 1, dataUrl: expect.stringMatching(/^data:audio\/webm/) }));
    expect(sheet().querySelector('textarea')?.value).toBe('At the gate');
  });

  it('the microphone refused: said over the field, where the tap was', async () => {
    phone(async () => Promise.reject(new Error('NotAllowedError')));
    await show();
    await tap(named(t('common.chat.voice.record')));
    const said = sheet().querySelector('[role="alert"]')!;
    expect(said.textContent).toContain(t('common.chat.voice.noMic'));
    expect(said.compareDocumentPosition(sheet().querySelector('.chatbox')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(said.compareDocumentPosition(sheet().querySelector('[role="log"]')!) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  });
});
