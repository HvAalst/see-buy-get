// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { dayShortDate, type WeekForm } from '../fleet/sites';
import type { BusinessView } from './api';
import { CLOSED_DAYS_MAX, type ReceivingPoint } from './inbound';
import { InboundScreen } from './screens/InboundScreen';
import { RECEIVING_START } from './screens/ReceivingHours';

/*
 * 2026-12-25 — THE SINGLE DAYS A RECEIVING PLACE IS CLOSED (the owner: "fix the weaknesses as per common practice"; the
 * weakness: on a public holiday a driver can still arrive at a closed door, because a place could close a weekday and not one
 * date). Under the week, in the same editor: a date is chosen and added, each day is taken away by its own button, and one
 * Save writes the week and the days together. Where loads are already booked for a day the place now keeps closed, the screen
 * says how many — their senders were told at that moment.
 *
 * Every date here is far ahead, so no test turns on today's date.
 */
const business = (over: Partial<BusinessView> = {}): BusinessView => ({
  entityId: 'ent_tana',
  name: 'Tana Mills',
  country: 'KE',
  activities: ['receiver'],
  registrationNo: 'PVT-2026-0042',
  check: { state: 'verified', missing: [] },
  createdAt: '2026-11-02T08:00:00.000Z',
  you: { memberId: 'mem_1', name: 'Amina Odhiambo', role: 'owner', state: 'joined', phoneEnds: '5678', invitedBy: 'Amina Odhiambo', invitedAt: '2026-11-02T08:00:00.000Z', you: true },
  ...over,
});
const SITE = { siteId: 's1', kind: 'delivery' as const, name: 'Thika works', location: { lat: -1.04, lng: 37.08 }, from: 'pin' as const };
const point = (over: Partial<ReceivingPoint> = {}): ReceivingPoint => ({ siteId: 's1', name: 'Thika works', location: { lat: -1.04, lng: 37.08 }, code: '7KQ3-PX9M', since: '2026-12-01T08:00:00.000Z', by: 'Amina Odhiambo', ...over });
const NEW_YEAR = '2099-01-01';
const LABOUR_DAY = '2099-05-01';

/** The server, as far as this screen asks it: the place, its receiving point, what was written to it — and how many booked loads a change closes on. */
function desk(start: ReceivingPoint, booked = 0) {
  let now = start;
  const sent: Array<{ siteId: string; hours: WeekForm | null; closedDays: string[] | undefined }> = [];
  const client = {
    api: { sites: async () => ({ data: { sites: [SITE] }, error: null }) },
    inbound: {
      comingIn: async () => ({ data: { points: [now], items: [] }, error: null }),
      setHours: async (siteId: string, hours: WeekForm | null, closedDays?: string[]) => {
        sent.push({ siteId, hours, closedDays });
        const { receivingHours: _hours, closedDays: _days, ...rest } = now;
        now = { ...rest, ...(hours ? { receivingHours: hours as never } : {}), ...(closedDays?.length ? { closedDays } : {}) };
        return { data: booked ? { ...now, bookedClosed: booked } : now, error: null };
      },
    },
  };
  return { client, sent };
}

let host: HTMLElement | null = null;
afterEach(() => {
  if (host) render(null, host);
  host?.remove();
  host = null;
});

const settle = async () => {
  await act(async () => {
    await new Promise((done) => setTimeout(done, 0));
  });
};
async function draw(client: unknown, b: BusinessView = business()) {
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => {
    render(h(InboundScreen, { business: b, client: client as never }), host!);
  });
  await settle();
  return host;
}
async function tap(el: Element | null | undefined) {
  expect(el).toBeTruthy();
  await act(async () => {
    (el as HTMLElement).click();
  });
  await settle();
}
async function choose(day: string) {
  const input = host!.querySelector('[data-closed-day-input]') as HTMLInputElement | null;
  expect(input).toBeTruthy();
  await act(async () => {
    input!.value = day;
    input!.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
const hoursLineShown = () => host!.querySelector('[data-hours="s1"]')?.textContent ?? '';
const closedLine = () => host!.querySelector('[data-closed-days="s1"]')?.textContent ?? null;
const opener = () => host!.querySelector('[data-set-hours="s1"]');
const editor = () => host!.querySelector('[data-receiving-hours]');
const days = () => [...host!.querySelectorAll('[data-closed-day]')].map((row) => row.getAttribute('data-closed-day'));
const add = () => host!.querySelector('[data-add-closed-day]') as HTMLButtonElement | null;
const save = () => [...editor()!.querySelectorAll('button')].find((b) => b.textContent?.trim() === t('business.places.save')) as HTMLButtonElement | undefined;
const takeAway = (day: string) => host!.querySelector(`[data-closed-day="${day}"] button`);

describe('a receiving point keeps single days it is closed', () => {
  it('reads the days it keeps under its hours, in words — and nothing where it keeps none', async () => {
    await draw(desk(point({ receivingHours: RECEIVING_START as never })).client);
    expect(closedLine()).toBeNull();
    render(null, host!);
    host!.remove();
    await draw(desk(point({ receivingHours: RECEIVING_START as never, closedDays: [NEW_YEAR, LABOUR_DAY] })).client);
    expect(closedLine()).toBe(`Closed on ${dayShortDate(NEW_YEAR)}, ${dayShortDate(LABOUR_DAY)}`);
    expect(hoursLineShown()).toBe('Receives goods: Sun closed · Mon–Fri 08:00–17:00 · Sat closed');
  });

  it('with closed days and no week: says goods come at any hour, names the days, and offers to change — not to set', async () => {
    await draw(desk(point({ closedDays: [NEW_YEAR] })).client);
    expect(hoursLineShown()).toBe(t('business.inbound.hours.anyHour'));
    expect(closedLine()).toBe(`Closed on ${dayShortDate(NEW_YEAR)}`);
    expect(opener()?.textContent?.trim()).toBe('Change receiving hours');
  });

  it('the editor names the section and what a closed day does; "Add this day" waits for a date', async () => {
    await draw(desk(point()).client);
    await tap(opener());
    expect(editor()!.textContent).toContain('Single days it is closed');
    expect(editor()!.textContent).toContain(t('business.inbound.hours.closedHint'));
    expect(add()?.textContent?.trim()).toBe('Add this day');
    expect(add()!.disabled).toBe(true);
    expect(days()).toEqual([]);
    await choose(NEW_YEAR);
    expect(add()!.disabled).toBe(false);
  });

  it('adds a chosen date to the list, in order, and empties the field; the same date is not offered twice', async () => {
    await draw(desk(point()).client);
    await tap(opener());
    await choose(LABOUR_DAY);
    await tap(add());
    await choose(NEW_YEAR);
    await tap(add());
    expect(days()).toEqual([NEW_YEAR, LABOUR_DAY]);
    expect((host!.querySelector('[data-closed-day-input]') as HTMLInputElement).value).toBe('');
    expect(host!.querySelector(`[data-closed-day="${NEW_YEAR}"]`)!.textContent).toContain(dayShortDate(NEW_YEAR));
    await choose(NEW_YEAR);
    expect(add()!.disabled).toBe(true);
  });

  it('Save writes the days with the week in one act — here days and no week — and the place reads them at once', async () => {
    const d = desk(point());
    await draw(d.client);
    await tap(opener());
    await choose(NEW_YEAR);
    await tap(add());
    await tap(save());
    expect(d.sent).toEqual([{ siteId: 's1', hours: null, closedDays: [NEW_YEAR] }]);
    expect(editor()).toBeNull();
    // Days are kept: it says saved, not that the place now receives at any hour.
    expect(host!.textContent).toContain(t('business.inbound.hours.saved', { place: 'Thika works' }));
    expect(host!.textContent).not.toContain(t('business.inbound.hours.cleared', { place: 'Thika works' }));
    expect(closedLine()).toBe(`Closed on ${dayShortDate(NEW_YEAR)}`);
    expect(host!.querySelector('[data-booked-closed]')).toBeNull();
  });

  it('a date still in the field when Save is tapped is added: nobody chooses a date to leave it out', async () => {
    const d = desk(point({ receivingHours: RECEIVING_START as never, closedDays: [LABOUR_DAY] }));
    await draw(d.client);
    await tap(opener());
    expect(days()).toEqual([LABOUR_DAY]);
    await choose(NEW_YEAR);
    await tap(save());
    expect(d.sent).toEqual([{ siteId: 's1', hours: RECEIVING_START, closedDays: [NEW_YEAR, LABOUR_DAY] }]);
  });

  it('takes a day away by its own button, named for the day; with the last one gone and no week, the place receives at any hour again', async () => {
    const d = desk(point({ closedDays: [NEW_YEAR, LABOUR_DAY] }));
    await draw(d.client);
    await tap(opener());
    expect(takeAway(NEW_YEAR)!.textContent?.trim()).toBe('Take away');
    expect(takeAway(NEW_YEAR)!.getAttribute('aria-label')).toBe(`Take away ${dayShortDate(NEW_YEAR)}`);
    await tap(takeAway(NEW_YEAR));
    expect(days()).toEqual([LABOUR_DAY]);
    await tap(takeAway(LABOUR_DAY));
    expect(days()).toEqual([]);
    await tap(save());
    expect(d.sent).toEqual([{ siteId: 's1', hours: null, closedDays: [] }]);
    expect(host!.textContent).toContain(t('business.inbound.hours.cleared', { place: 'Thika works' }));
    expect(closedLine()).toBeNull();
    expect(hoursLineShown()).toBe(t('business.inbound.hours.none'));
  });

  it('says how many loads are already booked for a day it now keeps closed, and that their senders were told — one load, and several', async () => {
    const one = desk(point(), 1);
    await draw(one.client);
    await tap(opener());
    await choose(NEW_YEAR);
    await tap(save());
    const note = host!.querySelector('[data-booked-closed]');
    expect(note?.getAttribute('role')).toBe('status');
    expect(note?.textContent).toBe('Already booked for a day Thika works is now closed: 1 load. Its sender has been told.');
    render(null, host!);
    host!.remove();
    const several = desk(point(), 3);
    await draw(several.client);
    await tap(opener());
    await choose(NEW_YEAR);
    await tap(save());
    expect(host!.querySelector('[data-booked-closed]')?.textContent).toBe('Already booked for a day Thika works is now closed: 3 loads. Their senders have been told.');
  });

  it('at the most a place keeps, offers no more and says so', async () => {
    const full = Array.from({ length: CLOSED_DAYS_MAX }, (_, i) => `2099-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`);
    await draw(desk(point({ closedDays: full })).client);
    await tap(opener());
    expect(days()).toHaveLength(CLOSED_DAYS_MAX);
    expect(host!.querySelector('[data-closed-days-full]')?.textContent).toBe(t('business.inbound.hours.tooManyDays', { max: CLOSED_DAYS_MAX }));
    await choose('2099-12-25');
    expect(add()!.disabled).toBe(true);
    // The row of the place names the nearest and counts the rest: never a list of sixty.
    expect(closedLine()).toMatch(/ and 56 more days$/);
  });

  it('a viewer reads the closed days and is offered no button', async () => {
    const viewer = business({ you: { memberId: 'mem_2', name: 'Kip', role: 'viewer', state: 'joined', phoneEnds: '1111', invitedBy: 'Amina Odhiambo', invitedAt: '2026-11-02T08:00:00.000Z', you: true } });
    await draw(desk(point({ closedDays: [NEW_YEAR] })).client, viewer);
    expect(closedLine()).toBe(`Closed on ${dayShortDate(NEW_YEAR)}`);
    expect(opener()).toBeNull();
  });
});
