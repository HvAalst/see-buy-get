// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { pastLink, tap, withText } from '../../shared/taps';
import { TOPIC_WORDS, type ScreenTopic, type Through } from '../../shared/tv/notices';
import './english';
import type { BusinessClient, BusinessView, MemberRole } from './api';
import { firstShows, type BusinessScreenView, type BusinessScreensView, type ScreenChoice } from './screens';
import { ScreensScreen, type ScreenAskedFor } from './screens/ScreensScreen';
import type { BusinessActions } from './useBusinessApp';

/*
 * 2026-12-24 — A BUSINESS'S SCREENS, tapped through: one connected by the code it shows, its name and what it shows; that changed from
 * here; one taken off; a viewer who only reads; no room for one more; and a code scanned with the phone's own camera.
 */

const screen = (over: Partial<BusinessScreenView> = {}): BusinessScreenView => ({ screenId: 'bsc_1', name: 'Office', shows: 'both', connectedAt: '2026-12-24T08:00:00.000Z', connectedBy: 'Wanjiku', on: true, lastSeenAt: '2026-12-24T11:59:00.000Z', topics: ['goods', 'delivered', 'late'], sound: true, ...over }) as BusinessScreenView;

/** 2026-12-25 — what a business's screen can be told to say the moment it happens. */
const BIZ_TOPICS: ScreenTopic[] = ['goods', 'delivered', 'late', 'plan', 'problem', 'message'];

function server(first: Partial<BusinessScreensView> = {}) {
  const calls: string[] = [];
  /** What each change said the screen should say, apart from what it shows. */
  const through: Array<{ id: string } & Partial<Through>> = [];
  let view = { items: [], connected: 0, most: 10, places: [], offered: BIZ_TOPICS, ...first } as BusinessScreensView;
  const answer = <T,>(data: T) => Promise.resolve({ data, error: null, status: 200 });
  const screens = {
    list: () => answer(view),
    connect: (input: { code: string; name: string } & ScreenChoice) => {
      calls.push(`connect ${input.code} ${input.name} ${input.shows} ${input.siteId || 'every'}`);
      if (input.code === 'ABCDEFGH') return Promise.resolve({ data: null, error: { code: 'NOT_FOUND', status: 404, title: '', detail: 'No screen shows that code now.', retryable: false }, status: 404 });
      const made = screen({ screenId: 'bsc_2', name: input.name, shows: input.shows });
      view = { ...view, connected: view.connected + 1, items: [...view.items, made] };
      return answer(made);
    },
    change: (id: string, c: ScreenChoice & Partial<Through>) => {
      calls.push(`change ${id} ${c.shows} ${c.siteId || 'every'}`);
      through.push({ id, ...(c.topics ? { topics: c.topics } : {}), ...(c.sound === undefined ? {} : { sound: c.sound }) });
      view = { ...view, items: view.items.map((s) => (s.screenId === id ? { ...s, shows: c.shows, topics: c.topics ?? s.topics, sound: c.sound ?? s.sound } : s)) };
      return answer(view.items[0]);
    },
    remove: (id: string) => {
      calls.push(`remove ${id}`);
      view = { ...view, connected: view.connected - 1, items: view.items.map((s) => (s.screenId === id ? { ...s, on: false, removedAt: '2026-12-24T12:00:00.000Z', removedBy: 'Wanjiku' } : s)) };
      return answer(view.items[0]);
    },
  };
  return { client: { screens } as unknown as BusinessClient, calls, through };
}

const business = (role: MemberRole, activities: BusinessView['activities'] = ['shipper', 'receiver']) => ({ activities, you: { role } }) as unknown as BusinessView;
const said: string[] = [];
const actions = { say: (m: string) => void said.push(m) } as unknown as BusinessActions;

let host: HTMLElement;
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));
const show = async (client: BusinessClient, role: MemberRole = 'owner', more: { asked?: ScreenAskedFor; onAsked?: () => void; activities?: BusinessView['activities'] } = {}) => {
  await act(async () => render(<ScreensScreen business={business(role, more.activities)} actions={actions} client={client} asked={more.asked} onAsked={more.onAsked} />, host));
  await settle();
};
async function typeInto(id: string, value: string) {
  const el = document.getElementById(id) as HTMLInputElement;
  await act(async () => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
const pick = async (label: string) => {
  const radio = withText(document.body, 'label', label)?.querySelector('input') as HTMLInputElement;
  await act(async () => {
    radio.checked = true;
    radio.dispatchEvent(new Event('input', { bubbles: true }));
    radio.dispatchEvent(new Event('change', { bubbles: true }));
  });
};

beforeEach(() => {
  said.length = 0;
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
});

describe('the business’s screens', () => {
  it('connects one: the code typed as the screen writes it, its name, and what it shows', async () => {
    const s = server();
    await show(s.client);
    expect(host.textContent).toContain(t('screens.count', { count: 0, most: 10 }));
    await tap(withText(host, 'button', t('screens.connect')));
    await typeInto('screen-code', 'k7m2-p9qx');
    await typeInto('screen-name', 'Loading dock');
    await pick(t('business.screens.in'));
    // One place or none: which place is not asked.
    expect(document.body.textContent).not.toContain(t('business.screens.place'));
    await tap(withText(document.body, 'button', t('screens.connect.go')));
    await settle();
    expect(s.calls).toEqual(['connect K7M2P9QX Loading dock in every']);
    expect(document.body.textContent).toContain(t('screens.connect.done', { name: 'Loading dock' }));
    expect(host.textContent).toContain('Loading dock');
    expect(host.textContent).toContain(t('screens.count', { count: 1, most: 10 }));
  });

  it('a code no screen shows: said in the server’s words, and nothing connected', async () => {
    const s = server();
    await show(s.client);
    await tap(withText(host, 'button', t('screens.connect')));
    await typeInto('screen-code', 'ABCDEFGH');
    await typeInto('screen-name', 'Dock');
    await tap(withText(document.body, 'button', t('screens.connect.go')));
    await settle();
    expect(document.body.textContent).toContain('No screen shows that code now.');
    expect(host.textContent).toContain(t('screens.count', { count: 0, most: 10 }));
  });

  it('changes what one shows from here, and says so', async () => {
    const s = server({ items: [screen()], connected: 1 });
    await show(s.client);
    await tap(withText(host, 'button', t('business.screens.change')));
    // It opens at what the screen shows now.
    expect((withText(document.body, 'label', t('business.screens.both'))?.querySelector('input') as HTMLInputElement).checked).toBe(true);
    await pick(t('business.screens.out'));
    await tap(withText(document.body, 'button', t('business.screens.save')));
    await settle();
    expect(s.calls).toEqual(['change bsc_1 out every']);
    expect(said).toEqual([t('business.screens.changed', { name: 'Office' })]);
    expect(host.textContent).toContain(t('business.screens.out'));
  });

  it('what the screen says the moment it happens: its own ticks from the server’s list, sent with what it shows (2026-12-25)', async () => {
    const s = server({ items: [screen({ topics: ['goods', 'late'], sound: false })], connected: 1 });
    await show(s.client);
    await tap(withText(host, 'button', t('business.screens.change')));
    // Found anew each time: the sheet is drawn again when it is opened again.
    const box = () => withText(document.body, 'legend', t('screens.notices'))?.closest('fieldset') as HTMLElement;
    const ticks = () => [...box().querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    const turn = async (tick: HTMLInputElement) => {
      await act(async () => {
        tick.checked = !tick.checked;
        tick.dispatchEvent(new Event('input', { bubbles: true }));
        tick.dispatchEvent(new Event('change', { bubbles: true }));
      });
    };
    // The server's list, each in the very words the screen then says, and the sound last; why it says no more than that.
    expect([...box().querySelectorAll('label')].map((l) => l.textContent)).toEqual([...BIZ_TOPICS.map((id) => t(TOPIC_WORDS[id])), t('screens.through.sound')]);
    expect(box().textContent).toContain(t('screens.through.lede'));
    expect(ticks().map((b) => b.checked)).toEqual([true, false, true, false, false, false, false]);
    await turn(ticks()[1]);
    await turn(ticks()[6]);
    expect(s.through).toEqual([]);
    await tap(withText(document.body, 'button', t('business.screens.save')));
    await settle();
    expect(s.calls).toEqual(['change bsc_1 both every']);
    expect(s.through).toEqual([{ id: 'bsc_1', topics: ['goods', 'delivered', 'late'], sound: true }]);
    // Opened again, it is at what was saved; all unticked says so, and is sent as nothing ticked.
    await tap(withText(host, 'button', t('business.screens.change')));
    expect(ticks().map((b) => b.checked)).toEqual([true, true, true, false, false, false, true]);
    for (const i of [0, 1, 2]) await turn(ticks()[i]);
    expect(box().textContent).toContain(t('screens.through.none'));
    await tap(withText(document.body, 'button', t('business.screens.save')));
    await settle();
    expect(s.through[1]).toEqual({ id: 'bsc_1', topics: [], sound: true });
  });

  it('asks which place only where there is more than one', async () => {
    const s = server({ items: [screen()], connected: 1, places: [{ siteId: 'a', name: 'Mombasa Road' }, { siteId: 'b', name: 'Thika' }] as never });
    await show(s.client);
    await tap(withText(host, 'button', t('business.screens.change')));
    expect(document.body.textContent).toContain(t('business.screens.place'));
  });

  it('takes one off only when that is said again, and keeps it on the list', async () => {
    const s = server({ items: [screen()], connected: 1 });
    await show(s.client);
    await tap(withText(host, 'button', t('screens.remove')));
    expect(s.calls).toEqual([]);
    const sheet = document.querySelector('[role="dialog"]')!;
    await tap(withText(sheet, 'button', t('screens.removeYes')));
    await settle();
    expect(s.calls).toEqual(['remove bsc_1']);
    expect(host.textContent).toContain(t('screens.count', { count: 0, most: 10 }));
    // 2026-12-27 — behind the link to those taken off.
    expect(host.textContent).not.toContain('Office');
    await tap(pastLink(host, t('screens.history')));
    expect(host.textContent).toContain('Office');
  });

  it('a viewer reads which are on, and is offered nothing to do — also with a code in the phone’s hand', async () => {
    const s = server({ items: [screen()], connected: 1 });
    let told = 0;
    await show(s.client, 'viewer', { asked: { code: 'K7M2P9QX', seq: 1 }, onAsked: () => (told += 1) });
    expect(host.textContent).toContain('Office');
    expect(host.textContent).toContain(t('screens.onNow'));
    for (const word of ['screens.connect', 'business.screens.change', 'screens.remove'] as const) expect(withText(host, 'button', t(word)), word).toBeUndefined();
    expect(document.getElementById('screen-name')).toBeNull();
    expect(told).toBe(1);
  });

  it('no room for one more: said, and no button that would be refused', async () => {
    const s = server({ items: [screen()], connected: 10 });
    await show(s.client);
    expect(host.textContent).toContain(t('screens.full', { most: 10 }));
    expect(withText(host, 'button', t('screens.connect'))).toBeUndefined();
  });

  it('a code scanned with the phone’s own camera opens the sheet with it, at what this business does', async () => {
    const s = server();
    let told = 0;
    await show(s.client, 'operator' as MemberRole, { asked: { code: 'K7M2P9QX', seq: 1 }, onAsked: () => (told += 1), activities: ['receiver'] });
    expect(document.body.querySelector('.tvconnect__code')?.textContent).toBe('K7M2-P9QX');
    expect((withText(document.body, 'label', t('business.screens.in'))?.querySelector('input') as HTMLInputElement).checked).toBe(true);
    expect(told).toBe(1);
  });

  it('a new screen is offered what the business does', () => {
    expect(firstShows(['receiver'])).toBe('in');
    expect(firstShows(['shipper'])).toBe('out');
    expect(firstShows(['expeditor', 'importer'])).toBe('out');
    expect(firstShows(['shipper', 'receiver'])).toBe('both');
    expect(firstShows([])).toBe('both');
  });
});
