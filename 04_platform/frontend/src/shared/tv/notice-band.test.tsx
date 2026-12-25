// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../i18n';
import '../../apps/tv/english';
import { NOTICE_LARGE_MS, type ScreenNotice } from './notices';

/*
 * 2026-12-25 — WHAT COMES THROUGH ON A SCREEN, DRAWN (the owner: "I like your ideas and you can build them for tv"): a new line
 * said large with one short sound, small after half a minute; a topic's line says the topic and "See the app", never more; a line
 * somebody chose says its own words; a screen with its sound off stays silent; and a television whose clock is wrong still knows
 * a new line from an old one.
 */
const rung: string[] = [];
let primed = 0;
vi.mock('../feedback', () => ({
  beep: (signal: string) => void rung.push(signal),
  primeAudio: () => void (primed += 1),
}));
const { NoticeBand } = await import('./NoticeBand');

const NOW = Date.parse('2026-12-25T10:00:00.000Z');
const line = (id: string, agoMs: number, over: Partial<ScreenNotice> = {}): ScreenNotice => ({ id, topic: 'late', at: new Date(NOW - agoMs).toISOString(), count: 1, ...over });
const hour = (iso: string) => `at ${iso.slice(11, 16)}`;

let host: HTMLElement;
const show = (notices: ScreenNotice[] | undefined, more: { sound?: boolean; ahead?: number } = {}) => act(async () => render(<NoticeBand notices={notices} sound={more.sound ?? true} ahead={more.ahead ?? 0} timeOf={hour} />, host));
const pass = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));
const large = () => [...host.querySelectorAll('[data-notice-large]')];
const small = () => [...host.querySelectorAll('[data-notice]')];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  rung.length = 0;
  primed = 0;
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  vi.useRealTimers();
});

describe('the band of what comes through on a screen', () => {
  it('draws nothing where there is nothing to say — also for a board from before it', async () => {
    await show([]);
    expect(host.innerHTML).toBe('');
    await show(undefined);
    expect(host.innerHTML).toBe('');
    expect(rung).toEqual([]);
  });

  it('a new line: large, with a bell, the topic’s words, how many, and “See the app” — and one short sound', async () => {
    await show([line('n1', 4_000, { count: 3 })]);
    expect(host.querySelector('[data-screen-notices]')?.getAttribute('aria-label')).toBe(t('screens.notices'));
    expect(large()).toHaveLength(1);
    const said = large()[0];
    expect(said.getAttribute('role')).toBe('status');
    expect(said.querySelectorAll('svg')).toHaveLength(1);
    expect(said.querySelector('.tvnote__words')?.textContent).toBe(t('screens.topic.late'));
    expect(said.querySelector('.tvnote__count')?.textContent).toBe('× 3');
    expect(said.querySelector('.tvnote__sub')?.textContent).toBe(t('screens.notice.seeApp'));
    expect(small()).toEqual([]);
    expect(rung).toEqual(['ok']);
  });

  it('read again with the same line, it does not ring again; after half a minute it is a small line with its hour', async () => {
    const lines = [line('n1', 4_000)];
    await show(lines);
    await show([...lines]);
    await show([...lines]);
    expect(rung).toEqual(['ok']);
    await pass(NOTICE_LARGE_MS - 1_000);
    expect(large()).toHaveLength(1);
    // It turns by itself, with no board read in between.
    await pass(1_100);
    expect(large()).toEqual([]);
    expect(small()).toHaveLength(1);
    expect(small()[0].querySelector('.tvnote__time')?.textContent).toBe(hour(lines[0].at));
    expect(small()[0].querySelector('.tvnote__words')?.textContent).toBe(t('screens.topic.late'));
    // One of it: no count, and a small line does not send anybody to the app again.
    expect(small()[0].querySelector('.tvnote__count')).toBeNull();
    expect(small()[0].textContent).not.toContain(t('screens.notice.seeApp'));
    expect(rung).toEqual(['ok']);
  });

  it('a second line arriving later rings once more, and only it is large', async () => {
    const first = line('n1', 4_000);
    await show([first]);
    await pass(NOTICE_LARGE_MS + 5_000);
    const second = line('n2', 0, { topic: 'delivered', at: new Date(Date.now() - 2_000).toISOString() });
    await show([second, first]);
    expect(rung).toEqual(['ok', 'ok']);
    expect(large().map((l) => l.getAttribute('data-notice-large'))).toEqual(['n2']);
    expect(small().map((l) => l.getAttribute('data-notice'))).toEqual(['n1']);
  });

  it('two new lines at once: both large, one sound', async () => {
    await show([line('n1', 3_000), line('n2', 2_000, { topic: 'goods' })]);
    expect(large()).toHaveLength(2);
    expect(rung).toEqual(['ok']);
  });

  it('a line already old when the screen opens is small at once, and rings nothing', async () => {
    await show([line('n1', 12 * 60_000)]);
    expect(large()).toEqual([]);
    expect(small()).toHaveLength(1);
    expect(rung).toEqual([]);
  });

  it('a screen with its sound off shows the line large and stays silent', async () => {
    await show([line('n1', 4_000)], { sound: false });
    expect(large()).toHaveLength(1);
    expect(rung).toEqual([]);
    // Switched on afterwards, it does not ring for what it already showed.
    await show([line('n1', 4_000)], { sound: true });
    expect(rung).toEqual([]);
  });

  it('a line somebody chose to show says its own words, and not “See the app”', async () => {
    await show([{ id: 'hand:n9:1', words: 'Today’s sorting is full', at: new Date(NOW - 1_000).toISOString(), count: 1 }]);
    expect(large()[0].querySelector('.tvnote__words')?.textContent).toBe('Today’s sorting is full');
    expect(large()[0].querySelector('.tvnote__sub')).toBeNull();
  });

  it('a television whose clock is ten minutes behind, or ahead, still says a line that just came large', async () => {
    // The server's moment is NOW + 10 minutes; the line came four seconds before that.
    const ahead = 10 * 60_000;
    await show([line('n1', 0, { at: new Date(NOW + ahead - 4_000).toISOString() })], { ahead });
    expect(large()).toHaveLength(1);
    await act(async () => render(null, host));
    rung.length = 0;
    // And the other way: its clock ten minutes ahead of the server's.
    await show([line('n2', 0, { at: new Date(NOW - ahead - 4_000).toISOString() })], { ahead: -ahead });
    expect(large()).toHaveLength(1);
    expect(rung).toEqual(['ok']);
  });

  it('the first press on the screen makes its sound ready (a browser plays none before)', async () => {
    await show([line('n1', 12 * 60_000)]);
    expect(primed).toBe(0);
    await act(async () => void window.dispatchEvent(new Event('keydown')));
    expect(primed).toBe(1);
  });
});
