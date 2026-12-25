// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import type { WeekForm } from '../fleet/sites';
import type { BusinessView } from './api';
import type { ReceivingPoint } from './inbound';
import { InboundScreen } from './screens/InboundScreen';
import { RECEIVING_START } from './screens/ReceivingHours';

/*
 * 2026-12-25 — WHEN GOODS ARE RECEIVED AT A RECEIVING POINT (the owner: "A receiving business cannot say when its door is open.
 * A place keeps loading hours, but no receiving hours, so a driver can arrive at a closed door and the sender pays for the
 * refusal. I recommend receiving hours per place, shown to the sender and the driver."). The business says them on Coming in,
 * under the place that receives: a line that reads them, one button that sets or changes them, a week a line a day.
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
const WEEKDAYS: WeekForm = { ...RECEIVING_START };

/** The server, as far as this screen asks it: the place, its receiving point, and what was written to it. */
function desk(start: ReceivingPoint, refuse = false) {
  let now = start;
  const sent: Array<{ siteId: string; hours: WeekForm | null }> = [];
  const client = {
    api: { sites: async () => ({ data: { sites: [SITE] }, error: null }) },
    inbound: {
      comingIn: async () => ({ data: { points: [now], items: [] }, error: null }),
      setHours: async (siteId: string, hours: WeekForm | null) => {
        sent.push({ siteId, hours });
        if (refuse) return { error: { status: 409, code: 'INVALID_STATE', detail: 'Thika works does not receive goods through SeeBuyGet.' } };
        const { receivingHours: _was, ...rest } = now;
        now = hours ? { ...rest, receivingHours: hours as never } : rest;
        return { data: now, error: null };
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
async function tick(box: Element | null | undefined, on: boolean) {
  expect(box).toBeTruthy();
  await act(async () => {
    (box as HTMLInputElement).checked = on;
    box!.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
async function type(input: Element | null | undefined, value: string) {
  expect(input).toBeTruthy();
  await act(async () => {
    (input as HTMLInputElement).value = value;
    input!.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
const line = () => host!.querySelector('[data-hours="s1"]')?.textContent ?? '';
const opener = () => host!.querySelector('[data-set-hours="s1"]');
const editor = () => host!.querySelector('[data-receiving-hours]');
const keeps = () => editor()!.querySelector('input[type="checkbox"]');
const button = (words: string) => [...editor()!.querySelectorAll('button')].find((b) => b.textContent?.trim() === words) as HTMLButtonElement | undefined;
const save = () => button(t('business.places.save'));

describe('a receiving point says when goods are received there', () => {
  it('says that none are said, and offers to set them — in words, with the week closed away until asked', async () => {
    await draw(desk(point()).client);
    expect(line()).toBe(t('business.inbound.hours.none'));
    expect(opener()?.textContent?.trim()).toBe('Set receiving hours');
    expect(editor()).toBeNull();
  });

  it('reads the hours it keeps in one line, and offers to change them', async () => {
    await draw(desk(point({ receivingHours: WEEKDAYS as never })).client);
    expect(line()).toBe('Receives goods: Sun closed · Mon–Fri 08:00–17:00 · Sat closed');
    expect(opener()?.textContent?.trim()).toBe('Change receiving hours');
  });

  it('opens on "any hour"; ticked, it shows a working week — and Save writes that week to this place', async () => {
    const d = desk(point());
    await draw(d.client);
    await tap(opener());
    expect(editor()!.textContent).toContain(t('business.inbound.hours.hint', { place: 'Thika works' }));
    expect(editor()!.textContent).toContain(t('business.inbound.hours.anyHour'));
    expect(opener()).toBeNull();
    await tick(keeps(), true);
    expect(editor()!.textContent).toContain('Sunday: closed');
    expect(editor()!.textContent).toContain('Saturday: closed');
    expect(editor()!.querySelectorAll('input[type="time"]')).toHaveLength(10);
    await tap(save());
    expect(d.sent).toEqual([{ siteId: 's1', hours: RECEIVING_START }]);
    expect(editor()).toBeNull();
    expect(host!.textContent).toContain(t('business.inbound.hours.saved', { place: 'Thika works' }));
    expect(line()).toBe('Receives goods: Sun closed · Mon–Fri 08:00–17:00 · Sat closed');
  });

  it('writes a day as it was changed: another hour, a day closed, a day opened', async () => {
    const d = desk(point({ receivingHours: WEEKDAYS as never }));
    await draw(d.client);
    await tap(opener());
    await type(editor()!.querySelector('input[aria-label="Monday Opens"]'), '09:30');
    await tick(editor()!.querySelector('input[aria-label="Friday"]'), false);
    await tick(editor()!.querySelector('input[aria-label="Saturday"]'), true);
    await tap(save());
    expect(d.sent).toHaveLength(1);
    expect(d.sent[0].hours).toEqual({ ...RECEIVING_START, mon: { open: '09:30', close: '17:00' }, fri: null, sat: { open: '08:00', close: '17:00' } });
  });

  it('unticked, Save says "any hour" again — nothing is kept of the week', async () => {
    const d = desk(point({ receivingHours: WEEKDAYS as never }));
    await draw(d.client);
    await tap(opener());
    await tick(keeps(), false);
    await tap(save());
    expect(d.sent).toEqual([{ siteId: 's1', hours: null }]);
    expect(host!.textContent).toContain(t('business.inbound.hours.cleared', { place: 'Thika works' }));
    expect(line()).toBe(t('business.inbound.hours.none'));
  });

  it('does not offer to save a week with no day open: a door that never opens is no receiving hours', async () => {
    const d = desk(point({ receivingHours: WEEKDAYS as never }));
    await draw(d.client);
    await tap(opener());
    for (const day of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']) await tick(editor()!.querySelector(`input[aria-label="${day}"]`), false);
    expect(save()!.disabled).toBe(true);
    await tap(save());
    expect(d.sent).toEqual([]);
  });

  it('Cancel writes nothing and closes the week', async () => {
    const d = desk(point());
    await draw(d.client);
    await tap(opener());
    await tick(keeps(), true);
    await tap(button(t('business.places.cancel')));
    expect(d.sent).toEqual([]);
    expect(editor()).toBeNull();
    expect(line()).toBe(t('business.inbound.hours.none'));
  });

  it('says a refusal in the server’s words and keeps the week open, so nothing typed is lost', async () => {
    const d = desk(point(), true);
    await draw(d.client);
    await tap(opener());
    await tick(keeps(), true);
    await tap(save());
    expect(d.sent).toHaveLength(1);
    expect(host!.textContent).toContain('Thika works does not receive goods through SeeBuyGet.');
    expect(editor()).not.toBeNull();
    expect(host!.textContent).not.toContain(t('business.inbound.hours.saved', { place: 'Thika works' }));
  });

  it('a viewer reads the hours and is offered no button', async () => {
    const b = business();
    await draw(desk(point({ receivingHours: WEEKDAYS as never })).client, { ...b, you: { ...b.you, role: 'viewer' } } as BusinessView);
    expect(line()).toContain('Receives goods: ');
    expect(opener()).toBeNull();
  });
});
