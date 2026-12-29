import { describe, expect, it } from 'vitest';
import { categoryCounts, inCategory, isOurs, lastWrote, messagesWaiting, partsOf, waited, type SupportInbox, type SupportMessage } from './messages';

/* MESSAGES in the console: what waits is every open message; nothing is counted before it is read. */
const inbox = (items: Array<{ reference: string; category: SupportInbox['items'][number]['category'] }>): SupportInbox =>
  ({
    status: 'open',
    keptDays: 180,
    counts: (['sign-in', 'parcel', 'damage', 'money', 'joining', 'business', 'safety', 'privacy', 'other'] as const).map((category) => ({ category, open: items.filter((i) => i.category === category).length })),
    items: items.map((i) => ({ ...i, email: 'a@example.com', message: 'Help me please', at: '2026-10-22T10:00:00Z', status: 'open', urgent: i.category === 'safety', answers: [], others: 0, via: 'app', replies: [], turn: { kind: 'staff' } })),
  }) as SupportInbox;

describe('the console’s messages', () => {
  it('counts every open message as waiting — and nothing until they are read', () => {
    expect(messagesWaiting(null)).toBeNull();
    expect(messagesWaiting(inbox([]))).toBe(0);
    expect(messagesWaiting(inbox([{ reference: 'SBG-AAAAAA', category: 'parcel' }, { reference: 'SBG-BBBBBB', category: 'safety' }]))).toBe(2);
  });

  it('shows one category, or all of them, in the order the server sorted them', () => {
    const box = inbox([{ reference: 'SBG-AAAAAA', category: 'safety' }, { reference: 'SBG-BBBBBB', category: 'parcel' }, { reference: 'SBG-CCCCCC', category: 'parcel' }]);
    const i = box.items;
    expect(inCategory(i, null).map((m) => m.reference)).toEqual(['SBG-AAAAAA', 'SBG-BBBBBB', 'SBG-CCCCCC']);
    expect(inCategory(i, 'parcel').map((m) => m.reference)).toEqual(['SBG-BBBBBB', 'SBG-CCCCCC']);
    expect(inCategory([], 'parcel')).toEqual([]);
    expect(categoryCounts(box, i)).toEqual([{ category: 'parcel', n: 2 }, { category: 'safety', n: 1 }]);
    expect(categoryCounts(null, i)).toEqual([]);
  });

  // 2026-12-29 — email to the address of a country, which a partner answers there.
  it('what a partner answers is not ours until it is late; a conversation is read in the order it was had', () => {
    const [m] = inbox([{ reference: 'SBG-AAAAAA', category: 'other' }]).items;
    const theirs: SupportMessage = { ...m, via: 'mail', turn: { kind: 'partner', name: 'Nile Couriers' } };
    expect([isOurs(m), isOurs(theirs), isOurs({ ...theirs, late: true })]).toEqual([true, false, true]);
    expect(messagesWaiting({ ...inbox([]), items: [m, theirs, { ...theirs, late: true }] })).toBe(2);
    const talk: SupportMessage = { ...theirs, replies: [{ at: '2026-10-23T10:00:00Z', text: 'Still nothing' }], answers: [{ by: 'Kamau', partner: 'Nile Couriers', at: '2026-10-22T12:00:00Z', text: 'Tomorrow', mailed: true }] };
    expect(partsOf(talk).map((p) => p.text)).toEqual(['Help me please', 'Tomorrow', 'Still nothing']);
    expect([lastWrote(m), lastWrote(talk)]).toEqual(['Help me please', 'Still nothing']);
    expect(partsOf({ ...talk, startedByUs: true, message: '' }).map((p) => p.text)).toEqual(['Tomorrow', 'Still nothing']);
  });

  it('says how long a message has waited in minutes, hours or days', () => {
    const at = '2026-10-22T10:00:00Z';
    const t0 = Date.parse(at);
    expect(waited(at, t0 + 5 * 60_000)).toEqual({ n: 5, unit: 'minutes' });
    expect(waited(at, t0 + 3 * 3_600_000)).toEqual({ n: 3, unit: 'hours' });
    expect(waited(at, t0 + 2 * 86_400_000)).toEqual({ n: 2, unit: 'days' });
  });
});
