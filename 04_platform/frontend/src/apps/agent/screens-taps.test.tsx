// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { pastLink, tap, withText } from '../../shared/taps';
import { TOPIC_WORDS, type ScreenTopic } from '../../shared/tv/notices';
import './english';
import { ScreensOwnerOnlySheet, ScreensSheet, ShopScreens, type ScreenAsk } from './screens/ScreensSheet';

/*
 * 2026-12-24 — THE SHOP'S SCREENS, TAPPED THROUGH (the owner: "What I am expecting to see also for a shop …"): nothing asked of the
 * server until the sheet is opened; one connected by the code the television shows, and named; a refusal said in the server's words;
 * one taken off only when that is said again, and kept on the list; no room for one more; a code scanned with the phone's own
 * camera; and one of the shop's people told that connecting is the owner's.
 */

interface Screen {
  screenId: string;
  name: string;
  connectedAt: string;
  lastSeenAt?: string;
  on: boolean;
  removedAt?: string;
  topics: ScreenTopic[];
  sound: boolean;
}
/** 2026-12-25 — what a shop's screen can be told to say the moment it happens, and what one says that nobody chose for. */
const SHOP_TOPICS: ScreenTopic[] = ['parcel_coming', 'bus', 'bag_close', 'bag_left', 'shelf', 'not_collected', 'message'];
const SHOP_FIRST: ScreenTopic[] = ['parcel_coming', 'bus', 'bag_close', 'bag_left'];
const screen = (over: Partial<Screen> = {}): Screen => ({ screenId: 'ssc_1', name: 'Counter', connectedAt: '2026-12-24T08:00:00.000Z', lastSeenAt: '2026-12-24T11:59:00.000Z', on: true, topics: [...SHOP_FIRST], sound: true, ...over });

function standIn(first: { items?: Screen[]; most?: number; offered?: ScreenTopic[] } = {}) {
  const sent: string[] = [];
  let items = first.items ?? [];
  const most = first.most ?? 3;
  const view = () => ({ items, connected: items.filter((s) => !s.removedAt).length, most, offered: first.offered ?? SHOP_TOPICS });
  const ok = (data: unknown) => ({ data, error: undefined, response: new Response(null, { status: 200 }) });
  const client = {
    GET: async (path: string) => {
      sent.push(`GET ${path}`);
      return ok(view());
    },
    POST: async (path: string, init: { body?: { code: string; name: string }; params?: { path?: { screenId?: string } } }) => {
      if (path.endsWith('/remove')) {
        const id = init.params?.path?.screenId;
        sent.push(`remove ${id}`);
        items = items.map((s) => (s.screenId === id ? { ...s, on: false, removedAt: '2026-12-24T12:00:00.000Z' } : s));
        return ok(items.find((s) => s.screenId === id));
      }
      sent.push(`connect ${init.body?.code} ${init.body?.name}`);
      if (init.body?.code === 'ABCDEFGH') return { data: undefined, error: { code: 'NOT_FOUND', status: 404, title: '', detail: 'No screen shows that code now.', retryable: false } };
      const made = screen({ screenId: 'ssc_2', name: init.body?.name ?? '', on: false, lastSeenAt: undefined });
      items = [made, ...items];
      return ok(made);
    },
    // 2026-12-25 — what one screen says the moment it happens: kept on that screen alone.
    PUT: async (path: string, init: { body?: { topics: ScreenTopic[]; sound: boolean }; params?: { path?: { screenId?: string } } }) => {
      const id = init.params?.path?.screenId;
      sent.push(`PUT ${path} ${id} ${JSON.stringify(init.body)}`);
      if (id === 'ssc_gone') return { data: undefined, error: { code: 'INVALID_STATE', status: 409, title: '', detail: 'This screen was taken off.', retryable: false } };
      items = items.map((s) => (s.screenId === id ? { ...s, topics: init.body?.topics ?? s.topics, sound: init.body?.sound ?? s.sound } : s));
      return ok(items.find((s) => s.screenId === id));
    },
  };
  return { sbg: { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never, sent };
}

let host: HTMLElement;
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));
const show = async (sbg: never, more: { open?: boolean; asked?: ScreenAsk | null; onAsked?: () => void } = {}) => {
  await act(async () => render(<ScreensSheet open={more.open ?? true} onClose={() => undefined} sbg={sbg} asked={more.asked ?? null} onAsked={more.onAsked} />, host));
  await settle();
};
async function typeInto(id: string, value: string) {
  const el = document.getElementById(id) as HTMLInputElement;
  await act(async () => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
const page = () => document.body.textContent ?? '';

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
});

describe('the shop’s screens', () => {
  it('asks the server nothing until the sheet is opened', async () => {
    const s = standIn();
    await show(s.sbg, { open: false });
    expect(s.sent).toEqual([]);
    expect(page()).not.toContain(t('agent.screens.lede'));
  });

  it('connects one: the code typed as the television writes it, and the name of where it hangs', async () => {
    const s = standIn();
    await show(s.sbg);
    expect(s.sent).toEqual(['GET /v1/sbg/shop/screens']);
    expect(page()).toContain(t('agent.screens.lede'));
    expect(page()).toContain(t('agent.screens.connected', { count: 0, most: 3 }));
    expect(page()).toContain(t('screens.none'));
    await tap(withText(document.body, 'button', t('screens.connect')));
    await typeInto('screen-code', 'k7m2-p9qx');
    await typeInto('screen-name', 'Counter left');
    await tap(withText(document.body, 'button', t('screens.connect.go')));
    await settle();
    expect(s.sent.slice(1)).toEqual(['connect K7M2P9QX Counter left', 'GET /v1/sbg/shop/screens']);
    expect(page()).toContain(t('screens.connect.done', { name: 'Counter left' }));
    // Done: the list is back, with the one just connected on it.
    await tap(withText(document.body, 'button', t('screens.connect.close')));
    expect(page()).toContain('Counter left');
    expect(page()).toContain(t('agent.screens.connected', { count: 1, most: 3 }));
  });

  it('a code no screen shows: said in the server’s words, and nothing connected', async () => {
    const s = standIn();
    await show(s.sbg);
    await tap(withText(document.body, 'button', t('screens.connect')));
    await typeInto('screen-code', 'ABCDEFGH');
    await typeInto('screen-name', 'Counter');
    await tap(withText(document.body, 'button', t('screens.connect.go')));
    await settle();
    expect(page()).toContain('No screen shows that code now.');
    expect(page()).not.toContain(t('screens.connect.done', { name: 'Counter' }));
  });

  it('says which is on now, with a sign beside the words; and takes one off only when that is said again', async () => {
    const s = standIn({ items: [screen(), screen({ screenId: 'ssc_0', name: 'Back room', on: false })] });
    await show(s.sbg);
    const rows = [...document.body.querySelectorAll('.row--static')];
    expect(rows.map((r) => r.querySelector('.row__t')?.textContent)).toEqual(['Counter', 'Back room']);
    expect(rows[0].textContent).toContain(t('screens.onNow'));
    expect(rows[0].querySelectorAll('.row__s svg')).toHaveLength(1);
    expect(rows[1].textContent).not.toContain(t('screens.onNow'));
    await tap(withText(rows[0], 'button', t('screens.remove')));
    expect(s.sent.filter((x) => x.startsWith('remove'))).toEqual([]);
    expect(page()).toContain(t('screens.removeTitle', { name: 'Counter' }));
    await tap(withText(document.body, 'button', t('screens.removeYes')));
    await settle();
    expect(s.sent.filter((x) => x.startsWith('remove'))).toEqual(['remove ssc_1']);
    // Kept, behind the link to those taken off (2026-12-27).
    expect(document.body.querySelector('.shopscreens__off')).toBeNull();
    await tap(pastLink(document.body, t('screens.history')));
    expect(document.body.querySelector('.shopscreens__off')?.textContent).toContain('Counter');
    expect(page()).toContain(t('agent.screens.connected', { count: 1, most: 3 }));
  });

  it('with no room for one more it says so, and offers no way to connect', async () => {
    const s = standIn({ items: [screen(), screen({ screenId: 'b', name: 'Shelves' }), screen({ screenId: 'c', name: 'Back room' })] });
    await show(s.sbg);
    expect(page()).toContain(t('screens.full', { most: 3 }));
    expect(withText(document.body, 'button', t('screens.connect'))).toBeUndefined();
  });

  it('a code scanned with the phone’s own camera: the sheet that connects it opens with the code filled in, once', async () => {
    const s = standIn();
    let shown = 0;
    await show(s.sbg, { asked: { code: 'K7M2P9QX', at: 1 }, onAsked: () => (shown += 1) });
    expect(page()).toContain('K7M2-P9QX');
    expect(page()).toContain(t('screens.connect.compare'));
    expect(shown).toBe(1);
  });

  it('“Learn more” says what the screen shows in a shop, and that customers can read it', async () => {
    const s = standIn();
    await show(s.sbg);
    await tap(withText(document.body, 'button', t('screens.learnMore')));
    expect(page()).toContain(t('screens.guide.title'));
    expect(page()).toContain(t('agent.screens.what1'));
    expect(page()).toContain(t('agent.screens.what2'));
  });
});

describe('what one of the shop’s screens says the moment it happens (2026-12-25)', () => {
  const ticks = () => [...document.body.querySelectorAll<HTMLInputElement>('.through input[type="checkbox"]')];
  const turn = async (box: HTMLInputElement) => {
    await act(async () => {
      box.checked = !box.checked;
      box.dispatchEvent(new Event('input', { bubbles: true }));
      box.dispatchEvent(new Event('change', { bubbles: true }));
    });
  };
  const openFor = async (name: string) => {
    const row = [...document.body.querySelectorAll('.row--static')].find((r) => r.querySelector('.row__t')?.textContent === name);
    await tap(row?.querySelector(`button[aria-label="${t('screens.through.aria', { name })}"]`));
  };

  it('opens that screen’s own ticks from the server’s list, in the words the screen then says, and sends what was chosen', async () => {
    const s = standIn({ items: [screen(), screen({ screenId: 'ssc_0', name: 'Back room', on: false, topics: [], sound: false })] });
    await show(s.sbg);
    // The link says what it opens, with a sign before its words.
    const link = document.body.querySelector(`button[aria-label="${t('screens.through.aria', { name: 'Counter' })}"]`);
    expect(link?.textContent).toBe(t('notify.title'));
    expect(link?.querySelectorAll('svg')).toHaveLength(1);
    await openFor('Counter');
    expect(page()).toContain(t('screens.through.title', { name: 'Counter' }));
    expect(page()).toContain(t('screens.through.lede'));
    expect([...document.body.querySelectorAll('.through .checkline')].map((l) => l.textContent)).toEqual([...SHOP_TOPICS.map((id) => t(TOPIC_WORDS[id])), t('screens.through.sound')]);
    expect(ticks().map((b) => b.checked)).toEqual([true, true, true, true, false, false, false, true]);
    await turn(ticks()[1]);
    await turn(ticks()[6]);
    await turn(ticks()[7]);
    // Nothing is sent before "Save".
    expect(s.sent.filter((x) => x.startsWith('PUT'))).toEqual([]);
    await tap(withText(document.body, 'button', t('common.save')));
    await settle();
    expect(s.sent.filter((x) => x.startsWith('PUT'))).toEqual(['PUT /v1/sbg/shop/screens/{screenId}/through ssc_1 {"topics":["parcel_coming","bag_close","bag_left","message"],"sound":false}']);
    // Back on the list, said once — and the same screen opens on what was saved; the other keeps its own.
    expect(page()).toContain(t('screens.through.saved', { name: 'Counter' }));
    expect(document.body.querySelector('.through')).toBeNull();
    await openFor('Counter');
    expect(ticks().map((b) => b.checked)).toEqual([true, false, true, true, false, false, true, false]);
    await tap(withText(document.body, 'button', t('common.cancel')));
    await openFor('Back room');
    expect(ticks().map((b) => b.checked)).toEqual([false, false, false, false, false, false, false, false]);
    expect(page()).toContain(t('screens.through.none'));
  });

  it('closed without saving, nothing is sent and nothing is said to be saved', async () => {
    const s = standIn({ items: [screen()] });
    await show(s.sbg);
    await openFor('Counter');
    await turn(ticks()[0]);
    await tap(withText(document.body, 'button', t('common.cancel')));
    expect(s.sent.filter((x) => x.startsWith('PUT'))).toEqual([]);
    expect(page()).not.toContain(t('screens.through.saved', { name: 'Counter' }));
    await openFor('Counter');
    expect(ticks()[0].checked).toBe(true);
  });

  it('a refusal is said in the server’s words, and the sheet stays open with what was chosen', async () => {
    const s = standIn({ items: [screen({ screenId: 'ssc_gone', name: 'Counter' })] });
    await show(s.sbg);
    await openFor('Counter');
    await turn(ticks()[4]);
    await tap(withText(document.body, 'button', t('common.save')));
    await settle();
    expect(page()).toContain('This screen was taken off.');
    expect(page()).toContain(t('screens.through.title', { name: 'Counter' }));
    expect(ticks()[4].checked).toBe(true);
    expect(page()).not.toContain(t('screens.through.saved', { name: 'Counter' }));
  });

  it('a list that offers nothing to tick offers no way to it; a screen taken off has none either', async () => {
    const s = standIn({ items: [screen(), screen({ screenId: 'ssc_0', name: 'Back room', on: false, removedAt: '2026-12-24T12:00:00.000Z' })], offered: [] });
    await show(s.sbg);
    expect(document.body.querySelector(`button[aria-label="${t('screens.through.aria', { name: 'Counter' })}"]`)).toBeNull();
    await act(async () => render(null, host));
    const again = standIn({ items: [screen(), screen({ screenId: 'ssc_0', name: 'Back room', on: false, removedAt: '2026-12-24T12:00:00.000Z' })] });
    await show(again.sbg);
    expect(document.body.querySelector(`button[aria-label="${t('screens.through.aria', { name: 'Counter' })}"]`)).not.toBeNull();
    expect(document.body.querySelector(`button[aria-label="${t('screens.through.aria', { name: 'Back room' })}"]`)).toBeNull();
  });
});

describe('one of the shop’s people who scanned a screen’s code', () => {
  it('is told that the owner connects it', async () => {
    await act(async () => render(<ScreensOwnerOnlySheet open onClose={() => undefined} />, host));
    expect(page()).toContain(t('agent.screens.ownerOnly'));
  });

  it('and the shop’s screens are neither read nor offered in their name, with a code or without', async () => {
    const { sbg, sent } = standIn({ items: [screen()] });
    await act(async () => render(<ShopScreens staff sbg={sbg} open onClose={() => undefined} asked={{ code: 'K7M2P9QA', at: 1 }} />, host));
    await settle();
    expect(sent).toEqual([]);
    expect(page()).toContain(t('agent.screens.ownerOnly'));
    expect(withText(document.body, 'button', t('screens.connect'))).toBeUndefined();
    // The owner, on the same phone: the list is read and the code scanned is taken up.
    await act(async () => render(<ShopScreens staff={false} sbg={sbg} open onClose={() => undefined} />, host));
    await settle();
    expect(sent[0]).toMatch(/^GET /);
    expect(page()).not.toContain(t('agent.screens.ownerOnly'));
  });
});
