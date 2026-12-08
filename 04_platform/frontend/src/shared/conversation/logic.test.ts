import { describe, expect, it } from 'vitest';
import { canAgree, canDecide, canPropose, canShare, composeBlocker, formatDuration, isMessageIn, lastSeqOf, mergeMessages, parseAmount, pickAudioMime, threadsFor, toggleSeq, totalUnread, waitingIn, wasQueued, type ChatMessage, type ChatThread } from './logic';
import { t } from '../i18n';
import type { OutboxItem } from '../outbox';
import { whyStuck } from '../outboxWhy';

const msg = (seq: number, over: Partial<ChatMessage> = {}): ChatMessage => ({ seq, mine: false, kind: 'text', body: `m${seq}`, at: '2026-09-13T08:00:00Z', ...over });
const thread = (over: Partial<ChatThread> = {}): ChatThread => ({
  conversationId: 'cv_1',
  freightId: 'fr_1',
  freightCode: 'FR-001',
  freightLabel: 'Maize · Nakuru → Nairobi',
  role: 'asker',
  lastSeq: 0,
  unread: 0,
  createdAt: '2026-09-13T08:00:00Z',
  blocked: false,
  blockedByMe: false,
  ...over,
});

describe('CV1 — a conversation, client side', () => {
  it('merges a catch-up and a send once each, in the server’s order, however they interleave', () => {
    const merged = mergeMessages([msg(1), msg(3, { mine: true })], [msg(2), msg(3, { mine: true }), msg(4)]);
    expect(merged.map((m) => m.seq)).toEqual([1, 2, 3, 4]);
    expect(lastSeqOf(merged)).toBe(4);
    expect(lastSeqOf([])).toBe(0);
  });

  it('says why nothing can be sent — closed by me, closed by them, or too long', () => {
    expect(composeBlocker('hi', thread({ blocked: true, blockedByMe: true }))).toBe('common.chat.blockedByMe');
    expect(composeBlocker('hi', thread({ blocked: true }))).toBe('common.chat.blocked');
    expect(composeBlocker('x'.repeat(1001), thread())).toBe('common.chat.tooLong');
    expect(composeBlocker('hi', thread())).toBeNull();
  });

  it('CV2 — lets only the poster answer an OPEN offer, and only the other side agree to a settlement, once', () => {
    const offer = msg(1, { kind: 'proposal', proposal: { proposalId: 'prp_1', price: 4500, status: 'open' } });
    expect(canDecide(thread({ role: 'poster' }), offer)).toBe(true);
    expect(canDecide(thread({ role: 'asker' }), offer)).toBe(false);
    expect(canDecide(thread({ role: 'poster' }), { ...offer, proposal: { ...offer.proposal!, status: 'accepted' } })).toBe(false);
    expect(canDecide(thread({ role: 'poster', blocked: true }), offer)).toBe(false);

    const card = msg(2, { kind: 'settlement', settlement: { amount: 4500, method: 'cash', when: 'on_delivery', agreed: false } });
    expect(canAgree(thread(), card)).toBe(true);
    expect(canAgree(thread(), { ...card, mine: true })).toBe(false);
    expect(canAgree(thread(), { ...card, settlement: { ...card.settlement!, agreed: true } })).toBe(false);
  });

  it('CV2 — offers a price only to the driver who asked, on a negotiated load', () => {
    expect(canPropose(thread({ role: 'asker', negotiable: true }))).toBe(true);
    expect(canPropose(thread({ role: 'poster', negotiable: true }))).toBe(false);
    expect(canPropose(thread({ role: 'asker', negotiable: false }))).toBe(false);
  });

  it('CV2 — reads a typed amount, including a comma, and refuses nothing or less', () => {
    expect(parseAmount('4500')).toBe(4500);
    expect(parseAmount('12,5')).toBe(12.5);
    expect(parseAmount('0')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
  });

  it('CV3 — builds a report selection in the thread’s order, and offers sharing only to a driver with a manager', () => {
    expect(toggleSeq([], 3)).toEqual([3]);
    expect(toggleSeq([3], 1)).toEqual([1, 3]);
    expect(toggleSeq([1, 3], 3)).toEqual([1]);
    expect(canShare(thread({ role: 'asker', shareable: true }))).toBe(true);
    expect(canShare(thread({ role: 'asker', shareable: false }))).toBe(false);
    expect(canShare(thread({ role: 'poster', shareable: true }))).toBe(false);
    expect(canShare(thread({ role: 'manager', shareable: true }))).toBe(false);
  });

  it('CV4 — records in the most compact format the browser supports, and reads a duration like a clock', () => {
    expect(pickAudioMime((t) => t === 'audio/webm' || t === 'audio/mp4')).toBe('audio/webm');
    expect(pickAudioMime((t) => t === 'audio/mp4')).toBe('audio/mp4'); // iOS Safari
    expect(pickAudioMime(() => false)).toBeNull();
    expect(
      pickAudioMime(() => {
        throw new Error('no');
      }),
    ).toBeNull();
    expect(formatDuration(7)).toBe('0:07');
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(-3)).toBe('0:00');
  });

  it('shows the messages of THIS thread still waiting on the phone for a signal — and a refused one with the server’s words', () => {
    const item = (over: Partial<OutboxItem>): OutboxItem => ({ id: 'ob_1', key: 'k', method: 'POST', path: '/v1/sbg/conversations/cv_1/messages', label: 'Message written', at: '2026-11-01T10:02:05Z', attempts: 0, state: 'pending', ...over });
    const items = [
      item({ id: 'ob_1', body: { quick: 'on_my_way', writtenAt: '2026-11-01T10:02:00Z' } }),
      item({ id: 'ob_2', path: '/v1/sbg/conversations/cv_2/messages', body: { body: 'another thread' } }),
      item({ id: 'ob_3', path: '/v1/sbg/parcels/PUD-1/shelve', body: {} }),
      item({ id: 'ob_4', body: { body: 'Gate is closed, round the back' }, state: 'blocked', refusal: { status: 403, code: 'FORBIDDEN', detail: 'This conversation is closed' } }),
      item({ id: 'ob_5', body: { body: '   ' } }),
      item({ id: 'ob_6', body: { body: 'no time on it' } }),
    ];
    const waiting = waitingIn(items, 'cv_1');
    expect(waiting).toEqual([
      { id: 'ob_1', quick: 'on_my_way', writtenAt: '2026-11-01T10:02:00Z' },
      { id: 'ob_4', body: 'Gate is closed, round the back', writtenAt: '2026-11-01T10:02:05Z', refused: { refusal: { status: 403, code: 'FORBIDDEN', detail: 'This conversation is closed' } } },
      { id: 'ob_6', body: 'no time on it', writtenAt: '2026-11-01T10:02:05Z' },
    ]);
    // Said where it is shown: the server's own sentence…
    expect(whyStuck(waiting[1].refused!)).toBe('This conversation is closed');
    // …the code's line in the reader's language where it wrote none — never "Refused" in English (2026-12-08)…
    const bare = waitingIn([item({ id: 'ob_7', body: { body: 'hello' }, state: 'blocked', refusal: { status: 409 } })], 'cv_1');
    expect(bare[0].refused).toEqual({ refusal: { status: 409 } });
    expect(whyStuck(bare[0].refused!)).toBe(t('error.conflict'));
    expect(whyStuck(bare[0].refused!)).not.toBe('Refused');
    // …a sentence an older version of the app kept, as it was kept; and nothing kept at all, the queue's own line.
    const older = waitingIn([item({ id: 'ob_8', body: { body: 'hello' }, state: 'blocked', error: 'This conversation is closed' })], 'cv_1');
    expect(older[0].refused).toEqual({ error: 'This conversation is closed' });
    expect(whyStuck(older[0].refused!)).toBe('This conversation is closed');
    const none = waitingIn([item({ id: 'ob_9', body: { body: 'hello' }, state: 'blocked' })], 'cv_1');
    expect(none[0].refused).toEqual({});
    expect(whyStuck(none[0].refused!)).toBe(t('common.outbox.unknown'));
    expect(isMessageIn('/v1/sbg/conversations/cv_1/messages', 'cv_1')).toBe(true);
    expect(isMessageIn('/v1/sbg/conversations/cv_1/messages/3/agree', 'cv_1')).toBe(false);
    // the answer the outbox gives a write it kept, and a real answer
    expect(wasQueued({ queued: true, id: 'ob_1', label: 'Message written' })).toBe(true);
    expect(wasQueued({ seq: 4, kind: 'text' })).toBe(false);
    expect(wasQueued(undefined)).toBe(false);
  });

  it('adds up the badge and finds the threads about one load', () => {
    expect(totalUnread([thread({ unread: 2 }), thread({ unread: 0 }), thread({ unread: 3 })])).toBe(5);
    expect(threadsFor([thread(), thread({ conversationId: 'cv_2', freightId: 'fr_2' })], 'fr_2').map((t) => t.conversationId)).toEqual(['cv_2']);
  });
});
