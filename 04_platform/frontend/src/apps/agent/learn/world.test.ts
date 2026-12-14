import { describe, expect, it } from 'vitest';
import { t } from '../../../shared/i18n';
import type { PracticeAnswer, PracticeCall } from '../../../shared/learn/practice-boot';
import '../english';
import { PRACTICE_SHOP } from './boot';
import { takeInSteps } from './coach';
import { BOOKED_ELSEWHERE, BOOKED_HERE, shopLesson, shopWorld } from './world';
import { stepAfter } from '../../../shared/learn/PracticeCoach';
import type { IntakePreview, ShelfGrid } from '../types';

/*
 * 2026-12-14 — THE EXAMPLE SHOP OF THE SHOP APP'S PRACTICE ROUNDS: what it answers the real app, in the shapes the server's
 * own answers have. (apps/agent/learn/practice-runs.test.ts runs the app itself against it.)
 */

const call = (method: string, path: string, body?: unknown): PracticeCall => ({ method, path, query: new URLSearchParams(), body });
const SHOP_PATH = `/v1/sbg/agents/${encodeURIComponent(PRACTICE_SHOP)}`;
const preview = (id: string) => `/v1/sbg/parcels/${id}/intake-preview`;
const data = <T>(a: PracticeAnswer | null | undefined): T => (a as { data: T }).data;

describe('the example shop', () => {
  it('is an open shop in the country and the money of whoever practises, and Kenya’s where the address says neither', () => {
    const et = shopWorld(new URLSearchParams('country=ET&currency=ETB'));
    expect(data(et(call('GET', SHOP_PATH)))).toMatchObject({ did: PRACTICE_SHOP, status: 'ACTIVE', openState: 'open', country: 'ET', currency: 'ETB', balance: 5600, setUpLeft: [], shopName: t('agent.learn.world.shop') });
    expect(data(et(call('GET', `${SHOP_PATH}/can-transact`)))).toMatchObject({ canTransact: true, currency: 'ETB' });
    expect(data(et(call('GET', '/v1/sbg/visitor')))).toEqual({ country: 'ET' });
    const plain = shopWorld(new URLSearchParams(''));
    expect(data(plain(call('GET', SHOP_PATH)))).toMatchObject({ country: 'KE', currency: 'KES', balance: 7000 });
    // What is not a country's or a money's code is not taken from an address.
    const odd = shopWorld(new URLSearchParams('country=<b>&currency=dollars'));
    expect(data(odd(call('GET', SHOP_PATH)))).toMatchObject({ country: 'KE', currency: 'KES' });
    // A money the examples have no price in: Kenya's price, in that money's name.
    const other = shopWorld(new URLSearchParams('country=GH&currency=GHS'));
    expect(data<IntakePreview>(other(call('GET', preview(BOOKED_HERE))))).toMatchObject({ cashDue: 350, currency: 'GHS' });
  });

  it('holds a place for the parcel booked here until it is brought, then takes it in once, with a label that says it is an example', () => {
    const world = shopWorld(new URLSearchParams('country=KE&currency=KES'));
    const shelf = () => data<ShelfGrid>(world(call('GET', `${SHOP_PATH}/shelf`)));
    expect(shelf()).toMatchObject({ capacity: 12, available: 11, held: 1 });
    expect(shelf().grid).toHaveLength(12);
    expect(shelf().grid[0]).toEqual({ label: 'Red-1', color: 'Red', row: 1, col: 1 });
    expect(shelf().expected).toMatchObject([{ parcelId: BOOKED_HERE, from: 'sender', state: 'held' }]);
    expect(Date.parse(shelf().expected![0].heldUntil)).toBeGreaterThan(Date.now());

    // Typed in small letters too, as the app sends what was typed.
    const before = data<IntakePreview>(world(call('GET', preview(BOOKED_HERE.toLowerCase()))));
    expect(before).toMatchObject({ parcelId: BOOKED_HERE, kind: 'peer_send', status: 'Created', intakeReady: true, cashDue: 350, currency: 'KES', size: 'M', weightKg: 2, destShopName: t('agent.learn.world.destShop') });
    // Nothing that would hold the take-in back: no terms to agree, no scale, no papers.
    expect(before).not.toHaveProperty('terms');
    expect(before).not.toHaveProperty('papers');
    expect(before.weighs).toBe(false);

    expect(data(world(call('POST', '/v1/sbg/media', { kind: 'dropoff' })))).toEqual({ mediaId: 'practice-photo' });
    const taken = world(call('POST', `/v1/sbg/parcels/${BOOKED_HERE}/intake`, { photoRef: 'practice-photo' }));
    expect(taken?.status).toBe(201);
    const label = data<{ parcelId: string; status: string; label: { svg: string }; trackingKey?: string }>(taken);
    expect(label).toMatchObject({ parcelId: BOOKED_HERE, status: 'At_PUDO' });
    expect(label.label.svg).toContain(t('agent.learn.world.label'));
    expect(label.label.svg).toContain(t('agent.learn.world.labelNot'));
    expect(label.label.svg).toContain(BOOKED_HERE);
    // Nothing on it can be scanned or followed, and nothing in it runs.
    expect(label.trackingKey).toBeUndefined();
    expect(label.label.svg).not.toMatch(/<script|href=|on[a-z]+=|<image|<foreignObject/i);

    // Taken in: its place is free again, and it cannot be taken in twice.
    expect(shelf()).toMatchObject({ available: 12, held: 0, expected: [] });
    expect(data<IntakePreview>(world(call('GET', preview(BOOKED_HERE))))).toMatchObject({ status: 'At_PUDO', intakeReady: false });
  });

  it('refuses the parcel booked for another shop in words, and knows no other number', () => {
    const world = shopWorld(new URLSearchParams(''));
    expect(world(call('GET', preview(BOOKED_ELSEWHERE)))).toEqual({ refuse: { status: 403, code: 'WRONG_PUDO', detail: t('agent.learn.world.otherShop') } });
    expect(world(call('GET', preview('SBG123')))).toMatchObject({ refuse: { status: 404, code: 'NOT_FOUND' } });
    // No take-in but the lesson's own: the round refuses any other write in words (shared/learn/practice-boot.ts).
    expect(world(call('POST', `/v1/sbg/parcels/${BOOKED_ELSEWHERE}/intake`))).toBeNull();
    expect(world(call('POST', '/v1/sbg/parcels/SBG123/intake'))).toBeNull();
    expect(world(call('POST', `${SHOP_PATH}/wallet/withdraw`))).toBeNull();
    expect(world(call('DELETE', SHOP_PATH))).toBeNull();
    expect(world(call('GET', `${SHOP_PATH}/parcels`))).toBeNull();
    // A file for a label printer is not made in a practice round, and says so.
    expect(world(call('GET', `${SHOP_PATH}/parcels/${BOOKED_HERE}/label.zpl`))).toEqual({ refuse: { status: 409, code: 'INVALID_STATE', detail: t('learn.practice.notPart') } });
  });

  it('is a world of its own each time a round opens', () => {
    const first = shopWorld(new URLSearchParams(''));
    first(call('POST', `/v1/sbg/parcels/${BOOKED_HERE}/intake`));
    const second = shopLesson('take-in', new URLSearchParams(''));
    expect(data<IntakePreview>(second.answer(call('GET', preview(BOOKED_HERE))))).toMatchObject({ intakeReady: true });
    expect(second.notPart()).toBe(t('learn.practice.notPart'));
  });
});

describe('the steps of “Taking in a booked parcel”', () => {
  it('are passed by what the app asks the example server, in order, and by the reader’s tap where they read', () => {
    const steps = takeInSteps();
    expect(steps.map((s) => s.id)).toEqual(['open', 'number', 'read', 'photo', 'collect', 'label', 'other', 'otherRead']);
    // Each step says something, with the number it is about in it.
    expect(steps[1].say(t)).toContain(BOOKED_HERE);
    expect(steps[6].say(t)).toContain(BOOKED_ELSEWHERE);
    expect(steps[0].say(t)).toContain(t('agent.nav.accept'));
    for (const s of steps) expect(s.say(t).length).toBeGreaterThan(10);

    const calls: PracticeCall[] = [];
    // No screen here: the first step (the take-in screen is showing) is not passed, whatever was asked.
    expect(stepAfter(steps, 0, calls)).toBe(0);
    calls.push(call('GET', preview(BOOKED_HERE.toLowerCase())));
    expect(stepAfter(steps, 1, calls)).toBe(2);
    // Reading is the reader's own: the photo and the take-in do not pass it.
    calls.push(call('POST', '/v1/sbg/media'), call('POST', `/v1/sbg/parcels/${BOOKED_HERE}/intake`));
    expect(stepAfter(steps, 2, calls)).toBe(2);
    expect(stepAfter(steps, 3, calls)).toBe(5);
    // Looking the same parcel up again is not the parcel booked elsewhere.
    calls.push(call('GET', preview(BOOKED_HERE)));
    expect(stepAfter(steps, 6, calls)).toBe(6);
    calls.push(call('GET', preview(BOOKED_ELSEWHERE)));
    expect(stepAfter(steps, 6, calls)).toBe(7);
    expect(stepAfter(steps, 8, calls)).toBe(8);
  });
});
