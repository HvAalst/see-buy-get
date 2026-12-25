import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { t } from '../i18n';
import '../../apps/tv/english';
import { flipTopic, nextTurn, noteNotices, noticesNow, NOTICE_FRESH_MS, NOTICE_LARGE_MS, TOPIC_WORDS, type NoticeSeen, type ScreenNotice, type ScreenTopic } from './notices';

/*
 * 2026-12-25 — WHAT COMES THROUGH ON A SCREEN, AS PLAIN PARTS (the owner: "I like your ideas and you can build them for tv"): which
 * lines a screen says large and rings for, when a large line turns small, what it forgets — and that every topic the server can
 * send has words for a screen to say (read from the server's own source, so a topic added there cannot arrive wordless).
 */
const NOW = Date.parse('2026-12-25T10:00:00.000Z');
const line = (id: string, agoMs: number, over: Partial<ScreenNotice> = {}): ScreenNotice => ({ id, topic: 'late', at: new Date(NOW - agoMs).toISOString(), count: 1, ...over });

describe('the lines a screen has just read', () => {
  it('a line it has not seen, less than two minutes old, is fresh: rung for and said large; an older one is neither', () => {
    const seen = new Map<string, NoticeSeen>();
    const lines = [line('a', 5_000), line('b', NOTICE_FRESH_MS - 1), line('c', NOTICE_FRESH_MS), line('d', 20 * 60_000)];
    expect(noteNotices(seen, lines, NOW)).toEqual(['a', 'b']);
    const { large, listed } = noticesNow(seen, lines, NOW);
    expect(large.map((n) => n.id)).toEqual(['a', 'b']);
    expect(listed.map((n) => n.id)).toEqual(['c', 'd']);
  });

  it('noted twice, it is rung for once — and keeps the moment it was first seen', () => {
    const seen = new Map<string, NoticeSeen>();
    const lines = [line('a', 5_000)];
    expect(noteNotices(seen, lines, NOW)).toEqual(['a']);
    expect(noteNotices(seen, lines, NOW + 4_000)).toEqual([]);
    expect(seen.get('a')).toEqual({ at: NOW, fresh: true });
  });

  it('large for half a minute from when the screen first saw it, then a small line', () => {
    const seen = new Map<string, NoticeSeen>();
    const lines = [line('a', 5_000)];
    noteNotices(seen, lines, NOW);
    expect(noticesNow(seen, lines, NOW + NOTICE_LARGE_MS - 1).large).toHaveLength(1);
    const after = noticesNow(seen, lines, NOW + NOTICE_LARGE_MS);
    expect(after.large).toEqual([]);
    expect(after.listed.map((n) => n.id)).toEqual(['a']);
  });

  it('what the server no longer sends is forgotten: sent again later, it is seen anew', () => {
    const seen = new Map<string, NoticeSeen>();
    noteNotices(seen, [line('a', 5_000), line('b', 5_000)], NOW);
    noteNotices(seen, [line('b', 9_000)], NOW + 4_000);
    expect([...seen.keys()]).toEqual(['b']);
    expect(noteNotices(seen, [line('a', 20_000), line('b', 20_000)], NOW + 15_000)).toEqual(['a']);
  });

  it('a line with no moment that can be read is shown small, and rings nothing', () => {
    const seen = new Map<string, NoticeSeen>();
    const lines = [line('a', 0, { at: 'not a moment' })];
    expect(noteNotices(seen, lines, NOW)).toEqual([]);
    expect(noticesNow(seen, lines, NOW).listed).toHaveLength(1);
  });

  it('a line never noted is small: nothing is large that the screen did not ring for', () => {
    expect(noticesNow(new Map(), [line('a', 1_000)], NOW)).toEqual({ large: [], listed: [line('a', 1_000)] });
  });
});

describe('when the next large line turns small', () => {
  it('counted from now, the soonest of them; nothing where none is large', () => {
    const seen = new Map<string, NoticeSeen>();
    const first = [line('a', 1_000)];
    noteNotices(seen, first, NOW);
    const both = [...first, line('b', 0, { at: new Date(NOW + 10_000).toISOString() })];
    noteNotices(seen, both, NOW + 10_000);
    expect(nextTurn(seen, both, NOW + 12_000)).toBe(NOTICE_LARGE_MS - 12_000);
    expect(nextTurn(seen, both, NOW + NOTICE_LARGE_MS + 1_000)).toBe(9_000);
    expect(nextTurn(seen, both, NOW + 10_000 + NOTICE_LARGE_MS)).toBeNull();
    expect(nextTurn(seen, [line('old', 30 * 60_000)], NOW)).toBeNull();
    // A line the screen first read when it was already old was never large: no turn is waited for it.
    const old = [line('old', 30 * 60_000)];
    noteNotices(seen, old, NOW);
    expect(nextTurn(seen, old, NOW + 1_000)).toBeNull();
  });
});

describe('a tick turned', () => {
  const offered: ScreenTopic[] = ['goods', 'delivered', 'late', 'plan'];
  it('ticks what was not ticked and unticks what was — always in the order the list offers', () => {
    expect(flipTopic(offered, ['late', 'goods'], 'delivered')).toEqual(['goods', 'delivered', 'late']);
    expect(flipTopic(offered, ['goods', 'delivered', 'late'], 'goods')).toEqual(['delivered', 'late']);
    expect(flipTopic(offered, [], 'plan')).toEqual(['plan']);
    expect(flipTopic(offered, ['plan'], 'plan')).toEqual([]);
  });
  it('a topic the list does not offer is never sent, ticked before or not', () => {
    expect(flipTopic(offered, ['message', 'late'] as ScreenTopic[], 'goods')).toEqual(['goods', 'late']);
    expect(flipTopic(offered, ['late'], 'message' as ScreenTopic)).toEqual(['late']);
  });
});

describe('every topic the server can send has words for a screen to say', () => {
  const source = readFileSync('../backend/src/modules/pudo/screen-notices.ts', 'utf8');
  const idsBlock = source.slice(source.indexOf('export const SCREEN_TOPIC_IDS'), source.indexOf('] as const', source.indexOf('export const SCREEN_TOPIC_IDS')));
  const ids = [...idsBlock.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
  const offeredBlock = source.slice(source.indexOf('export const SCREEN_TOPICS'), source.indexOf('export const SCREEN_NOTICE_KEPT_MS'));
  const offered = [...offeredBlock.matchAll(/\{ id: '([a-z_]+)'/g)].map((m) => m[1]);

  it('the server’s list is read, and is the list of words here — none missing, none left over', () => {
    expect(ids.length).toBeGreaterThan(10);
    expect([...ids].sort()).toEqual(Object.keys(TOPIC_WORDS).sort());
  });

  it('every topic a hub, a shop or a business is offered is one of them', () => {
    expect(offered.length).toBeGreaterThanOrEqual(ids.length);
    expect(offered.filter((id) => !ids.includes(id))).toEqual([]);
    expect(ids.filter((id) => !offered.includes(id))).toEqual([]);
  });

  it('each says a sentence of its own, never its key and never another topic’s words', () => {
    const said = Object.entries(TOPIC_WORDS).map(([id, key]) => ({ id, key, words: t(key) }));
    expect(said.filter((s) => s.key !== `screens.topic.${s.id}`)).toEqual([]);
    expect(said.filter((s) => s.words === s.key || s.words.length < 8)).toEqual([]);
    expect(new Set(said.map((s) => s.words)).size).toBe(said.length);
  });
});
